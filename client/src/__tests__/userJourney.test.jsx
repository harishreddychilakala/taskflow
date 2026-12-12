import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiClient, setAccessToken } from '../api/client';
import App from '../App';

/**
 * Stateful in-memory Express contract adapter mounted on axios so the full React app
 * (including Axios request/response interceptors, token refresh & 401 handling)
 * runs through the complete user journey without modifying production code.
 */
function installContractAdapter() {
  const db = {
    user: {
      _id: 'u1',
      name: 'Aarav Mehta',
      email: 'aarav@taskflow.dev',
      avatarColor: '#4F46E5',
    },
    projects: [],
    tasks: [],
    issues: [],
    comments: [],
    forceUnauthorized: false,
  };

  apiClient.defaults.adapter = async (config) => {
    const url = (config.url || '').replace(/^\/api\/v1/, '');
    const method = (config.method || 'get').toUpperCase();
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {};
    const params = config.params || {};

    const respond = (status, data) => {
      if (status >= 400) {
        const err = new Error(data?.error?.message || 'Request failed');
        err.config = config;
        err.response = { status, data };
        return Promise.reject(err);
      }
      return { status, data, headers: {}, config };
    };

    if (url === '/auth/refresh' && method === 'POST') {
      if (db.forceUnauthorized || !db.loggedIn) {
        return respond(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Not signed in' } });
      }
      return respond(200, { success: true, data: { accessToken: 'token-refreshed', user: db.user } });
    }

    if (url === '/auth/register' && method === 'POST') {
      db.user = { _id: 'u1', name: body.name, email: body.email, avatarColor: '#4F46E5' };
      db.loggedIn = true;
      return respond(201, { success: true, data: { user: db.user, accessToken: 'token-1' } });
    }

    if (url === '/auth/login' && method === 'POST') {
      db.loggedIn = true;
      return respond(200, { success: true, data: { user: db.user, accessToken: 'token-1' } });
    }

    if (url === '/auth/logout' && method === 'POST') {
      db.loggedIn = false;
      return respond(200, { success: true });
    }

    if (db.forceUnauthorized) {
      return respond(401, { success: false, error: { code: 'TOKEN_EXPIRED', message: 'Token expired' } });
    }

    if (url === '/analytics/overview' && method === 'GET') {
      const openIssues = db.issues.filter((i) => ['open', 'investigating'].includes(i.status)).length;
      const completed = db.tasks.filter((t) => t.status === 'completed').length;
      return respond(200, {
        success: true,
        data: {
          activeProjectsCount: db.projects.length,
          totalAccessibleTasks: db.tasks.length,
          totalAccessibleOpenIssues: openIssues,
          myAssignedTasks: {
            total: db.tasks.filter((t) => t.assignee?._id === db.user._id).length,
            overdueCount: 0,
            dueSoonCount: 0,
            byStatus: {
              todo: db.tasks.filter((t) => t.status === 'todo').length,
              in_progress: db.tasks.filter((t) => t.status === 'in_progress').length,
              review: db.tasks.filter((t) => t.status === 'review').length,
              completed,
            },
          },
          myAssignedIssuesOpen: openIssues,
        },
      });
    }

    if (url === '/projects' && method === 'GET') {
      return respond(200, { success: true, data: { projects: db.projects }, meta: { page: 1, limit: 20, total: db.projects.length, totalPages: 1 } });
    }

    if (url === '/projects' && method === 'POST') {
      const proj = {
        _id: `p${db.projects.length + 1}`,
        name: body.name,
        key: body.key,
        description: body.description || '',
        status: 'active',
        myRole: 'owner',
        memberCount: 1,
        members: [{ user: db.user, role: 'owner' }],
      };
      db.projects.push(proj);
      return respond(201, { success: true, data: { project: proj } });
    }

    const projDetailMatch = url.match(/^\/projects\/([^/]+)$/);
    if (projDetailMatch && method === 'GET') {
      const proj = db.projects.find((p) => p._id === projDetailMatch[1]);
      return respond(200, { success: true, data: { project: proj, myRole: 'owner' } });
    }

    const projAnalyticsMatch = url.match(/^\/projects\/([^/]+)\/analytics$/);
    if (projAnalyticsMatch && method === 'GET') {
      const pTasks = db.tasks.filter((t) => t.project._id === projAnalyticsMatch[1]);
      const pIssues = db.issues.filter((i) => i.project._id === projAnalyticsMatch[1]);
      const completed = pTasks.filter((t) => t.status === 'completed').length;
      return respond(200, {
        success: true,
        data: {
          tasks: {
            total: pTasks.length,
            overdue: 0,
            completionRate: pTasks.length ? Math.round((completed / pTasks.length) * 100) : 0,
            byStatus: { todo: 0, in_progress: 0, review: 0, completed },
            byPriority: { low: 0, medium: 0, high: 0, urgent: 0 },
          },
          issues: {
            total: pIssues.length,
            byStatus: { open: pIssues.filter((i) => i.status === 'open').length, investigating: 0, resolved: 0, closed: 0 },
            bySeverity: { low: 0, medium: 0, high: 0, critical: 0 },
          },
        },
      });
    }

    if (url === '/tasks' && method === 'GET') {
      return respond(200, { success: true, data: { tasks: db.tasks } });
    }

    const projTasksMatch = url.match(/^\/projects\/([^/]+)\/tasks$/);
    if (projTasksMatch && method === 'GET') {
      let list = db.tasks.filter((t) => t.project._id === projTasksMatch[1]);
      if (params.search) {
        const q = params.search.toLowerCase();
        list = list.filter((t) => t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q));
      }
      if (params.status) list = list.filter((t) => t.status === params.status);
      if (params.priority) list = list.filter((t) => t.priority === params.priority);
      return respond(200, { success: true, data: { tasks: list } });
    }

    if (projTasksMatch && method === 'POST') {
      const proj = db.projects.find((p) => p._id === projTasksMatch[1]);
      const task = {
        _id: `t${db.tasks.length + 1}`,
        project: { _id: proj._id, name: proj.name, key: proj.key },
        key: `${proj.key}-${db.tasks.length + 1}`,
        title: body.title,
        description: body.description || '',
        status: body.status || 'todo',
        priority: body.priority || 'medium',
        position: db.tasks.length,
        assignee: body.assignee ? db.user : null,
        reporter: db.user,
        dueDate: body.dueDate || null,
        tags: body.tags || [],
      };
      db.tasks.push(task);
      return respond(201, { success: true, data: { task } });
    }

    const taskDetailMatch = url.match(/^\/projects\/([^/]+)\/tasks\/([^/]+)$/);
    if (taskDetailMatch && method === 'GET') {
      const task = db.tasks.find((t) => t._id === taskDetailMatch[2]);
      return respond(200, { success: true, data: { task, linkedIssues: [] } });
    }

    const taskMoveMatch = url.match(/^\/projects\/([^/]+)\/tasks\/([^/]+)\/move$/);
    if (taskMoveMatch && method === 'PATCH') {
      const task = db.tasks.find((t) => t._id === taskMoveMatch[2]);
      task.status = body.status;
      task.position = body.position ?? 0;
      return respond(200, { success: true, data: { task } });
    }

    const taskCommentsMatch = url.match(/^\/projects\/([^/]+)\/tasks\/([^/]+)\/comments$/);
    if (taskCommentsMatch && method === 'GET') {
      const list = db.comments.filter((c) => c.targetId === taskCommentsMatch[2]);
      return respond(200, { success: true, data: { comments: list } });
    }
    if (taskCommentsMatch && method === 'POST') {
      const comment = {
        _id: `c${db.comments.length + 1}`,
        targetType: 'task',
        targetId: taskCommentsMatch[2],
        author: db.user,
        body: body.body,
        isEdited: false,
        createdAt: new Date().toISOString(),
      };
      db.comments.push(comment);
      return respond(201, { success: true, data: { comment } });
    }

    if (url === '/issues' && method === 'GET') {
      return respond(200, { success: true, data: { issues: db.issues } });
    }

    const projIssuesMatch = url.match(/^\/projects\/([^/]+)\/issues$/);
    if (projIssuesMatch && method === 'GET') {
      return respond(200, {
        success: true,
        data: { issues: db.issues.filter((i) => i.project._id === projIssuesMatch[1]) },
      });
    }

    if (projIssuesMatch && method === 'POST') {
      const proj = db.projects.find((p) => p._id === projIssuesMatch[1]);
      const linked = body.linkedTask ? db.tasks.find((t) => t._id === body.linkedTask) : null;
      const issue = {
        _id: `i${db.issues.length + 1}`,
        project: { _id: proj._id, name: proj.name, key: proj.key },
        key: `${proj.key}-ISS-${db.issues.length + 1}`,
        title: body.title,
        description: body.description,
        type: body.type || 'bug',
        severity: body.severity || 'medium',
        status: 'open',
        linkedTask: linked ? { _id: linked._id, key: linked.key, title: linked.title } : null,
        assignee: body.assignee ? db.user : null,
        reporter: db.user,
        resolutionNotes: '',
        createdAt: new Date().toISOString(),
      };
      db.issues.push(issue);
      return respond(201, { success: true, data: { issue } });
    }

    const issueUpdateMatch = url.match(/^\/projects\/([^/]+)\/issues\/([^/]+)$/);
    if (issueUpdateMatch && method === 'PATCH') {
      const issue = db.issues.find((i) => i._id === issueUpdateMatch[2]);
      Object.assign(issue, body);
      return respond(200, { success: true, data: { issue } });
    }

    const issueCommentsMatch = url.match(/^\/projects\/([^/]+)\/issues\/([^/]+)\/comments$/);
    if (issueCommentsMatch && method === 'GET') {
      return respond(200, { success: true, data: { comments: [] } });
    }

    return respond(404, { success: false, error: { code: 'NOT_FOUND', message: `Unhandled ${method} ${url}` } });
  };

  return db;
}

