# TaskFlow – REST API Documentation

> **Base Path**: `/api/v1`  
> **Content-Type**: `application/json`  
> **Status**: Planned Contract (Pending Implementation)

---

## 1. Conventions

### Standard Success Envelope
All successful responses use a predictable envelope:

```json
{
  "success": true,
  "message": "Optional human-readable summary",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```
*(The `meta` object is included on paginated list endpoints.)*

### Standard Error Envelope
All errors pass through the centralized `errorHandler`:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "body.email", "message": "Invalid email address" }
    ]
  }
}
```

### Common HTTP Status Codes & Error Codes
| HTTP Status | Error Code | Meaning |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` / `INVALID_ID` | Invalid payload, query params, or malformed ObjectId |
| `401` | `UNAUTHORIZED` / `TOKEN_EXPIRED` | Missing, invalid, or expired JWT access/refresh token |
| `403` | `FORBIDDEN` | Authenticated user lacks required project membership or role |
| `404` | `NOT_FOUND` | Requested project, task, issue, or comment does not exist |
| `409` | `CONFLICT` | Duplicate email, duplicate project key, or existing member |
| `429` | `RATE_LIMITED` | Too many requests from IP within rate window |
| `500` | `INTERNAL_ERROR` | Unhandled server error |

### Authentication Header
Protected endpoints require:
```http
Authorization: Bearer <accessToken>
```

---

## 2. Health Check

