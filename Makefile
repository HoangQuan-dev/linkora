.PHONY: setup db seed web test test-db test-e2e

setup: ## Install packages and the test browser
	npm ci
	npx playwright install chromium

db: ## Start the local Supabase stack (needs Docker)
	npx supabase start

seed: ## Create a demo account and page (local only)
	node --env-file=.env.local scripts/seed-demo.mjs

web: ## Run the app at http://localhost:3000
	npm run dev

test: ## Unit tests
	npm test

test-db: ## Database tests
	npx supabase test db

test-e2e: ## Browser tests (needs make db)
	npx playwright test
