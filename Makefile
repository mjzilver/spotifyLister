.PHONY: help install dev host test build preview check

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
