// Projects per client: type, status, dates, milestones, checklist tasks (from templates or one-off),
// notes on the timeline.
import { all, one, run, tx } from '../db.ts';
import { currentUser } from '../router.ts';
import type { AppContext, Router } from '../router.ts';
import { notFound } from '../errors.ts';
import { paramId, parse, v } from '../validate.ts';
import { audit } from '../audit.ts';
import { isoNow, logActivity, today } from '../util.ts';
import { advanceStage } from '../pipeline.ts';
import { getClient } from './clients.ts';
import { CHECKLISTS, getChecklist } from '../checklists.ts';
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL, PROJECT_TYPES, PROJECT_TYPE_LABEL } from '../../shared/constants.ts';
import type { ProjectStatus, ProjectType } from '../../shared/constants.ts';

interface ProjectRow {
  id: number;
  client_id: number;
  quote_id: number | null;
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

function getProject(app: AppContext, id: number): ProjectRow {
  const p = one<ProjectRow>(app.db, 'SELECT * FROM projects WHERE id = ?', id);
  if (!p) throw notFound('Project not found.');
  return p;
}

const templateIds = CHECKLISTS.map((c) => c.id);
const templateField = v.str({ max: 40, check: (s) => (templateIds.includes(s) ? '' : 'Choose a checklist from the list.') });

function addChecklist(app: AppContext, projectId: number, templateId: string): number {
  const tpl = getChecklist(templateId);
  if (!tpl) return 0;
  const start = one<{ n: number }>(app.db, 'SELECT COALESCE(MAX(position), 0) AS n FROM project_tasks WHERE project_id = ?', projectId)?.n ?? 0;
  tpl.items.forEach((title, i) => {
    run(app.db, 'INSERT INTO project_tasks (project_id, section, title, position) VALUES (?, ?, ?, ?)', projectId, tpl.title, title, start + i + 1);
  });
  return tpl.items.length;
}

function touch(app: AppContext, id: number): void {
  run(app.db, 'UPDATE projects SET updated_at = ? WHERE id = ?', isoNow(app), id);
}

const projectShape = {
  name: v.str({ max: 120 }),
  type: v.enumOf(PROJECT_TYPES),
  status: v.enumOf(PROJECT_STATUSES, { default: 'planned' }),
  start_date: v.date(),
  due_date: v.date()
};

export default function projectRoutes(r: Router): void {
  r.get('/api/projects', (ctx) => {
    const status = ctx.query.get('status') ?? '';
    const clientId = Number(ctx.query.get('client_id') ?? 0);
    const where: string[] = [];
    const params: Array<string | number> = [];
    if ((PROJECT_STATUSES as readonly string[]).includes(status)) {
      where.push('p.status = ?');
      params.push(status);
    } else if (status === 'open') {
      where.push("p.status NOT IN ('done', 'cancelled')");
    }
    if (Number.isSafeInteger(clientId) && clientId > 0) {
      where.push('p.client_id = ?');
      params.push(clientId);
    }
    const projects = all(
      ctx.app.db,
      `SELECT p.*, c.business_name AS client_name,
        (SELECT COUNT(*) FROM project_tasks t WHERE t.project_id = p.id) AS tasks_total,
        (SELECT COUNT(*) FROM project_tasks t WHERE t.project_id = p.id AND t.done = 1) AS tasks_done
       FROM projects p JOIN clients c ON c.id = p.client_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'review' THEN 1 WHEN 'planned' THEN 2 WHEN 'on_hold' THEN 3 ELSE 4 END, p.due_date IS NULL, p.due_date, p.id DESC
       LIMIT 1000`,
      ...params
    );
    return { projects, today: today(ctx.app) };
  });

  r.get('/api/projects/checklists', () => ({ checklists: CHECKLISTS }));

  r.post('/api/projects', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const b = parse({ client_id: v.id({ required: true }), quote_id: v.id(), template: templateField, ...projectShape }, ctx.body);
    const id = tx(app.db, () => {
      const client = getClient(app, b.client_id as number);
      if (b.quote_id) {
        const q = one<{ client_id: number }>(app.db, 'SELECT client_id FROM quotes WHERE id = ?', b.quote_id);
        if (!q || q.client_id !== client.id) throw notFound('That quote does not belong to this client.');
      }
      const name = b.name || `${PROJECT_TYPE_LABEL[b.type]} for ${client.business_name}`.slice(0, 120);
      const now = isoNow(app);
      const pid = run(
        app.db,
        'INSERT INTO projects (client_id, quote_id, name, type, status, start_date, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        client.id, b.quote_id, name, b.type, b.status, b.start_date, b.due_date, now, now
      ).lastInsertRowid;
      const n = b.template ? addChecklist(app, pid, b.template) : 0;
      logActivity(app, { clientId: client.id, projectId: pid, kind: 'project', summary: `Project "${name}" created${n ? ` with ${n} checklist steps` : ''}`, refType: 'project', refId: pid });
      if (b.status === 'active') advanceStage(app, client.id, 'in_progress', `project started`);
      audit(app.db, now, { actor: me, action: 'project_create', targetType: 'project', targetId: pid, details: { template: b.template || null } });
      return pid;
    });
    return { project: getProject(app, id) };
  });

