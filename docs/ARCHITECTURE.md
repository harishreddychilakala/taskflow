# TaskFlow – System Architecture & Engineering Plan

> **Project**: TaskFlow – Smart Project & Issue Tracker  
> **Stack**: MongoDB (Mongoose), Express.js, React.js, Node.js (MERN)  
> **Status**: Planning & Architecture Phase (No application code implemented yet)

---

## 1. Product Overview & Problem Statement

### Problem Statement
Small engineering and product teams (3–15 people) frequently struggle with fragmented workflows: tasks live in spreadsheets or chat threads, bugs are reported in ad-hoc messages without severity or ownership, and team leads lack real-time visibility into sprint bottlenecks, overdue deliverables, and open blockers. Enterprise tools often introduce heavy configuration overhead that slows down small teams.

### Product Overview
**TaskFlow** is a focused, role-aware Project & Issue Tracker built on the MERN stack. It gives small teams a unified workspace to:
- Organize work into scoped **Projects** with explicit member roles.
- Plan and track work across a four-stage **Kanban workflow** (`Todo` → `In Progress` → `Review` → `Completed`) with priorities and deadlines.
- Report, triage, link, and resolve **Issues** (bugs, blockers, security issues) with severity levels and resolution notes.
- Collaborate asynchronously via **Task & Issue Comments**.
- Locate and slice work quickly using **Search, Filtering, and Sorting**.
- Monitor team velocity, overdue work, status distribution, and issue health through **Dashboard Analytics**.

---

## 2. Target Users & Workflows

### Personas

| Persona | Project Role | Primary Goals |
| :--- | :--- | :--- |
| **Team Lead / Engineering Manager** | `owner` | Create projects, onboard members, assign roles, monitor analytics/overdue tasks, unblock critical issues. |
| **Tech Lead / Senior Developer** | `maintainer` | Triage issues, prioritize backlog, assign tasks, review deliverables in `Review` column, resolve/close issues. |
| **Developer / Contributor** | `member` | Pick up assigned tasks, update Kanban status, report bugs/blockers, post progress comments, resolve assigned issues. |
| **Stakeholder / QA Observer** | `viewer` | Inspect project board, filter tasks/issues, view analytics and comments without altering project state. |

### Core User Workflows

1. **Onboarding & Session Lifecycle**:
   - User registers with name, email, and password → receives short-lived JWT access token + `httpOnly` refresh token cookie → lands on Personal Dashboard showing assigned tasks, active projects, and summary metrics.
2. **Project Setup & Access Control**:
   - Owner creates a project (e.g., name `"Core Platform"`, key `"CORE"`) → Owner is automatically added to `members` as `owner` → Owner invites registered teammates by email and assigns `maintainer`, `member`, or `viewer` roles.
3. **Kanban Task Execution**:
   - Maintainer/Member creates task `"Implement JWT refresh"` (`CORE-1`) with `high` priority and due date → assigns to a developer → developer drags/moves card from `Todo` → `In Progress` → `Review` → maintainer reviews and moves to `Completed` (recording `completedAt`).
4. **Issue Reporting & Resolution**:
   - Developer discovers a bug while working on `CORE-1` → creates Issue `"Refresh cookie missing SameSite in dev"` (`CORE-ISS-1`, `severity: high`, `linkedTask: CORE-1`) → Maintainer moves status to `investigating` → Developer fixes and updates status to `resolved` with `resolutionNotes` (server records `resolvedBy` and `resolvedAt`).
5. **Collaboration & Discovery**:
   - Teammates discuss edge cases on `CORE-1` via threaded chronological comments → Lead filters board by `priority=high`, `assignee=me`, or searches `"JWT"`, sorted by `dueDate`.
6. **Progress Monitoring**:
   - Team Lead opens Project Analytics → inspects task counts by Kanban column, priority breakdown, overdue task count, open critical issues, and 14-day completion trend.

---

## 3. Functional & Non-Functional Requirements

