# make dev   — Go API on :8080 + Vite on :5173 (proxies /api)
# make build — static frontend in dist/ + ./tekron binary that serves it
dev:
	@trap 'kill 0' EXIT; (cd server && go run .) & npm run dev

build:
	npm run build
	cd server && go build -o ../tekron .

start: build
	./tekron -static dist -db server/tekron.db

test:
	cd server && go test ./...
	npx tsc -b

.PHONY: dev build start test
