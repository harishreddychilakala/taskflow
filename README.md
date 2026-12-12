# TaskFlow – Smart Project & Issue Tracker

A production-style MERN stack application for small teams to manage projects, assign tasks across a Kanban workflow, report and resolve issues, and monitor workspace metrics.

## Repository Structure

```text
taskflow/
├── client/         # React + Vite frontend SPA
├── server/         # Node.js + Express + Mongoose REST API
├── docs/           # Architecture & API specifications
├── .gitignore
└── README.md
```

## Prerequisites

- **Node.js** `>= 20` (tested on v22.19.0)
- **npm** `>= 10`
- **MongoDB** (local `mongod` instance or MongoDB Atlas connection URI)

## Setup & Running Locally

Both `server/` and `client/` are independently runnable.

### 1. Backend (`server/`)

```bash
cd taskflow/server
cp .env.example .env
# Edit .env with your MongoDB URI and strong random JWT secrets
npm install
npm run dev
```

The API listens on `http://localhost:5000` by default (`GET /api/v1/health`).

### 2. Frontend (`client/`)

```bash
cd taskflow/client
cp .env.example .env
npm install
npm run dev
```

The Vite dev server runs at `http://localhost:5173`.

## Running Backend Tests

Backend API foundation tests run with Jest and Supertest:

```bash
cd taskflow/server
npm test
```

## Implemented Foundation Scope

- **Backend**: Express REST API (`/api/v1`) with Mongoose models (`User`, `Project`, `Task`, `Issue`), dual-token JWT authentication (short-lived access token + `httpOnly` refresh cookie), project-scoped RBAC (`owner`, `maintainer`, `member`, `viewer`), Zod request validation, NoSQL operator sanitization, rate limiting, centralized error handling, not-found handler, and aggregation-based analytics.
- **Frontend**: React + Vite SPA with Axios token refresh interceptor, responsive sidebar layout, Login & Registration pages, Dashboard KPIs, Projects management + member roles modal, functional 4-column Kanban board on Tasks page, and Issue Tracker with task linking & resolution notes.
- **Planned Next**: Task/Issue comments UI & endpoint, dedicated per-project analytics charts view, and real-time updates.

## Documentation

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)