### Functional Requirements (FR)
- **FR-1 Authentication**: Register, login, logout, silent token refresh, and fetch current authenticated profile (`/auth/me`).
- **FR-2 Project Management**: Create, list (scoped to membership), view details, update metadata, archive/delete projects.
- **FR-3 Membership & RBAC**: Add/invite existing users by email, update member role, remove member, enforce per-project role permissions (`owner`, `maintainer`, `member`, `viewer`).
- **FR-4 Task Management & Kanban**: Create, read, update, delete tasks; assign users (validated as project members); set priority (`low`, `medium`, `high`, `urgent`) and due date; move across Kanban columns (`todo`, `in_progress`, `review`, `completed`) with deterministic ordering.
- **FR-5 Issue Tracking**: Report issues with type (`bug`, `blocker`, `enhancement`, `security`) and severity (`low`, `medium`, `high`, `critical`); optionally link to a task; transition status (`open`, `investigating`, `resolved`, `closed`) with resolution notes.
- **FR-6 Comments**: Create, list (paginated), edit (author only), and delete (author or `owner`/`maintainer`) comments on tasks and issues.
- **FR-7 Search, Filtering & Sorting**: Filter tasks/issues by status, priority/severity, assignee, tag, overdue status; search by title/description/key; sort by `createdAt`, `dueDate`, `priority`, `updatedAt`.
- **FR-8 Analytics**: Aggregate project-level and user-level counts (status breakdown, priority breakdown, overdue count, issue severity distribution, completion rate).

### Non-Functional Requirements (NFR)
- **NFR-1 Security**: Passwords hashed with `bcryptjs` (cost factor 12); JWT signature verification; `httpOnly`/`SameSite` refresh cookie; Helmet HTTP headers; rate limiting on auth routes; input sanitization against NoSQL injection (`$`-operator stripping) and schema validation via Zod.
- **NFR-2 Maintainability**: Strict layered backend (`routes` → `middlewares` → `controllers` → `services` → `models`); centralized `AppError` and Express error handler; zero duplicated permission or validation logic.
- **NFR-3 Performance**: Compound MongoDB indexes on hot query paths (`project + status + position`, `project + assignee`, `targetType + targetId`); pagination on list endpoints (`page`, `limit`, capped at `100`); server-side MongoDB aggregation pipelines for analytics instead of in-memory JS loops.
- **NFR-4 Reliability & Observability**: Graceful startup/shutdown (DB connection retry/close); structured request logging; predictable JSON response envelope across all endpoints.
- **NFR-5 Usability**: Responsive React UI (desktop Kanban board + mobile-friendly list/column switcher); optimistic or deterministic state updates with error rollback; clear inline validation and loading/empty states.

---

## 4. Feature Prioritization: MVP vs. Optional Enhancements

### Phase 1: MVP (Assessment Core Scope)
All mandatory features required to deliver an end-to-end, production-grade submission:
- User registration, login, logout, and JWT access + refresh authentication.
- Project CRUD and project membership management (`owner`, `maintainer`, `member`, `viewer`).
- Project-scoped RBAC enforcement on every endpoint.
- Task CRUD with priorities, deadlines, assignees, and tags.
- 4-column Kanban board (`Todo`, `In Progress`, `Review`, `Completed`) with drag-and-drop and accessible keyboard/menu status transitions.
- Issue reporting, linking to tasks, severity/type classification, and resolution workflow.
- Comments on tasks and issues (create, edit own, delete).
- Server-side search, multi-criteria filtering, sorting, and pagination.
- Dashboard analytics (user overview + per-project summary charts via MongoDB aggregation).
- Automated unit and integration tests for auth, RBAC, tasks, issues, and analytics.

### Phase 2: Optional Enhancements (Post-MVP)
Explicitly deferred until MVP is verified and stable:
- Real-time board updates via Socket.IO (broadcasting task/issue changes to project rooms).
- Activity audit log timeline (`ActivityLog` collection recording field diffs).
- Email invitations for unregistered users and password-reset tokens.
- File/screenshot attachments on issues and comments (S3/Cloudinary pre-signed URLs).
- CSV/JSON export of project reports.

---

## 5. System Architecture

### High-Level Architecture Diagram

