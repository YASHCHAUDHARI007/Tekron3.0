package main

import (
	"net/http/httptest"
	"testing"
)

func TestLimiter(t *testing.T) {
	var l limiter
	for range maxPerEmail {
		if !l.take("ip:1", "email:a") {
			t.Fatal("blocked too early")
		}
	}
	if l.take("ip:1", "email:a") {
		t.Fatal("email limit not enforced")
	}
	if !l.take("ip:1", "email:b") {
		t.Fatal("other email should pass")
	}
	r := httptest.NewRequest("POST", "/", nil)
	r.RemoteAddr = "[2001:db8:1:2:aaaa::1]:443"
	a := clientKey(r, false)
	r.RemoteAddr = "[2001:db8:1:2:bbbb::9]:443"
	if a != clientKey(r, false) {
		t.Fatal("ipv6 /64 not grouped")
	}
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 1.2.3.4")
	if clientKey(r, true) != "1.2.3.4" {
		t.Fatal("trusted proxy should use right-most XFF entry")
	}
}