### `GET /api/v1/health`
Public liveness/readiness check.

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": "connected",
    "uptimeSeconds": 128.4
  }
}
```

---

## 3. Authentication (`/auth`)

### `POST /api/v1/auth/register`
Creates a new user account, returns an access token, and sets the `httpOnly` `refreshToken` cookie.

**Request Body**:
```json
{
  "name": "Aarav Mehta",
  "email": "aarav@taskflow.dev",
  "password": "StrongPassword123!"
}
```
- `name`: string, 2–80 chars
- `email`: valid email
- `password`: min 8 chars, at least 1 uppercase, 1 lowercase, 1 number

**Response `201 Created`**:
```json
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "user": {
      "_id": "6650a1f0c1a2b3c4d5e6f701",
      "name": "Aarav Mehta",
      "email": "aarav@taskflow.dev",
      "avatarColor": "#4F46E5"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

---

### `POST /api/v1/auth/login`
Authenticates user credentials, returns access token, and sets `refreshToken` cookie.

**Request Body**:
```json
{
  "email": "aarav@taskflow.dev",
  "password": "StrongPassword123!"
}
```

**Response `200 OK`**: Same shape as `/auth/register`.  
**Errors**: `401 UNAUTHORIZED` on invalid credentials.

---

### `POST /api/v1/auth/refresh`
Reads the `httpOnly` `refreshToken` cookie, verifies signature and `user.tokenVersion`, and issues a fresh access token.

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

---

### `POST /api/v1/auth/logout`
*(Auth required)* Increments `user.tokenVersion` to invalidate outstanding refresh tokens and clears the `refreshToken` cookie.

**Response `200 OK`**:
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

### `GET /api/v1/auth/me`
*(Auth required)* Returns the currently authenticated user's profile.

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "6650a1f0c1a2b3c4d5e6f701",
      "name": "Aarav Mehta",
      "email": "aarav@taskflow.dev",
      "avatarColor": "#4F46E5",
      "createdAt": "2026-12-10T09:00:00.000Z"
    }
  }
}
```

---

## 3A. Users (`/users`)

### `GET /api/v1/users/me`
*(Auth required)* Returns the authenticated user's profile.

### `PATCH /api/v1/users/me`
*(Auth required)* Updates `name` and/or `avatarColor` for the authenticated user. Server ignores any `globalRole`, `email`, or `tokenVersion` fields.

### `GET /api/v1/users`
*(Auth required)* Lists authorized users with pagination and search (`page`, `limit`, `search`):
- When `projectId` is supplied, verifies caller membership (`403` otherwise) and returns that project's members with `projectRole`.
- When `projectId` is omitted (non-admin), returns only teammates who share at least one project with the caller.

---

## 4. Projects & Membership (`/projects`)

### `GET /api/v1/projects`
*(Auth required)* Lists projects where the authenticated user is a member.

**Query Params**:
- `status`: `'active' | 'archived' | 'all'` (default `'active'`)
- `search`: substring match on `name` or `key`
- `page` (default `1`), `limit` (default `20`, max `100`)

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "projects": [
      {
        "_id": "6650a2a0c1a2b3c4d5e6f801",
        "name": "Core Platform",
        "key": "CORE",
        "description": "Backend API and authentication services",
        "status": "active",
        "myRole": "owner",
        "memberCount": 4,
        "updatedAt": "2026-12-11T14:20:00.000Z"
      }
    ]
  },
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

---

### `POST /api/v1/projects`
*(Auth required)* Creates a new project and adds the creator as `owner` in `members`.

**Request Body**:
```json
{
  "name": "Core Platform",
  "key": "CORE",
  "description": "Backend API and authentication services"
}
```
- `key`: 2–8 uppercase alphanumeric chars (auto-uppercased if lowercase sent; must be unique).

**Response `201 Created`**: Returns created project document.

---

### `GET /api/v1/projects/:projectId`
*(Role: `viewer`+)* Returns project details with populated `members.user` (`_id`, `name`, `email`, `avatarColor`).

---

### `PATCH /api/v1/projects/:projectId`
*(Role: `maintainer`+)* Updates `name`, `description`, or `status` (`active` / `archived`).

**Request Body** (partial):
```json
{
  "name": "Core Platform v2",
  "status": "active"
}
```

---

### `DELETE /api/v1/projects/:projectId`
*(Role: `owner`)* Deletes the project and cascades deletion of its tasks, issues, and comments.

**Response `200 OK`**:
```json
{
  "success": true,
  "message": "Project deleted"
}
```

---

### `GET /api/v1/projects/:projectId/members`
*(Role: `viewer`+)* Lists populated members of the project.

### `POST /api/v1/projects/:projectId/members`
*(Role: `maintainer`+)* Adds an existing registered user to the project by email. Note: `maintainer` may only assign `member` or `viewer`; only `owner` may assign `maintainer` or `owner`.

**Request Body**:
```json
{
  "email": "priya@taskflow.dev",
  "role": "member"
}
```

**Response `201 Created`**: Updated `members` array.  
**Errors**: `404 NOT_FOUND` if email has no account; `409 CONFLICT` if already a member.

---

### `PATCH /api/v1/projects/:projectId/members/:userId`
*(Role: `owner`)* Updates a member's role (`maintainer`, `member`, `viewer`). Cannot demote the sole remaining `owner`.

**Request Body**:
```json
{
  "role": "maintainer"
}
```

---

### `DELETE /api/v1/projects/:projectId/members/:userId`
*(Role: `owner`, or self-leave for non-sole-owner)* Removes member from project and unassigns them from open tasks/issues or keeps historical reference (explicitly unassigns active tasks if `unassign=true`, default unassigns open tasks/issues in project).

---

## 5. Tasks & Kanban Workflow (`/tasks` & `/projects/:projectId/tasks`)

### `GET /api/v1/tasks`
*(Auth required)* Lists tasks across all projects accessible to the authenticated user, supporting the same filter/sort/pagination query parameters as `GET /api/v1/projects/:projectId/tasks` plus an optional `projectId` filter.

### `GET /api/v1/projects/:projectId/tasks`
*(Role: `viewer`+)* Lists tasks with search, filtering, sorting, and pagination.

**Query Params**:
- `status`: `'todo' | 'in_progress' | 'review' | 'completed'` (comma-separated supported)
- `priority`: `'low' | 'medium' | 'high' | 'urgent'` (comma-separated supported)
- `assignee`: `userId` or `'unassigned'` or `'me'`
- `overdue`: `'true'` (returns non-completed tasks where `dueDate < now`)
- `tag`: exact tag string
- `search`: matches `key`, `title`, or `description` (case-insensitive)
- `sortBy`: `'position' | 'dueDate' | 'priority' | 'createdAt' | 'updatedAt'` (default `'position'`)
- `order`: `'asc' | 'desc'` (default `'asc'`)
- `page` (default `1`), `limit` (default `50`, max `100`)

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "tasks": [
      {
        "_id": "6650a3b0c1a2b3c4d5e6f901",
        "key": "CORE-1",
        "title": "Implement JWT refresh rotation",
        "status": "in_progress",
        "priority": "high",
        "position": 0,
        "assignee": {
          "_id": "6650a1f0c1a2b3c4d5e6f701",
          "name": "Aarav Mehta",
          "avatarColor": "#4F46E5"
        },
        "reporter": {
          "_id": "6650a1f0c1a2b3c4d5e6f702",
          "name": "Priya Nair"
        },
        "dueDate": "2026-12-20T18:00:00.000Z",
        "tags": ["auth", "backend"],
        "completedAt": null,
        "createdAt": "2026-12-11T10:00:00.000Z",
        "updatedAt": "2026-12-11T15:30:00.000Z"
      }
    ]
  },
  "meta": { "page": 1, "limit": 50, "total": 1, "totalPages": 1 }
}
```