```
+-------------------------------------------------------------------+
|                        React SPA (Vite)                           |
|  Pages | Components | AuthContext | Axios Client (Interceptors)   |
+-------------------------------------------------------------------+
                                  |
                     HTTPS / JSON (REST API)
               Authorization: Bearer <accessToken>
                   Cookie: refreshToken (httpOnly)
                                  |
                                  v
+-------------------------------------------------------------------+
|                     Express.js API Server                         |
|                                                                   |
|  [Security Middleware: Helmet, CORS, RateLimit, Sanitize]         |
|           |                                                       |
|           v                                                       |
|  [Router] -> [authenticate] -> [authorizeProject] -> [validate]   |
|           |                                                       |
|           v                                                       |
|  [Controller] (HTTP req/res mapping only)                         |
|           |                                                       |
|           v                                                       |
|  [Service Layer] (Business rules, transactions, aggregations)     |
|           |                                                       |
|           v                                                       |
|  [Mongoose Models] (Schemas, hooks, indexes)                      |
|           |                                                       |
|  [Centralized errorHandler Middleware]                            |
+-------------------------------------------------------------------+
                                  |
                            Mongoose ODM
                                  |
                                  v
+-------------------------------------------------------------------+
|                         MongoDB Database                          |
|  Collections: users | projects | tasks | issues | comments        |
+-------------------------------------------------------------------+
```

### Layer Responsibilities (Separation of Concerns)
1. **Routes (`src/routes/`)**: Bind HTTP methods + paths to middleware chains and controller handlers. No business logic.
2. **Middlewares (`src/middlewares/`)**: Cross-cutting concerns: JWT verification (`authenticate`), project membership & role check (`requireProjectRole`), Zod schema validation (`validate`), rate limiting, and global `errorHandler`.
3. **Controllers (`src/controllers/`)**: Extract validated `req.body`, `req.params`, `req.query`, `req.user`; call a service method; format standard HTTP status codes and JSON responses.
4. **Services (`src/services/`)**: Contain all domain rules (e.g., atomic key generation, validating that an assignee belongs to the project, setting `completedAt`/`resolvedAt` timestamps, running aggregation pipelines). Services throw typed `AppError` instances and never touch `req`/`res`.
5. **Models (`src/models/`)**: Define Mongoose schemas, field constraints, virtuals, and compound indexes.

### End-to-End Data Flows for Core Features

1. **Kanban Task Move (`PATCH /api/v1/projects/:projectId/tasks/:taskId/move`)**:
   - *UI*: User drags task card from `todo` to `in_progress` at index `1`. React optimistically updates local board state and fires `PATCH` via Axios.
   - *Middleware*: `authenticate` verifies Bearer token → `requireProjectRole(['owner', 'maintainer', 'member'])` verifies membership → `validate(moveTaskSchema)` ensures valid `status` and integer `position >= 0`.
   - *Service*: Verifies task belongs to `:projectId`. Updates `status` and recalculates `position` within the target column (shifting peer tasks cleanly inside a service update). If moving to `completed`, sets `completedAt = new Date()`; if moving out of `completed`, clears `completedAt = null`.
   - *Response*: Returns updated task; React syncs canonical state (or rolls back optimistic move if API returns error).

2. **Issue Reporting & Resolution**:
   - *Create*: Reporter submits issue form (`title`, `type`, `severity`, optional `linkedTask`). Service verifies `linkedTask` (if supplied) belongs to the same `projectId`, atomically increments `project.issueCounter` via `findOneAndUpdate(..., { $inc: { issueCounter: 1 } })` to generate `KEY-ISS-N`, and persists the `Issue` document.
   - *Resolve*: Maintainer/Member submits `PATCH .../issues/:issueId` with `status: 'resolved'` and `resolutionNotes`. Service requires non-empty `resolutionNotes` when transitioning to `resolved`/`closed`, records `resolvedBy = userId` and `resolvedAt = new Date()`, and saves.

3. **Search, Filtering & Sorting (`GET /api/v1/projects/:projectId/tasks`)**:
   - *UI*: User types `"auth"` in search box, selects `priority=high`, `sortBy=dueDate`, `order=asc`. Debounced query (300ms) triggers `GET`.
   - *Service*: Builds a safe MongoDB filter object from validated query params (`project: projectId`, `priority: 'high'`, escaped regex or `$text` match on `title`/`description`/`key`, `dueDate: { $lt: now }` when `overdue=true`). Applies dynamic sort whitelist map (`{ dueDate: 1 }`) + `skip`/`limit` pagination + `Promise.all([find, countDocuments])`.

