package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base32"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"net/mail"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

const (
	sessionCookie = "tk_session"
	sessionTTL    = 30 * 24 * time.Hour
)

type api struct {
	db        *sql.DB
	events    map[string]Event
	eventList []Event
	limiter   limiter
}

// limiter counts failed sign-ins per client IP in a fixed window.
// shortcut: in-memory and keyed on RemoteAddr; behind a proxy, key on the trusted forwarded IP instead.
type limiter struct {
	mu   sync.Mutex
	hits map[string]*window
}

type window struct {
	n     int
	reset time.Time
}

const (
	maxFailures   = 10
	failureWindow = 15 * time.Minute
)

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (l *limiter) blocked(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	w := l.hits[ip]
	return w != nil && time.Now().Before(w.reset) && w.n >= maxFailures
}

func (l *limiter) fail(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.hits == nil {
		l.hits = map[string]*window{}
	}
	now := time.Now()
	if len(l.hits) > 10000 { // drop expired entries so the map can't grow without bound
		for k, w := range l.hits {
			if now.After(w.reset) {
				delete(l.hits, k)
			}
		}
	}
	w := l.hits[ip]
	if w == nil || now.After(w.reset) {
		w = &window{reset: now.Add(failureWindow)}
		l.hits[ip] = w
	}
	w.n++
}

// dummyHash keeps sign-in timing the same whether or not the email exists.
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("tekron-timing-equaliser"), bcrypt.DefaultCost)

type User struct {
	ID      int64  `json:"id"`
	Email   string `json:"email"`
	Name    string `json:"name"`
	Age     int    `json:"age"`
	College string `json:"college"`
	Avatar  string `json:"avatar"`
	Accent  string `json:"accent"`
}

type Registration struct {
	Ticket    string   `json:"ticket"`
	EventID   string   `json:"eventId"`
	TeamName  string   `json:"teamName"`
	Teammates []string `json:"teammates"`
	CreatedAt int64    `json:"createdAt"`
}

type ctxKey struct{}

// ---- helpers ----

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func serverError(w http.ResponseWriter, err error) {
	log.Print(err)
	fail(w, http.StatusInternalServerError, "something went wrong")
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		fail(w, http.StatusBadRequest, "invalid request body")
		return false
	}
	return true
}

func randomString(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(b)
}

// clean trims and checks length in characters; ok is false when empty or too long.
func clean(s string, max int) (string, bool) {
	s = strings.TrimSpace(s)
	return s, s != "" && utf8.RuneCountInString(s) <= max
}

// ---- sessions ----

func (a *api) startSession(w http.ResponseWriter, r *http.Request, userID int64) error {
	token := randomString(32)
	exp := time.Now().Add(sessionTTL)
	if _, err := a.db.Exec(`INSERT INTO sessions(token, user_id, expires_at) VALUES(?,?,?)`, token, userID, exp.Unix()); err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookie, Value: token, Path: "/", Expires: exp,
		HttpOnly: true, SameSite: http.SameSiteLaxMode,
		Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https",
	})
	return nil
}

func (a *api) auth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(sessionCookie)
		if err != nil {
			fail(w, http.StatusUnauthorized, "not signed in")
			return
		}
		var uid int64
		err = a.db.QueryRow(`SELECT user_id FROM sessions WHERE token = ? AND expires_at > ?`, c.Value, time.Now().Unix()).Scan(&uid)
		if errors.Is(err, sql.ErrNoRows) {
			fail(w, http.StatusUnauthorized, "session expired")
			return
		} else if err != nil {
			serverError(w, err)
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, uid)))
	}
}

func uid(r *http.Request) int64 { return r.Context().Value(ctxKey{}).(int64) }

func (a *api) loadUser(id int64) (User, error) {
	var u User
	err := a.db.QueryRow(`SELECT id, email, name, age, college, avatar, accent FROM users WHERE id = ?`, id).
		Scan(&u.ID, &u.Email, &u.Name, &u.Age, &u.College, &u.Avatar, &u.Accent)
	return u, err
}

// ---- handlers ----

func (a *api) signUp(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name, College, Email, Password string
		Age                            int
	}
	if !decode(w, r, &in) {
		return
	}
	name, ok1 := clean(in.Name, 80)
	college, ok2 := clean(in.College, 120)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	_, mailErr := mail.ParseAddress(email)
	switch {
	case !ok1:
		fail(w, http.StatusBadRequest, "enter your full name")
	case !ok2:
		fail(w, http.StatusBadRequest, "enter your college name")
	case in.Age < 10 || in.Age > 100:
		fail(w, http.StatusBadRequest, "enter a valid age")
	case mailErr != nil || len(email) > 254:
		fail(w, http.StatusBadRequest, "enter a valid email")
	case len(in.Password) < 8 || len(in.Password) > 72: // bcrypt ignores bytes past 72
		fail(w, http.StatusBadRequest, "password must be 8–72 characters")
	default:
		hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			serverError(w, err)
			return
		}
		res, err := a.db.Exec(`INSERT INTO users(email, password_hash, name, age, college, created_at) VALUES(?,?,?,?,?,?)`,
			email, hash, name, in.Age, college, time.Now().Unix())
		if err != nil {
			if strings.Contains(err.Error(), "UNIQUE") {
				fail(w, http.StatusConflict, "an account with this email already exists")
				return
			}
			serverError(w, err)
			return
		}
		id, _ := res.LastInsertId()
		if err := a.startSession(w, r, id); err != nil {
			serverError(w, err)
			return
		}
		u, err := a.loadUser(id)
		if err != nil {
			serverError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, u)
	}
}