---

### `POST /api/v1/projects/:projectId/tasks`
*(Role: `member`+)* Creates a task in the project. Generates sequential `key` (e.g., `CORE-2`) and sets `position` to the end of the target status column.

**Request Body**:
```json
{
  "title": "Add rate limiting to login endpoint",
  "description": "Limit 20 requests per 15 minutes per IP",
  "status": "todo",
  "priority": "medium",
  "assignee": "6650a1f0c1a2b3c4d5e6f701",
  "dueDate": "2026-12-22T12:00:00.000Z",
  "tags": ["security"]
}
```
*Validation*: If `assignee` is provided, service verifies the user is a member of `:projectId` (`400 VALIDATION_ERROR` otherwise).

**Response `201 Created`**: Returns populated task object.

---

### `GET /api/v1/projects/:projectId/tasks/:taskId`
*(Role: `viewer`+)* Returns full task details plus a summary list of any `issues` linked via `linkedTask`.

---

### `PATCH /api/v1/projects/:projectId/tasks/:taskId`
*(Role: `member`+)* Updates task fields (`title`, `description`, `priority`, `assignee`, `dueDate`, `tags`, `status`). Automatically sets/clears `completedAt` if `status` enters or leaves `'completed'`.

---

### `PATCH /api/v1/projects/:projectId/tasks/:taskId/move`
*(Role: `member`+)* Dedicated Kanban transition endpoint that updates `status` and reorders `position` cleanly within source/target columns.

**Request Body**:
```json
{
  "status": "review",
  "position": 1
}
```

**Response `200 OK`**: Returns updated task.

---

### `DELETE /api/v1/projects/:projectId/tasks/:taskId`
*(Role: `maintainer`+)* Deletes task, removes its comments, and clears `linkedTask` on any referencing issues (`$set: { linkedTask: null }`).

---

## 6. Issues (`/issues` & `/projects/:projectId/issues`)

### `GET /api/v1/issues`
*(Auth required)* Lists issues across all projects accessible to the authenticated user, supporting the same filter/sort/pagination query parameters as `GET /api/v1/projects/:projectId/issues` plus an optional `projectId` filter.

### `GET /api/v1/projects/:projectId/issues`
*(Role: `viewer`+)* Lists issues with filtering, search, sorting, and pagination.

**Query Params**:
- `status`: `'open' | 'investigating' | 'resolved' | 'closed'`
- `severity`: `'low' | 'medium' | 'high' | 'critical'`
- `type`: `'bug' | 'blocker' | 'enhancement' | 'security'`
- `assignee`: `userId` or `'unassigned'` or `'me'`
- `linkedTask`: `taskId`
- `search`: matches `key`, `title`, or `description`
- `sortBy`: `'severity' | 'createdAt' | 'updatedAt'` (default `'createdAt'`)
- `order`: `'asc' | 'desc'` (default `'desc'`)
- `page`, `limit`

---

### `POST /api/v1/projects/:projectId/issues`
*(Role: `member`+)* Reports a new issue. Generates sequential key (`CORE-ISS-1`).

**Request Body**:
```json
{
  "title": "Refresh cookie ignored on Safari localhost",
  "description": "Steps to reproduce...",
  "type": "bug",
  "severity": "high",
  "linkedTask": "6650a3b0c1a2b3c4d5e6f901",
  "assignee": "6650a1f0c1a2b3c4d5e6f701"
}
```
*Validation*: `linkedTask` (if provided) must exist inside `:projectId`; `assignee` (if provided) must be a project member.

**Response `201 Created`**: Returns populated issue.

---

### `GET /api/v1/projects/:projectId/issues/:issueId`
*(Role: `viewer`+)* Returns issue details with populated `reporter`, `assignee`, `resolvedBy`, and `linkedTask` (`_id`, `key`, `title`, `status`).