4. **Dashboard Analytics (`GET /api/v1/projects/:projectId/analytics`)**:
   - *Service*: Runs parallel MongoDB `$facet` aggregation pipelines on `tasks` and `issues` filtered by `project: ObjectId(projectId)` to compute:
     - Tasks by `status` (`todo`, `in_progress`, `review`, `completed`)
     - Tasks by `priority`
     - Overdue tasks (`status != 'completed'` and `dueDate < now`)
     - Tasks per assignee (`$lookup` on `users` for name/avatar)
     - Issues by `status` and `severity`
   - Returns compact JSON consumed directly by dashboard KPI cards and charts.

---

## 6. MongoDB Collections & Relationships

### Entity Relationship Diagram

```
+-----------+       1..* (members[])       +-------------+
|   User    | <--------------------------> |   Project   |
+-----------+                              +-------------+
      |                                      |         |
      | reporter / assignee                  | 1..*    | 1..*
      v                                      v         v
+-----------+       0..1 (linkedTask)      +-------------+
|   Task    | <--------------------------- |    Issue    |
+-----------+                              +-------------+
      ^                                          ^
      |               targetId (1..*)            |
      +------------------ + ---------------------+
                          |
                    +-----------+
                    |  Comment  |  (author -> User)
                    +-----------+
```

### Schema Specifications

#### 1. `users`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated |
| `name` | `String` | Required, trimmed, 2–80 chars |
| `email` | `String` | Required, unique, lowercase, valid email |
| `passwordHash` | `String` | Required, `select: false` (excluded from queries by default) |
| `globalRole` | `String` | `'user' \| 'admin'`, default `'user'` |
| `avatarColor` | `String` | Default deterministic hex color for initials avatar |
| `tokenVersion` | `Number` | Default `0`; incremented on logout-all/password change to invalidate refresh tokens |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` |

**Indexes**: `{ email: 1 }` (unique).

#### 2. `projects`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated |
| `name` | `String` | Required, 2–100 chars |
| `key` | `String` | Required, unique, uppercase alphanumeric 2–8 chars (e.g., `CORE`) |
| `description` | `String` | Optional, max 1000 chars |
| `status` | `String` | `'active' \| 'archived'`, default `'active'` |
| `owner` | `ObjectId` | Ref `User`, required |
| `members` | `Array` | `[{ user: ObjectId (ref User), role: 'owner'\|'maintainer'\|'member'\|'viewer', joinedAt: Date }]` |
| `taskCounter` | `Number` | Default `0` (atomic counter for `CORE-1`, `CORE-2`) |
| `issueCounter` | `Number` | Default `0` (atomic counter for `CORE-ISS-1`) |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` |

**Design Rationale**: Embedding `members` inside `Project` is optimal for small teams (typically 3–30 users) because RBAC authorization checks (`project` + `members.user`) resolve in a single indexed document read without extra joins.
**Indexes**: `{ key: 1 }` (unique), `{ 'members.user': 1, status: 1 }`.

#### 3. `tasks`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated |
| `project` | `ObjectId` | Ref `Project`, required |
| `key` | `String` | Required, unique (e.g., `CORE-12`) |
| `title` | `String` | Required, 2–160 chars |
| `description` | `String` | Optional, max 5000 chars |
| `status` | `String` | `'todo' \| 'in_progress' \| 'review' \| 'completed'`, default `'todo'` |
| `priority` | `String` | `'low' \| 'medium' \| 'high' \| 'urgent'`, default `'medium'` |
| `position` | `Number` | Required, integer `>= 0` for Kanban column ordering |
| `assignee` | `ObjectId` | Ref `User`, default `null` |
| `reporter` | `ObjectId` | Ref `User`, required |
| `dueDate` | `Date` | Default `null` |
| `tags` | `[String]` | Max 10 tags, each max 24 chars |
| `completedAt` | `Date` | Default `null` (managed automatically by service on status transitions) |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` |

**Indexes**:
- `{ key: 1 }` (unique)
- `{ project: 1, status: 1, position: 1 }` (Kanban board rendering)
- `{ project: 1, assignee: 1, status: 1 }` (My tasks & assignee filtering)
- `{ project: 1, dueDate: 1 }` (Overdue & deadline sorting)

#### 4. `issues`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated |
| `project` | `ObjectId` | Ref `Project`, required |
| `key` | `String` | Required, unique (e.g., `CORE-ISS-4`) |
| `title` | `String` | Required, 2–160 chars |
| `description` | `String` | Required, max 5000 chars |
| `type` | `String` | `'bug' \| 'blocker' \| 'enhancement' \| 'security'`, default `'bug'` |
| `severity` | `String` | `'low' \| 'medium' \| 'high' \| 'critical'`, default `'medium'` |
| `status` | `String` | `'open' \| 'investigating' \| 'resolved' \| 'closed'`, default `'open'` |
| `linkedTask` | `ObjectId` | Ref `Task`, default `null` |
| `reporter` | `ObjectId` | Ref `User`, required |
| `assignee` | `ObjectId` | Ref `User`, default `null` |
| `resolutionNotes` | `String` | Default `''`, max 2000 chars |
| `resolvedBy` | `ObjectId` | Ref `User`, default `null` |
| `resolvedAt` | `Date` | Default `null` |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` |

