# Astra Online Judge — Backend

This repository contains the backend for **Astra**, an online judge and programming contest project by Group 13 for UIT's IE104 course. It serves the [Astra frontend](https://github.com/HANKFORSHORT/IE104.R11.CNVN.Group13-FE) through a Node.js and Express API.

## Overview

The backend provides problem data, judges code submissions through OnlineCompiler, and stores results in MySQL. It also handles accounts, session authentication, user profiles, rankings, solved problems, submission history, and notifications. Optional integrations support Google and Facebook sign-in and password reset emails.

The API includes both the original `/api/*` routes and newer `/api/v1/*` routes. Their response formats differ; the [API reference](docs/API.md) documents the details.

## Codebase

| Path | Responsibility |
| --- | --- |
| `server.js` | Express application and route registration |
| `db.js` | MySQL connection pool |
| `src/routes/` and `src/controllers/` | HTTP routes and request handlers |
| `src/services/` and `src/repositories/` | Business logic, external integrations, and database queries |
| `src/middlewares/` and `src/utils/` | Authentication, origin checks, errors, cookies, and JWTs |
| `db/migrations/` | Database schema changes |
| `docs/` | API reference and project notes |