---

### `PATCH /api/v1/projects/:projectId/issues/:issueId`
*(Role: `member`+)* Updates issue attributes, assignment, status, or resolution.

**Business Rules**:
- Transitioning `status` to `'resolved'` or `'closed'` requires non-empty `resolutionNotes` (either in request body or already set) and automatically sets `resolvedBy` and `resolvedAt`.
- Reopening (`'open'` / `'investigating'`) clears `resolvedAt` and `resolvedBy`.

**Request Body** (example resolution):
```json
{
  "status": "resolved",
  "resolutionNotes": "Adjusted SameSite attribute for local HTTP dev environment."
}
```

---

### `DELETE /api/v1/projects/:projectId/issues/:issueId`
*(Role: `maintainer`+)* Deletes the issue and its associated comments.

---

## 7. Comments (`/projects/:projectId` & `/tasks/:taskId/comments`)

### `GET /api/v1/tasks/:taskId/comments`
*(Auth required, verifies caller is a `viewer`+ member of the task's project)* Lists task comments in chronological order (`page`, `limit`).

### `POST /api/v1/tasks/:taskId/comments`
*(Auth required, verifies caller is a `member`+ of the task's project)* Adds a comment to the task.

### `GET /api/v1/projects/:projectId/:targetType/:targetId/comments`
*(Role: `viewer`+)* Lists comments in chronological order (`targetType` is `'tasks'` or `'issues'`).

**Query Params**: `page` (default `1`), `limit` (default `30`, max `100`).

---

### `POST /api/v1/projects/:projectId/:targetType/:targetId/comments`
*(Role: `member`+)* Adds a comment to a task or issue within `:projectId`.

**Request Body**:
```json
{
  "body": "Verified the fix locally; ready for review."
}
```

**Response `201 Created`**:
```json
{
  "success": true,
  "data": {
    "comment": {
      "_id": "6650a5c0c1a2b3c4d5e6fa01",
      "targetType": "task",
      "targetId": "6650a3b0c1a2b3c4d5e6f901",
      "author": {
        "_id": "6650a1f0c1a2b3c4d5e6f701",
        "name": "Aarav Mehta",
        "avatarColor": "#4F46E5"
      },
      "body": "Verified the fix locally; ready for review.",
      "isEdited": false,
      "createdAt": "2026-12-11T16:10:00.000Z"
    }
  }
}
```

---

### `PATCH /api/v1/projects/:projectId/comments/:commentId`
*(Role: `member`+, must be comment `author`)* Edits comment body and sets `isEdited: true`.

---

### `DELETE /api/v1/projects/:projectId/comments/:commentId`
*(Role: comment `author`, or project `maintainer`/`owner`)* Deletes the comment.

---

## 8. Analytics (`/analytics` & `/projects/:projectId/analytics`)

### `GET /api/v1/projects/:projectId/analytics`
*(Role: `viewer`+)* Returns aggregated metrics for a single project.

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "tasks": {
      "total": 24,
      "overdue": 3,
      "completionRate": 45.8,
      "byStatus": {
        "todo": 6,
        "in_progress": 5,
        "review": 2,
        "completed": 11
      },
      "byPriority": {
        "low": 4,
        "medium": 11,
        "high": 7,
        "urgent": 2
      },
      "byAssignee": [
        { "userId": "6650a1f0c1a2b3c4d5e6f701", "name": "Aarav Mehta", "total": 9, "completed": 5 }
      ]
    },
    "issues": {
      "total": 8,
      "byStatus": {
        "open": 2,
        "investigating": 1,
        "resolved": 4,
        "closed": 1
      },
      "bySeverity": {
        "low": 2,
        "medium": 3,
        "high": 2,
        "critical": 1
      }
    }
  }
}
```

---

### `GET /api/v1/analytics/overview`
*(Auth required)* Returns cross-project summary metrics for the authenticated user's personal dashboard.

**Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "activeProjectsCount": 3,
    "myAssignedTasks": {
      "total": 12,
      "dueSoonCount": 4,
      "overdueCount": 1,
      "byStatus": {
        "todo": 4,
        "in_progress": 5,
        "review": 1,
        "completed": 2
      }
    },
    "myAssignedIssuesOpen": 2
  }
}
```
