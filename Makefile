.PHONY: help check test test-api test-web fmt gen-api up down logs

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

check: ## Run all formatting, vet, typecheck, test, and build checks
	@cd api && test -z "$$(gofmt -l .)" && go vet ./... && go test -race ./... && go build ./...
	@cd web && npm run typecheck && npm test && npm run build

test: test-api test-web ## Run Go and Web test suites

test-api: ## Run Go unit and Postgres integration tests
	cd api && go test -race ./...

test-web: ## Run Web typecheck and Vitest suite
	cd web && npm run typecheck && npm test

fmt: ## Format Go source files
	cd api && gofmt -w .

gen-api: ## Regenerate TypeScript client types from openapi.yaml
	cd web && npm run gen:api

up: ## Build and start the full stack with Docker Compose
	docker compose up -d --build

down: ## Stop Docker Compose services
	docker compose down

logs: ## Follow Docker Compose logs
	docker compose logs -f