  r.get('/api/projects/:id', (ctx) => {
    const app = ctx.app;
    const project = getProject(app, paramId(ctx.params.id));
    const client = getClient(app, project.client_id);
    return {
      project,
      client: { id: client.id, business_name: client.business_name, contact_name: client.contact_name, phone: client.phone, stage: client.stage },
      quote: project.quote_id ? one(app.db, 'SELECT id, number, status, total FROM quotes WHERE id = ?', project.quote_id) : null,
      milestones: all(app.db, 'SELECT id, title, due_date, done, position FROM project_milestones WHERE project_id = ? ORDER BY due_date IS NULL, due_date, position, id', project.id),
      tasks: all(app.db, 'SELECT id, section, title, done, done_at, position FROM project_tasks WHERE project_id = ? ORDER BY position, id', project.id),
      activities: all(app.db, 'SELECT id, at, kind, summary FROM activities WHERE project_id = ? ORDER BY at DESC, id DESC LIMIT 200', project.id),
      quotes: all(app.db, "SELECT id, number, title FROM quotes WHERE client_id = ? AND status = 'accepted' ORDER BY id DESC", project.client_id)
    };
  });

  r.put('/api/projects/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ ...projectShape, name: v.str({ max: 120, required: true }), quote_id: v.id() }, ctx.body);
    tx(app.db, () => {
      const before = getProject(app, id);
      if (b.quote_id) {
        const q = one<{ client_id: number }>(app.db, 'SELECT client_id FROM quotes WHERE id = ?', b.quote_id);
        if (!q || q.client_id !== before.client_id) throw notFound('That quote does not belong to this client.');
      }
      run(
        app.db,
        'UPDATE projects SET name = ?, type = ?, status = ?, start_date = ?, due_date = ?, quote_id = ?, updated_at = ? WHERE id = ?',
        b.name, b.type, b.status, b.start_date, b.due_date, b.quote_id, isoNow(app), id
      );
      if (before.status !== b.status) {
        logActivity(app, {
          clientId: before.client_id,
          projectId: id,
          kind: 'project',
          summary: `Project "${b.name}": ${PROJECT_STATUS_LABEL[before.status]} → ${PROJECT_STATUS_LABEL[b.status]}`
        });
        if (b.status === 'active') advanceStage(app, before.client_id, 'in_progress', 'project started');
        if (b.status === 'review') advanceStage(app, before.client_id, 'review', 'project in client review');
        if (b.status === 'done') advanceStage(app, before.client_id, 'delivered', 'project done');
      }
      const changed = (['name', 'type', 'status', 'start_date', 'due_date', 'quote_id'] as const).filter((k) => before[k] !== b[k]);
      if (changed.length) audit(app.db, isoNow(app), { actor: me, action: 'project_update', targetType: 'project', targetId: id, details: { fields: changed } });
    });
    return { project: getProject(app, id) };
  });

  r.delete('/api/projects/:id', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    tx(app.db, () => {
      const p = getProject(app, id);
      run(app.db, 'DELETE FROM projects WHERE id = ?', id);
      logActivity(app, { clientId: p.client_id, kind: 'project', summary: `Project "${p.name}" deleted` });
      audit(app.db, isoNow(app), { actor: me, action: 'project_delete', targetType: 'project', targetId: id });
    });
    return { ok: true };
  });

  r.post('/api/projects/:id/checklists', (ctx) => {
    const me = currentUser(ctx);
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ template: v.str({ max: 40, required: true, check: (s) => (templateIds.includes(s) ? '' : 'Choose a checklist from the list.') }) }, ctx.body);
    const added = tx(app.db, () => {
      const p = getProject(app, id);
      const n = addChecklist(app, id, b.template);
      logActivity(app, { clientId: p.client_id, projectId: id, kind: 'project', summary: `Checklist "${getChecklist(b.template)?.title}" added (${n} steps)` });
      touch(app, id);
      audit(app.db, isoNow(app), { actor: me, action: 'project_checklist', targetType: 'project', targetId: id, details: { template: b.template } });
      return n;
    });
    return { added };
  });

  r.post('/api/projects/:id/tasks', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ title: v.str({ max: 300, required: true }), section: v.str({ max: 60 }) }, ctx.body);
    tx(app.db, () => {
      getProject(app, id);
      const pos = (one<{ n: number }>(app.db, 'SELECT COALESCE(MAX(position), 0) AS n FROM project_tasks WHERE project_id = ?', id)?.n ?? 0) + 1;
      run(app.db, 'INSERT INTO project_tasks (project_id, section, title, position) VALUES (?, ?, ?, ?)', id, b.section, b.title, pos);
      touch(app, id);
    });
    return { ok: true };
  });

  r.put('/api/projects/:id/tasks/:taskId', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const taskId = paramId(ctx.params.taskId);
    const b = parse({ title: v.str({ max: 300, required: true }), done: v.bool() }, ctx.body);
    tx(app.db, () => {
      const p = getProject(app, id);
      const t = one<{ id: number; done: number; title: string }>(app.db, 'SELECT id, done, title FROM project_tasks WHERE id = ? AND project_id = ?', taskId, id);
      if (!t) throw notFound('Task not found.');
      run(app.db, 'UPDATE project_tasks SET title = ?, done = ?, done_at = ? WHERE id = ?', b.title, b.done, b.done ? isoNow(app) : null, taskId);
      if (!!t.done !== b.done && b.done) {
        logActivity(app, { clientId: p.client_id, projectId: id, kind: 'task', summary: `Done: ${b.title}` });
      }
      touch(app, id);
    });
    return { ok: true };
  });

  r.delete('/api/projects/:id/tasks/:taskId', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const taskId = paramId(ctx.params.taskId);
    tx(app.db, () => {
      getProject(app, id);
      const n = run(app.db, 'DELETE FROM project_tasks WHERE id = ? AND project_id = ?', taskId, id).changes;
      if (!n) throw notFound('Task not found.');
      touch(app, id);
    });
    return { ok: true };
  });

  r.post('/api/projects/:id/milestones', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ title: v.str({ max: 200, required: true }), due_date: v.date() }, ctx.body);
    tx(app.db, () => {
      const p = getProject(app, id);
      const pos = (one<{ n: number }>(app.db, 'SELECT COALESCE(MAX(position), 0) AS n FROM project_milestones WHERE project_id = ?', id)?.n ?? 0) + 1;
      run(app.db, 'INSERT INTO project_milestones (project_id, title, due_date, position) VALUES (?, ?, ?, ?)', id, b.title, b.due_date, pos);
      logActivity(app, { clientId: p.client_id, projectId: id, kind: 'milestone', summary: `Milestone added: ${b.title}${b.due_date ? ` (due ${b.due_date})` : ''}` });
      touch(app, id);
    });
    return { ok: true };
  });

  r.put('/api/projects/:id/milestones/:mid', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const mid = paramId(ctx.params.mid);
    const b = parse({ title: v.str({ max: 200, required: true }), due_date: v.date(), done: v.bool() }, ctx.body);
    tx(app.db, () => {
      const p = getProject(app, id);
      const m = one<{ done: number }>(app.db, 'SELECT done FROM project_milestones WHERE id = ? AND project_id = ?', mid, id);
      if (!m) throw notFound('Milestone not found.');
      run(app.db, 'UPDATE project_milestones SET title = ?, due_date = ?, done = ? WHERE id = ?', b.title, b.due_date, b.done, mid);
      if (!m.done && b.done) logActivity(app, { clientId: p.client_id, projectId: id, kind: 'milestone', summary: `Milestone reached: ${b.title}` });
      touch(app, id);
    });
    return { ok: true };
  });

  r.delete('/api/projects/:id/milestones/:mid', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const mid = paramId(ctx.params.mid);
    tx(app.db, () => {
      getProject(app, id);
      const n = run(app.db, 'DELETE FROM project_milestones WHERE id = ? AND project_id = ?', mid, id).changes;
      if (!n) throw notFound('Milestone not found.');
      touch(app, id);
    });
    return { ok: true };
  });

  r.post('/api/projects/:id/notes', (ctx) => {
    const app = ctx.app;
    const id = paramId(ctx.params.id);
    const b = parse({ text: v.str({ max: 1000, required: true, oneLine: false }) }, ctx.body);
    tx(app.db, () => {
      const p = getProject(app, id);
      logActivity(app, { clientId: p.client_id, projectId: id, kind: 'note', summary: b.text });
      touch(app, id);
    });
    return { ok: true };
  });
}
