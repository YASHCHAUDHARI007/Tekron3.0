package main

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Sign-in attempt limits per 15-minute window. Per-IP is generous because a whole
// campus can share one public IP at the fest; per-email stops guessing one account.
const (
	limitWindow   = 15 * time.Minute
	maxPerIP      = 100
	maxPerEmail   = 10
	maxLimiterLen = 50_000
)

type window struct {
	n     int
	reset time.Time
}

type limiter struct {
	mu        sync.Mutex
	hits      map[string]*window
	lastSweep time.Time
}

func limitFor(key string) int {
	if strings.HasPrefix(key, "email:") {
		return maxPerEmail
	}
	return maxPerIP
}

// take atomically reserves one attempt on every key; it reserves nothing and
// returns false if any key is already at its limit.
func (l *limiter) take(keys ...string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if l.hits == nil {
		l.hits = map[string]*window{}
	}
	if len(l.hits) > maxLimiterLen/2 && now.Sub(l.lastSweep) > time.Minute {
		for k, w := range l.hits {
			if now.After(w.reset) {
				delete(l.hits, k)
			}
		}
		l.lastSweep = now
	}
	if len(l.hits) >= maxLimiterLen {
		// shortcut: under a key flood we fail open by forgetting everything rather than
		// locking out real users; a shared store (Redis) is the upgrade if that matters.
		clear(l.hits)
	}
	for _, k := range keys {
		if w := l.hits[k]; w != nil && now.Before(w.reset) && w.n >= limitFor(k) {
			return false
		}
	}
	for _, k := range keys {
		w := l.hits[k]
		if w == nil || now.After(w.reset) {
			w = &window{reset: now.Add(limitWindow)}
			l.hits[k] = w
		}
		w.n++
	}
	return true
}

func (l *limiter) refund(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if w := l.hits[key]; w != nil && w.n > 0 {
		w.n--
	}
}

func (l *limiter) clear(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.hits, key)
}

// clientKey identifies the client for rate limiting; IPv6 is grouped by /64 so one
// host can't rotate through its own address block.
func clientKey(r *http.Request, trustProxy bool) string {
	host := r.RemoteAddr
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	if trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			host = strings.TrimSpace(parts[len(parts)-1])
		}
	}
	ip := net.ParseIP(host)
	if ip == nil {
		return host
	}
	if ip.To4() == nil {
		return ip.Mask(net.CIDRMask(64, 128)).String()
	}
	return ip.String()
}
