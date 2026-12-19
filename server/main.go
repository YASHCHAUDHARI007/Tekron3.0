package main

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed events.json
var eventsJSON []byte

type Event struct {
	ID          string   `json:"id"`
	Era         string   `json:"era"`
	Title       string   `json:"title"`
	Category    string   `json:"category"`
	Tagline     string   `json:"tagline"`
	Description string   `json:"description"`
	Schedule    string   `json:"schedule"`
	Venue       string   `json:"venue"`
	Prize       string   `json:"prize"`
	Rules       []string `json:"rules"`
	TeamMin     int      `json:"teamMin"`
	TeamMax     int      `json:"teamMax"`
}

const schema = `
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY,
	email TEXT NOT NULL UNIQUE COLLATE NOCASE,
	password_hash BLOB NOT NULL,
	name TEXT NOT NULL,
	age INTEGER NOT NULL,
	college TEXT NOT NULL,
	avatar TEXT NOT NULL DEFAULT '',
	accent TEXT NOT NULL DEFAULT '',
	created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
	token TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS registrations (
	ticket TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	event_id TEXT NOT NULL,
	team_name TEXT NOT NULL DEFAULT '',
	teammates TEXT NOT NULL DEFAULT '[]',
	created_at INTEGER NOT NULL,
	UNIQUE(user_id, event_id)
);`

func openDB(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1) // sqlite has one writer; serialising avoids SQLITE_BUSY under load
	if _, err := db.Exec(schema); err != nil {
		return nil, err
	}
	// additive migrations for databases created before a column existed
	for _, stmt := range []string{`ALTER TABLE users ADD COLUMN outfit INTEGER NOT NULL DEFAULT 0`} {
		if _, err := db.Exec(stmt); err != nil && !strings.Contains(err.Error(), "duplicate column") {
			return nil, err
		}
	}
	return db, nil
}

func newServer(db *sql.DB, staticDir string, trustProxy bool) (http.Handler, error) {
	var events []Event
	if err := json.Unmarshal(eventsJSON, &events); err != nil {
		return nil, err
	}
	a := &api{db: db, events: map[string]Event{}, eventList: events, trustProxy: trustProxy}
	for _, e := range events {
		a.events[e.ID] = e
	}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/signup", a.signUp)
	mux.HandleFunc("POST /api/signin", a.signIn)
	mux.HandleFunc("POST /api/signout", a.signOut)
	mux.HandleFunc("GET /api/me", a.auth(a.me))
	mux.HandleFunc("PUT /api/me/avatar", a.auth(a.setAvatar))
	mux.HandleFunc("GET /api/events", a.listEvents)
	mux.HandleFunc("GET /api/registrations", a.auth(a.myRegistrations))
	mux.HandleFunc("POST /api/registrations", a.auth(a.register))
	if staticDir != "" {
		mux.Handle("/", http.FileServer(http.Dir(staticDir)))
	}
	return mux, nil
}

func main() {
	addr := flag.String("addr", ":8080", "listen address")
	dbPath := flag.String("db", "tekron.db", "sqlite file")
	static := flag.String("static", "", "serve the built frontend from this directory (e.g. ../dist)")
	trustProxy := flag.Bool("trust-proxy", false, "take client IP from X-Forwarded-For (only behind your own reverse proxy)")
	flag.Parse()

	db, err := openDB(*dbPath)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	h, err := newServer(db, *static, *trustProxy)
	if err != nil {
		log.Fatal(err)
	}
	srv := &http.Server{Addr: *addr, Handler: h, ReadHeaderTimeout: 10 * time.Second}

	go func() {
		log.Printf("tekron server on %s", *addr)
		if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	srv.Shutdown(ctx)
}