async function pasteText(user, input, text) {
  await user.click(input);
  await user.paste(text);
}

describe('Complete TaskFlow User Journey (Frontend)', () => {
  let db;

  beforeEach(() => {
    setAccessToken(null);
    window.history.pushState({}, '', '/dashboard');
    db = installContractAdapter();
  });

  it('walks through registration, project creation, task assignment, Kanban move, comments, issue resolution, and 401 expiry redirect', async () => {
    // Keep key events, but skip a zero-delay timer between every character in this long journey.
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // 1. Unauthenticated /dashboard redirects to /login
    expect(await screen.findByText(/welcome back to taskflow/i)).toBeInTheDocument();

    // 2. Register with validation check then valid submission
    await user.click(screen.getByRole('link', { name: /create one/i }));
    expect(await screen.findByText(/create your taskflow account/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByText(/name must be at least 2 characters/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Mehta');
    await user.type(screen.getByLabelText(/work email/i), 'aarav@taskflow.dev');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    // Dashboard loads real API-driven metrics
    expect(await screen.findByText(/workspace overview/i)).toBeInTheDocument();

    // 3. Create Project & view Project Detail
    await user.click(screen.getByRole('link', { name: /^projects$/i }));
    await user.click(await screen.findByRole('button', { name: /new project/i }));

    const projDialog = screen.getByRole('dialog');
    await pasteText(user, within(projDialog).getByLabelText(/project name/i), 'Core Platform');
    await pasteText(user, within(projDialog).getByLabelText(/project key/i), 'CORE');
    await pasteText(user, within(projDialog).getByLabelText(/description/i), 'Core MERN backend & UI');
    await user.click(within(projDialog).getByRole('button', { name: /create project/i }));

    expect(await screen.findByText('Core Platform')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /^open$/i }));
    expect(await screen.findByText(/kanban board \(0\)/i)).toBeInTheDocument();

    // 4. Navigate to Tasks page, create & assign task, move Kanban status, and post a comment
    await user.click(screen.getByRole('link', { name: /^tasks$/i }));
    await user.click(await screen.findByRole('button', { name: /new task/i }));

    await pasteText(user, screen.getByLabelText(/^title$/i), 'Implement Kanban drag and drop');
    await user.selectOptions(screen.getByLabelText(/^priority$/i), 'high');
    await user.selectOptions(screen.getByLabelText(/^assignee$/i), 'u1');
    await user.click(screen.getByRole('button', { name: /create task/i }));

    expect(await screen.findByText('Implement Kanban drag and drop')).toBeInTheDocument();

    // Move task from Todo to Completed via status select
    const moveSelect = screen.getByLabelText(/move CORE-1 status/i);
    await user.selectOptions(moveSelect, 'completed');
    await waitFor(() => {
      const completedCol = screen.getByRole('region', { name: /completed column/i });
      expect(within(completedCol).getByText('Implement Kanban drag and drop')).toBeInTheDocument();
    });

    // Open task detail modal & add comment
    await user.click(screen.getByRole('button', { name: 'Implement Kanban drag and drop' }));
    const commentBox = await screen.findByLabelText(/add a comment/i);
    await pasteText(user, commentBox, 'Verified Kanban transitions and state sync.');
    await user.click(screen.getByRole('button', { name: /post comment/i }));
    expect(await screen.findByText('Verified Kanban transitions and state sync.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close modal/i }));

    // 5. Navigate to Issues page, report issue linked to CORE-1, and resolve it
    await user.click(screen.getByRole('link', { name: /^issues$/i }));
    const issueHeading = await screen.findByRole('heading', { level: 2, name: /^issue tracker$/i });
    const issueHeader = issueHeading.closest('.page-header');
    await user.click(within(issueHeader).getByRole('button', { name: /report issue/i }));

    const createDialog = await screen.findByRole('dialog');
    await pasteText(user, within(createDialog).getByLabelText(/^title$/i), 'Mobile header wraps awkwardly');
    await pasteText(user, within(createDialog).getByLabelText(/description/i), 'Topbar overflows at 360px width');
    await user.selectOptions(within(createDialog).getByLabelText(/severity/i), 'high');
    await user.selectOptions(within(createDialog).getByLabelText(/linked task/i), 't1');
    await user.click(within(createDialog).getByRole('button', { name: /submit issue/i }));

    expect(await screen.findByText('Mobile header wraps awkwardly')).toBeInTheDocument();

    // Open update modal & validate required resolution notes
    await user.click(screen.getByRole('button', { name: /update CORE-ISS-1/i }));
    const updateDialog = await screen.findByRole('dialog');
    await user.selectOptions(within(updateDialog).getByLabelText(/^status$/i), 'resolved');
    await user.click(within(updateDialog).getByRole('button', { name: /update issue/i }));
    expect(await screen.findByText(/resolution notes are required/i)).toBeInTheDocument();

    await pasteText(user, within(updateDialog).getByLabelText(/resolution notes/i), 'Added flex-wrap and responsive padding.');
    await user.click(within(updateDialog).getByRole('button', { name: /update issue/i }));

    expect(await screen.findByText(/Resolution: Added flex-wrap and responsive padding\./i)).toBeInTheDocument();

    // 6. Simulate expired token + failed refresh -> redirects to /login with expiry banner
    db.forceUnauthorized = true;
    await user.click(screen.getByRole('link', { name: /^dashboard$/i }));
    expect(await screen.findByText(/your session expired\. please sign in again\./i)).toBeInTheDocument();
  });
});
