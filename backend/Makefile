.PHONY: run test test-cover build migrate seed key tidy docker-up docker-down

run:
	go run .

build:
	go build ./...

test:
	go test ./...

test-cover:
	mkdir -p coverage
	go test ./... -count=1 -coverpkg=./app/... -coverprofile=coverage/cover.out
	go tool cover -func=coverage/cover.out | tail -n 1

migrate:
	go run . artisan migrate

seed:
	go run . artisan db:seed

key:
	go run . artisan key:generate

tidy:
	go mod tidy

docker-up:
	docker compose up --build

docker-down:
	docker compose down