func (a *api) signIn(w http.ResponseWriter, r *http.Request) {
	ip := clientIP(r)
	if a.limiter.blocked(ip) {
		fail(w, http.StatusTooManyRequests, "too many attempts, try again in a few minutes")
		return
	}
	var in struct{ Email, Password string }
	if !decode(w, r, &in) {
		return
	}
	var id int64
	var hash []byte
	err := a.db.QueryRow(`SELECT id, password_hash FROM users WHERE email = ?`, strings.TrimSpace(in.Email)).Scan(&id, &hash)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}
	found := err == nil
	if !found {
		hash = dummyHash
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(in.Password)) != nil || !found {
		a.limiter.fail(ip)
		fail(w, http.StatusUnauthorized, "wrong email or password")
		return
	}
	if err := a.startSession(w, r, id); err != nil {
		serverError(w, err)
		return
	}
	u, err := a.loadUser(id)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

func (a *api) signOut(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		a.db.Exec(`DELETE FROM sessions WHERE token = ?`, c.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Path: "/", MaxAge: -1, HttpOnly: true})
	w.WriteHeader(http.StatusNoContent)
}

func (a *api) me(w http.ResponseWriter, r *http.Request) {
	u, err := a.loadUser(uid(r))
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, u)
}

var avatars = map[string]bool{"nova": true, "rook": true, "sable": true, "pip": true}

func (a *api) setAvatar(w http.ResponseWriter, r *http.Request) {
	var in struct{ Avatar, Accent string }
	if !decode(w, r, &in) {
		return
	}
	if !avatars[in.Avatar] {
		fail(w, http.StatusBadRequest, "unknown avatar")
		return
	}
	if len(in.Accent) != 7 || in.Accent[0] != '#' {
		fail(w, http.StatusBadRequest, "accent must be a #rrggbb colour")
		return
	}
	if _, err := a.db.Exec(`UPDATE users SET avatar = ?, accent = ? WHERE id = ?`, in.Avatar, in.Accent, uid(r)); err != nil {
		serverError(w, err)
		return
	}
	a.me(w, r)
}

func (a *api) listEvents(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, http.StatusOK, a.eventList)
}

func (a *api) myRegistrations(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(`SELECT ticket, event_id, team_name, teammates, created_at FROM registrations WHERE user_id = ? ORDER BY created_at`, uid(r))
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []Registration{}
	for rows.Next() {
		var reg Registration
		var mates string
		if err := rows.Scan(&reg.Ticket, &reg.EventID, &reg.TeamName, &mates, &reg.CreatedAt); err != nil {
			serverError(w, err)
			return
		}
		json.Unmarshal([]byte(mates), &reg.Teammates)
		out = append(out, reg)
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

var eraCode = map[string]string{"arabian": "AN", "retro": "RT", "future": "FT"}

func (a *api) register(w http.ResponseWriter, r *http.Request) {
	var in struct {
		EventID   string
		TeamName  string
		Teammates []string
	}
	if !decode(w, r, &in) {
		return
	}
	ev, ok := a.events[in.EventID]
	if !ok {
		fail(w, http.StatusBadRequest, "unknown event")
		return
	}
	mates := []string{}
	for _, m := range in.Teammates {
		if m, ok := clean(m, 80); ok {
			mates = append(mates, m)
		}
	}
	size := 1 + len(mates)
	team, _ := clean(in.TeamName, 60)
	switch {
	case size < ev.TeamMin || size > ev.TeamMax:
		fail(w, http.StatusBadRequest, "team size doesn't fit this event")
		return
	case ev.TeamMax > 1 && size > 1 && team == "":
		fail(w, http.StatusBadRequest, "give your team a name")
		return
	}
	matesJSON, _ := json.Marshal(mates)
	reg := Registration{
		Ticket:    "TK3-" + eraCode[ev.Era] + "-" + randomString(5)[:6],
		EventID:   ev.ID,
		TeamName:  team,
		Teammates: mates,
		CreatedAt: time.Now().Unix(),
	}
	_, err := a.db.Exec(`INSERT INTO registrations(ticket, user_id, event_id, team_name, teammates, created_at) VALUES(?,?,?,?,?,?)`,
		reg.Ticket, uid(r), reg.EventID, reg.TeamName, string(matesJSON), reg.CreatedAt)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			fail(w, http.StatusConflict, "you're already registered for this event")
			return
		}
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, reg)
}