**Indexes**: `{ key: 1 }` (unique), `{ project: 1, status: 1, severity: 1 }`, `{ linkedTask: 1 }`.

#### 5. `comments`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated |
| `project` | `ObjectId` | Ref `Project`, required (simplifies project-scoped RBAC) |
| `targetType` | `String` | `'task' \| 'issue'`, required |
| `targetModel` | `String` | `'Task' \| 'Issue'`, required (used by Mongoose `refPath`) |
| `targetId` | `ObjectId` | Required, `refPath: 'targetModel'` |
| `author` | `ObjectId` | Ref `User`, required |
| `body` | `String` | Required, trimmed, 1–2000 chars |
| `isEdited` | `Boolean` | Default `false` |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` |

**Indexes**: `{ targetType: 1, targetId: 1, createdAt: 1 }`, `{ project: 1 }`.

---

## 7. REST API Endpoint Specification (Summary)

Base URL: `/api/v1` — See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for full request/response schemas, query parameters, and error codes.

| Domain | Method & Path | Purpose | Min Role |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /health` | Server & DB readiness probe | Public |
| **Auth** | `POST /auth/register` | Register new user | Public |
| **Auth** | `POST /auth/login` | Login & issue access + refresh tokens | Public |
| **Auth** | `POST /auth/refresh` | Rotate access token via refresh cookie | Refresh Cookie |
| **Auth** | `POST /auth/logout` | Clear refresh cookie & increment tokenVersion | Authenticated |
| **Auth** | `GET /auth/me` | Fetch current user profile | Authenticated |
| **Projects** | `GET /projects` | List projects where user is a member | Authenticated |
| **Projects** | `POST /projects` | Create project (caller becomes `owner`) | Authenticated |
| **Projects** | `GET /projects/:projectId` | Get project details & member roster | `viewer` |
| **Projects** | `PATCH /projects/:projectId` | Update name, description, or archive status | `maintainer` |
| **Projects** | `DELETE /projects/:projectId` | Delete project & cascade tasks/issues/comments | `owner` |
| **Members** | `POST /projects/:projectId/members` | Add user by email with role | `maintainer` |
| **Members** | `PATCH /projects/:projectId/members/:userId` | Change member role | `owner` |
| **Members** | `DELETE /projects/:projectId/members/:userId` | Remove member (or leave project) | `owner` / self |
| **Tasks** | `GET /projects/:projectId/tasks` | List/search/filter/sort tasks (paginated) | `viewer` |
| **Tasks** | `POST /projects/:projectId/tasks` | Create task | `member` |
| **Tasks** | `GET /projects/:projectId/tasks/:taskId` | Get task details + linked issues | `viewer` |
| **Tasks** | `PATCH /projects/:projectId/tasks/:taskId` | Update task fields | `member` |
| **Tasks** | `PATCH /projects/:projectId/tasks/:taskId/move` | Move Kanban column & position | `member` |
| **Tasks** | `DELETE /projects/:projectId/tasks/:taskId` | Delete task | `maintainer` |
| **Issues** | `GET /projects/:projectId/issues` | List/search/filter/sort issues (paginated) | `viewer` |
| **Issues** | `POST /projects/:projectId/issues` | Report new issue | `member` |
| **Issues** | `GET /projects/:projectId/issues/:issueId` | Get issue details | `viewer` |
| **Issues** | `PATCH /projects/:projectId/issues/:issueId` | Update/triage/resolve issue | `member` |
| **Issues** | `DELETE /projects/:projectId/issues/:issueId` | Delete issue | `maintainer` |
| **Comments** | `GET /projects/:projectId/:targetType/:targetId/comments` | List comments (`tasks` or `issues`) | `viewer` |
| **Comments** | `POST /projects/:projectId/:targetType/:targetId/comments` | Add comment | `member` |
| **Comments** | `PATCH /projects/:projectId/comments/:commentId` | Edit comment (author only) | Author (`member`+) |
| **Comments** | `DELETE /projects/:projectId/comments/:commentId` | Delete comment (author or lead) | Author / `maintainer` |
| **Analytics** | `GET /projects/:projectId/analytics` | Project KPIs & aggregations | `viewer` |
| **Analytics** | `GET /analytics/overview` | User cross-project dashboard metrics | Authenticated |

