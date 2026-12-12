# TaskFlow â€“ Smart Project & Issue Tracker

A production-style MERN stack application for small teams to manage projects, assign tasks across a Kanban workflow, report and resolve issues, and monitor workspace metrics.

## Repository Structure

```text
taskflow/
â”œâ”€â”€ client/         # React + Vite frontend SPA
â”œâ”€â”€ server/         # Node.js + Express + Mongoose REST API
â”œâ”€â”€ docs/           # Architecture & API specifications
â”œâ”€â”€ .gitignore
â””â”€â”€ README.md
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
- **Additional scope**: Task and issue comments, Kanban ordering consistency, project-level locking, and reconciliation. Future improvements include real-time updates, activity audit logs, and email invitations.

## Documentation

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md)

## Code0 AI-Assisted Development

Code0 was used through the VS Code extension to assist with engineering investigation, implementation planning, Kanban consistency improvements, reconciliation, and automated testing.

The development work was organized into four completed phases:
1. Add lock and topology primitives.
2. Centralize task ordering.
3. Add Kanban reconciliation.
4. Add and run Kanban tests.

All changes were reviewed and tested before merging the implementation branch into main.

Detailed documentation: [Code0 Usage Report](./docs/CODE0_USAGE.md).

## Verification Results

### Backend
- Jest: 14 tests passed across 3 test suites.

### Frontend
- Vitest: 1 user-journey test passed.
- Vite production build: successful.
- Git diff whitespace validation: successful.

### Known Limitations
- Live MongoDB replica-set integration testing was not performed.
- Transaction behavior was tested using mocks.
- Standalone MongoDB does not provide atomic multi-document transactions.

## Screenshots and Demo

Screenshots and a live demonstration link can be added here when available.
