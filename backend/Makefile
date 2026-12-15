.PHONY: run test build migrate key tidy docker-up docker-down

run:
	go run .

build:
	go build ./...

test:
	go test ./...

migrate:
	go run . artisan migrate

key:
	go run . artisan key:generate

tidy:
	go mod tidy

docker-up:
	docker compose up --build

docker-down:
	docker compose down
