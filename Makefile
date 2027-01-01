.PHONY: setup db seed web ai test test-db test-ai test-e2e eval

setup: ## Install packages and the test browser
	npm ci
	npx playwright install chromium
	cd ai && uv sync

db: ## Start the local Supabase stack (needs Docker)
	npx supabase start

seed: ## Create a demo account and page (local only)
	node --env-file=.env.local scripts/seed-demo.mjs

web: ## Run the app at http://localhost:3000
	npm run dev

ai: ## Run the AI service at http://127.0.0.1:8000 (needs make db and ai/.env)
	cd ai && uv run uvicorn linkora_ai.main:app --factory --host 127.0.0.1 --port 8000

test: ## Unit tests
	npm test

test-db: ## Database tests
	npx supabase test db

test-ai: ## AI service tests (needs make db)
	cd ai && uv run ruff check . && uv run ruff format --check . && uv run pytest

test-e2e: ## Browser tests (needs make db)
	npx playwright test

eval: ## Measure the answers of the real models (needs make db and a Gemini key)
	cd ai && uv run python -m evals.run
