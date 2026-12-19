package main

import (
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestFlow(t *testing.T) {
	db, err := openDB(filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	h, err := newServer(db, "", false)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(h)
	defer srv.Close()
	jar, _ := cookiejar.New(nil)
	c := &http.Client{Jar: jar}

	call := func(method, path, body string, want int) map[string]any {
		t.Helper()
		req, _ := http.NewRequest(method, srv.URL+path, strings.NewReader(body))
		res, err := c.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var out map[string]any
		json.NewDecoder(res.Body).Decode(&out)
		if res.StatusCode != want {
			t.Fatalf("%s %s: got %d want %d (%v)", method, path, res.StatusCode, want, out)
		}
		return out
	}

	call("GET", "/api/me", "", 401)
	call("POST", "/api/signup", `{"name":"Asha","age":9,"college":"NST","email":"a@x.io","password":"secret12"}`, 400)
	call("POST", "/api/signup", `{"name":"Asha","age":20,"college":"NST","email":"a@x.io","password":"secret12"}`, 201)
	call("POST", "/api/signup", `{"name":"Asha","age":20,"college":"NST","email":"A@x.io","password":"secret12"}`, 409)
	call("PUT", "/api/me/avatar", `{"avatar":"nova","accent":"#zz8800"}`, 400)
	call("PUT", "/api/me/avatar", `{"avatar":"nova","accent":"#ff8800","outfit":3}`, 400)
	call("PUT", "/api/me/avatar", `{"avatar":"nova","accent":"#ff8800","outfit":2}`, 200)
	call("POST", "/api/registrations", `{"eventId":"nope"}`, 400)
	call("POST", "/api/registrations", `{"eventId":"an-sultans-arena"}`, 400) // needs a squad of 4
	reg := call("POST", "/api/registrations", `{"eventId":"rt-sepia"}`, 201)
	if !strings.HasPrefix(reg["ticket"].(string), "TK3-RT-") {
		t.Fatalf("bad ticket %v", reg["ticket"])
	}
	call("POST", "/api/registrations", `{"eventId":"rt-sepia"}`, 409)

	call("POST", "/api/signout", "", 204)
	call("GET", "/api/me", "", 401)
	call("POST", "/api/signin", `{"email":"a@x.io","password":"wrong"}`, 401)
	me := call("POST", "/api/signin", `{"email":"a@x.io","password":"secret12"}`, 200)
	for range maxPerEmail {
		call("POST", "/api/signin", `{"email":"a@x.io","password":"nope"}`, 401)
	}
	call("POST", "/api/signin", `{"email":"A@x.io","password":"secret12"}`, 429)  // locked per account, case-insensitive
	call("POST", "/api/signin", `{"email":"nobody@x.io","password":"nope"}`, 401) // other accounts unaffected
	call("POST", "/api/signin", `{"email":"not-an-email","password":"nope"}`, 401)
	if me["avatar"] != "nova" || me["name"] != "Asha" || me["outfit"] != 2.0 {
		t.Fatalf("profile not persisted: %v", me)
	}
}