---

## 8. Authentication & Authorization Strategy

### Dual-Token JWT Flow
1. **Access Token (15 minutes)**:
   - Signed with `JWT_ACCESS_SECRET` (`HS256`), payload `{ sub: userId, role: globalRole }`.
   - Returned in JSON response body of `/auth/login`, `/auth/register`, and `/auth/refresh`.
   - Stored in React memory (never `localStorage`) and attached via Axios interceptor as `Authorization: Bearer <token>`.
   - *Why in-memory?* Mitigates XSS token theft compared to `localStorage`.
2. **Refresh Token (7 days)**:
   - Signed with `JWT_REFRESH_SECRET`, payload `{ sub: userId, tokenVersion }`.
   - Set as an `httpOnly`, `SameSite=Lax` (or `None; Secure` in cross-site prod), `Path=/api/v1/auth` cookie.
   - On page reload or `401 TOKEN_EXPIRED`, Axios calls `POST /api/v1/auth/refresh` once (with single-flight promise lock so parallel 401 requests don't trigger multiple refresh calls).
   - Server checks `payload.tokenVersion === user.tokenVersion` before issuing a new access token. Logout increments `user.tokenVersion` (or clears cookie) to revoke sessions.

### Project-Scoped Role-Based Access Control (RBAC)
Permission Matrix:

| Capability | `owner` | `maintainer` | `member` | `viewer` |
| :--- | :---: | :---: | :---: | :---: |
| View project, tasks, issues, comments, analytics | Yes | Yes | Yes | Yes |
| Create / update / move tasks | Yes | Yes | Yes | No |
| Delete tasks or issues | Yes | Yes | No | No |
| Report / update / resolve issues | Yes | Yes | Yes | No |
| Post comments & edit/delete own comments | Yes | Yes | Yes | No |
| Delete any member's comment | Yes | Yes | No | No |
| Update project metadata / archive project | Yes | Yes | No | No |
| Add/remove `member`/`viewer` | Yes | Yes | No | No |
| Promote/demote `maintainer`/`owner` or delete project | Yes | No | No | No |

---

## 9. Frontend Page & Component Breakdown

### Proposed Client Folder Structure
```text
client/
├── src/
│   ├── api/                # Axios instance, refresh interceptor, domain API modules
│   ├── context/            # AuthContext (session bootstrap, login/logout)
│   ├── hooks/              # useDebounce, useProjectPermissions, useFilters
│   ├── components/
│   │   ├── common/         # Button, Modal, Badge, Avatar, EmptyState, Spinner, Pagination
│   │   ├── layout/         # AppShell, Sidebar, Topbar, ProtectedRoute
│   │   ├── kanban/         # KanbanBoard, KanbanColumn, TaskCard, TaskDrawer, TaskFormModal
│   │   ├── issues/         # IssueTable, IssueSeverityBadge, IssueDetailModal, IssueFormModal
│   │   ├── comments/       # CommentThread, CommentItem, CommentEditor
│   │   └── analytics/      # KpiCard, StatusBarChart, PriorityBreakdown, OverdueList
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── RegisterPage.jsx
│   │   ├── DashboardPage.jsx        # Personal overview across all projects
│   │   ├── ProjectsListPage.jsx     # Create & browse accessible projects
│   │   ├── ProjectBoardPage.jsx     # Kanban board + FilterBar + Task Drawer
│   │   ├── ProjectIssuesPage.jsx    # Issue list, triage & resolution workflow
│   │   ├── ProjectAnalyticsPage.jsx # Project health & velocity metrics
│   │   └── ProjectSettingsPage.jsx  # Metadata & member role management
│   ├── utils/              # Date formatting, role helpers, error message extractor
│   ├── App.jsx
│   └── main.jsx
```

### Key UI Behavior & State Management
- **URL-Synced Filters**: `ProjectBoardPage` and `ProjectIssuesPage` store search/filter/sort parameters in URL search params (`useSearchParams`), making filtered views shareable and preserved across refreshes.
- **Role-Aware Rendering**: `useProjectPermissions(project, currentUser)` derives boolean flags (`canEditTasks`, `canDeleteTasks`, `canManageMembers`, `canManageProject`) to disable/hide unauthorized actions while still relying on backend RBAC as the source of truth.
- **Kanban Accessibility**: Supports pointer drag-and-drop AND an inline status dropdown inside `TaskCard`/`TaskDrawer` so keyboard-only and mobile users can transition stages effortlessly.

---

## 10. Backend Folder Structure

```text
server/
├── src/
│   ├── config/
│   │   ├── env.js              # Validated environment variables (Zod)
│   │   └── db.js               # Mongoose connection + graceful shutdown
│   ├── constants/
│   │   └── roles.js            # Project roles, task statuses, priorities, issue enums
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── project.controller.js
│   │   ├── task.controller.js
│   │   ├── issue.controller.js
│   │   ├── comment.controller.js
│   │   └── analytics.controller.js
│   ├── middlewares/
│   │   ├── authenticate.js     # JWT access token verification
│   │   ├── authorizeProject.js # Project lookup & role check
│   │   ├── validate.js         # Reusable Zod body/query/params validator
│   │   ├── rateLimiter.js      # Auth & global API rate limiters
│   │   └── errorHandler.js     # Centralized Mongoose/Zod/AppError mapper
│   ├── models/
│   │   ├── user.model.js
│   │   ├── project.model.js
│   │   ├── task.model.js
│   │   ├── issue.model.js
│   │   └── comment.model.js
│   ├── routes/
│   │   ├── index.js            # Mounts v1 routers
│   │   ├── auth.routes.js
│   │   ├── project.routes.js   # Nests member, task, issue, comment, analytics routes
│   │   ├── task.routes.js
│   │   ├── issue.routes.js
│   │   ├── comment.routes.js
│   │   └── analytics.routes.js
│   ├── services/
│   │   ├── auth.service.js
│   │   ├── project.service.js
│   │   ├── task.service.js
│   │   ├── issue.service.js
│   │   ├── comment.service.js
│   │   └── analytics.service.js
│   ├── utils/
│   │   ├── AppError.js         # Operational error class (statusCode, code, details)
│   │   ├── asyncHandler.js     # Eliminates repetitive try/catch in controllers
│   │   ├── jwt.js              # Sign/verify access & refresh tokens
│   │   └── apiResponse.js      # Consistent response formatter
│   ├── validators/
│   │   ├── auth.validator.js
│   │   ├── project.validator.js
│   │   ├── task.validator.js
│   │   ├── issue.validator.js
│   │   └── comment.validator.js
│   ├── app.js                  # Express app wiring (testable without listening)
│   └── server.js               # Entry point (connects DB, starts HTTP server)
├── tests/
│   ├── setup.js                # mongodb-memory-server lifecycle
│   ├── auth.test.js
│   ├── project-rbac.test.js
│   ├── task-kanban.test.js
│   ├── issue-resolution.test.js
│   └── analytics.test.js
├── .env.example
└── package.json
```

---

## 11. Security & Validation Strategy

1. **Password Security**: `bcryptjs` with salt rounds = `12`. Never return `passwordHash` in any serializer or `.select('-passwordHash')` fallback (`select: false` on schema).
2. **Input Validation (Zod)**: Every endpoint runs through `validate({ body, query, params })`. Unknown fields are stripped (`strip()`), ObjectIds are validated against `/^[0-9a-fA-F]{24}$/`, strings are trimmed and length-bounded, and enums are strictly checked.
3. **NoSQL Injection Defense**: Express middleware recursively strips keys starting with `$` or containing `.` from `req.body`, `req.query`, and `req.params`. Regex searches escape special regex metacharacters before building `RegExp`.
4. **HTTP & CORS Hardening**: `helmet()` for security headers; strict `cors({ origin: env.CLIENT_URL, credentials: true })`; `express.json({ limit: '100kb' })` to prevent payload DoS.
5. **Rate Limiting**: `express-rate-limit` — strict window on `/auth/login` and `/auth/register` (e.g., 20 requests / 15 min per IP) and broader API limit (e.g., 300 requests / 15 min).
6. **Centralized Error Handling**: `errorHandler` maps:
   - `AppError` → `err.statusCode`, `err.code`, `err.message`
   - `ZodError` → `400 VALIDATION_ERROR` with field-level issues
   - Mongoose `CastError` → `400 INVALID_ID`
   - Mongoose `11000` duplicate key → `409 CONFLICT`
   - JWT errors (`TokenExpiredError`, `JsonWebTokenError`) → `401 UNAUTHORIZED`
   - Unexpected errors → `500 INTERNAL_ERROR` (stack trace logged server-side only, never leaked in production responses).

---

## 12. Testing Strategy

### Backend Testing (Jest + Supertest + `mongodb-memory-server`)
- **Isolated In-Memory DB**: Each test suite runs against an ephemeral `mongodb-memory-server` instance so tests are fast, deterministic, and require no external database.
- **Unit Tests**: Password hashing helpers, JWT sign/verify, Zod validators, `AppError` & `errorHandler` mapping.
- **Integration Tests (API Contracts & RBAC)**:
  - *Auth*: Register duplicate email returns `409`; invalid password returns `401`; refresh flow rotates token; logout invalidates refresh token via `tokenVersion`.
  - *RBAC*: `viewer` gets `403` on task create/move/issue resolve; `member` gets `403` on task delete or project settings update; non-member gets `403`/`404` on project access.
  - *Kanban & Issues*: Moving task to `completed` sets `completedAt`; moving back clears it; resolving issue without `resolutionNotes` returns `400`; linking an issue to a task from a *different* project returns `400`.
  - *Analytics*: Verify aggregation counts accurately reflect mixed task statuses, overdue tasks, and issue severities.

### Frontend Testing (Vitest + React Testing Library)
- **Component & Integration Tests**:
  - Login/Register form validation and error banner rendering.
  - Role-gated UI controls (e.g., `viewer` does not see "New Task" or "Delete" buttons).
  - Filter bar updating query parameters and rendering empty states cleanly.
- **End-to-End Smoke Verification**: Manual/Playwright walkthrough of critical path (Register → Create Project → Add Member → Create & Move Task → Report & Resolve Issue → Comment → View Analytics).

---

## 13. Development Milestones

| Milestone | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **M1: Project Bootstrap & Auth Core** | `server/` skeleton, env validation, MongoDB connection, `User` model, `AppError` + `errorHandler`, register/login/refresh/logout/me endpoints. | Auth integration tests pass; `/health` and `/auth/*` verified. |
| **M2: Projects & RBAC** | `Project` model, membership CRUD, `authorizeProject` middleware, role matrix enforcement. | RBAC integration tests pass for all 4 roles (`owner`, `maintainer`, `member`, `viewer`). |
| **M3: Tasks & Kanban Workflow** | `Task` model, atomic `CORE-N` key generation, CRUD, column move + position ordering, search/filter/sort/pagination. | Task & Kanban move tests pass; query performance indexes verified. |
| **M4: Issues, Comments & Analytics** | `Issue` & `Comment` models, task linking, resolution rules, MongoDB aggregation pipelines for project & user analytics. | Full backend test suite green; API matches `API_DOCUMENTATION.md`. |
| **M5: Frontend Core & Kanban UI** | `client/` Vite + React setup, Axios refresh interceptor, Auth pages, Projects list, Project Kanban board, Task detail drawer & filters. | Users can sign in, create projects, manage tasks across all 4 Kanban columns. |
| **M6: Issues, Comments, Analytics & Polish** | Issues page & resolution modal, comment thread component, Analytics dashboard charts, Settings/Members page, responsive polish, RTL tests, README. | All MVP features verified end-to-end; tests pass; documentation aligned with final code. |
