.PHONY: help install dev host test build preview check

help:
	@printf "Available commands:\n  make install  Install locked npm dependencies\n  make dev      Run the local Vite development server\n  make host     Alias for make dev\n  make test     Run tests\n  make build    Type-check and build the production site\n  make preview  Serve the production build locally\n  make check    Run tests and the production build\n"

install:
	npm ci

dev:
	npm run dev -- --host 127.0.0.1

host: dev

test:
	npm test

build:
	npm run build

preview:
	npm run preview -- --host 127.0.0.1

check: test build
