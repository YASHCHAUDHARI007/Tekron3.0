package main

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Sign-in attempt limits per 15-minute window. Per-IP is generous because a whole
// campus can share one public IP at the fest. The account limit is keyed on
// (email, IP) so an attacker elsewhere can't lock a real user out of their account.
const (
	limitWindow   = 15 * time.Minute
	maxPerIP      = 100
	maxPerEmail   = 10 // per (email, IP)
	maxPerAccount = 50 // per email across all IPs: slows distributed guessing; a lockout needs 50 tries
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
	switch {
	case strings.HasPrefix(key, "email:"):
		return maxPerEmail
	case strings.HasPrefix(key, "account:"):
		return maxPerAccount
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
	for _, k := range keys {
		w := l.hits[k]
		if w != nil && now.Before(w.reset) && w.n >= limitFor(k) {
			return false
		}
		// shortcut: when full (a key flood), refuse attempts that would need a new key
		// rather than dropping live counters; a shared store (Redis) is the upgrade.
		if w == nil && len(l.hits)+len(keys) > maxLimiterLen {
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
