import { Response } from 'express';
import { database } from '../db.instance';
import { AuthenticatedRequest } from '../types';
import { normalizeTask, enrichWithManagerNames } from '../utils/task.utils';
import * as dbExports from '../db';
const {
  findUserById,
} = (dbExports as any) || {};

export const listTasks = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const db = await database;
  // parse query params for server-side filtering/pagination
  const q: any = req.query || {};
  const page = Number(q.page || 1);
  // default server-side page size is 10
  const pageSize = Number(q.pageSize || 10);
  const fetchAll = q.all === 'true' || q.all === true;
  const search = typeof q.search === 'string' ? q.search : undefined;
  const status = typeof q.status === 'string' ? q.status : undefined;
  const priority = typeof q.priority === 'string' ? q.priority : undefined;
  const sortBy = typeof q.sortBy === 'string' ? q.sortBy : 'id';
  const sortDir = typeof q.sortDir === 'string' ? q.sortDir : 'DESC';
  let assignedTo = q.assignedTo !== undefined ? Number(q.assignedTo) : undefined;
  let createdBy = q.createdBy !== undefined ? Number(q.createdBy) : undefined;
  // enforce RBAC: users see own assigned tasks, managers see tasks they created, admin can see all or filter
  if (req.user.role === 'user') {
    assignedTo = req.user.id;
  } else if (req.user.role === 'manager') {
    createdBy = req.user.id;
  }
  // build dynamic query and fetch count + rows
  const where: string[] = [];
  const params: any[] = [];
  // detect existing columns to avoid SQL errors on older schemas
  let cols: string[] = [];
  try {
    cols = await new Promise<string[]>((resolve, reject) => {
      db.all("PRAGMA table_info('tasks')", (err: Error | null, rows: any[]) => {
        if (err) return reject(err);
        resolve((rows || []).map((r: any) => r.name));
      });
    });
  } catch (_) {
    cols = [];
  }
  const assignedCols: string[] = [];
  if (cols.includes('assignedTo')) assignedCols.push('assignedTo');
  if (cols.includes('assigned_to')) assignedCols.push('assigned_to');
  const createdCols: string[] = [];
  if (cols.includes('createdBy')) createdCols.push('createdBy');
  if (cols.includes('created_by')) createdCols.push('created_by');
  if (assignedTo !== undefined && assignedCols.length) {
    where.push('(' + assignedCols.map((c) => `${c} = ?`).join(' OR ') + ')');
    for (let i = 0; i < assignedCols.length; i++) params.push(assignedTo);
  }
  if (createdBy !== undefined && createdCols.length) {
    where.push('(' + createdCols.map((c) => `${c} = ?`).join(' OR ') + ')');
    for (let i = 0; i < createdCols.length; i++) params.push(createdBy);
  }
  if (search) { where.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  if (status) { where.push('status = ?'); params.push(status); }
  if (priority) { where.push('priority = ?'); params.push(priority); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortMap: Record<string, string> = { dueDate: 'due_date', createdAt: 'created_at' };
  const safeSort = ['id', 'title', 'priority', 'status', 'due_date', 'created_at', 'dueDate', 'createdAt'].includes(sortBy) ? (sortMap[sortBy] || sortBy) : 'id';
  const safeDir = String(sortDir).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const countSql = `SELECT COUNT(1) as total FROM tasks ${whereSql}`;
  if (fetchAll) {
    const rows: any[] = await new Promise((resolve, reject) => {
      db.all(`SELECT * FROM tasks ${whereSql} ORDER BY ${safeSort} ${safeDir}`, params, (err: Error | null, rows: any[]) => { if (err) return reject(err); resolve(rows || []); });
    });
    const tasks = (rows || []).map((r: any) => normalizeTask(r));
    await enrichWithManagerNames(tasks, db);
    return res.json({ tasks, total: tasks.length, page: 1, pageSize: tasks.length });
  }

  const offset = (Math.max(1, Number(page)) - 1) * Number(pageSize);
  const total: number = await new Promise((resolve, reject) => {
    db.get(countSql, params, (err: Error | null, row: any) => { if (err) return reject(err); resolve(row?.total || 0); });
  });
  const rows: any[] = await new Promise((resolve, reject) => {
    db.all(`SELECT * FROM tasks ${whereSql} ORDER BY ${safeSort} ${safeDir} LIMIT ? OFFSET ?`, [...params, Number(pageSize), offset], (err: Error | null, rows: any[]) => { if (err) return reject(err); resolve(rows || []); });
  });
  const tasks = (rows || []).map((r: any) => normalizeTask(r));
  await enrichWithManagerNames(tasks, db);
  return res.json({ tasks, total: total || 0, page, pageSize });
};

export const createTask = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || (req.user.role !== 'manager' && req.user.role !== 'admin')) return res.status(403).json({ error: 'Manager or admin access required' });
  const { title, description, priority, dueDate, assignedTo } = req.body || {};
  if (!title || typeof title !== 'string' || title.trim().length < 3) return res.status(400).json({ error: 'Task title is required', field: 'title' });
  if (!['low', 'medium', 'high'].includes(priority || 'medium')) return res.status(400).json({ error: 'Priority must be low, medium, or high', field: 'priority' });
  if (assignedTo !== undefined && Number.isNaN(Number(assignedTo))) return res.status(400).json({ error: 'assignedTo must be a user id', field: 'assignedTo' });
  const db = await database;
  const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
  if (assignedTo && (!assignee || assignee.role === 'admin')) return res.status(400).json({ error: 'Assigned user must be a valid employee account', field: 'assignedTo' });
  let createdId: number;
  // ensure tasks table has expected columns (migrate older schemas)
  try {
    const cols: string[] = await new Promise((resolve, reject) => {
      db.all("PRAGMA table_info('tasks')", (err: Error | null, rows: any[]) => {
        if (err) return reject(err);
        resolve((rows || []).map((r: any) => r.name));
      });
    });
    const toAdd: Array<{ col: string; sql: string }> = [];
    if (!cols.includes('description')) toAdd.push({ col: 'description', sql: "description TEXT" });
    if (!cols.includes('status')) toAdd.push({ col: 'status', sql: "status TEXT DEFAULT 'new'" });
    if (!cols.includes('priority')) toAdd.push({ col: 'priority', sql: "priority TEXT DEFAULT 'medium'" });
    if (!cols.includes('dueDate')) toAdd.push({ col: 'dueDate', sql: 'dueDate TEXT' });
    if (!cols.includes('assignedTo')) toAdd.push({ col: 'assignedTo', sql: 'assignedTo INTEGER' });
    if (!cols.includes('createdBy')) toAdd.push({ col: 'createdBy', sql: 'createdBy INTEGER' });
    if (!cols.includes('createdAt')) toAdd.push({ col: 'createdAt', sql: "createdAt TEXT DEFAULT CURRENT_TIMESTAMP" });
    if (!cols.includes('assignedToName') && !cols.includes('assigned_to_name')) toAdd.push({ col: 'assignedToName', sql: "assignedToName TEXT" });
    for (const a of toAdd) {
      // best-effort add column
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      await new Promise((resolve) => db.run(`ALTER TABLE tasks ADD COLUMN ${a.sql}`, () => resolve(undefined)));
    }
  } catch (_) {
    // ignore migration errors and continue
  }
  try {
    // compute assignee name if provided
    const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
    const assigneeName = assignee ? assignee.name : null;
    createdId = await new Promise((resolve, reject) => {
      db.run('INSERT INTO tasks (title, description, status, priority, due_date, assigned_to, assigned_to_name, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [title.trim(), description?.trim() || '', 'open', priority, dueDate || '', assignedTo ? Number(assignedTo) : null, assigneeName, req.user!.id], function (this: any, err: Error | null) {
        if (err) return reject(err);
        resolve(this.lastID);
      });
    });
  } catch (err: any) {
    // Retry without dueDate column if the schema doesn't include it
    if (String(err?.message || '').includes('no column named dueDate')) {
      const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
      const assigneeName = assignee ? assignee.name : null;
      createdId = await new Promise((resolve, reject) => {
        db.run('INSERT INTO tasks (title, description, status, priority, assigned_to, assigned_to_name, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', [title.trim(), description?.trim() || '', 'open', priority, assignedTo ? Number(assignedTo) : null, assigneeName, req.user!.id], function (this: any, e: Error | null) {
          if (e) return reject(e);
          resolve(this.lastID);
        });
      });
    } else throw err;
  }
  const task = { id: createdId!, title: title.trim(), description: description?.trim() || '', status: 'open', priority, dueDate: dueDate || null, assignedTo: assignedTo ? Number(assignedTo) : null, createdBy: req.user!.id };
  // insert one audit row per field (best-effort)
  try {
    const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
    const createFields = [
      { field: 'title',          val: task.title },
      { field: 'description',    val: task.description },
      { field: 'status',         val: task.status },
      { field: 'priority',       val: task.priority },
      { field: 'dueDate',        val: task.dueDate || '' },
      { field: 'assignedTo',     val: task.assignedTo != null ? String(task.assignedTo) : '' },
      { field: 'assignedToName', val: assignee ? assignee.name : '' },
    ];
    for (const f of createFields) {
      if (f.val !== '' && f.val != null) {
        db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ['task', task.id, 'create', req.user?.id || null, f.field, null, String(f.val)], () => {});
      }
    }
  } catch (_) {}
  return res.status(201).json({ task });
};

export const patchTaskStatus = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const db = await database;
  const rawTask: any = await new Promise((resolve, reject) => {
    db.get('SELECT * FROM tasks WHERE id = ?', [Number(req.params.id)], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
  const task = normalizeTask(rawTask)!;
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (req.user.role === 'user' && task.assignedTo !== req.user!.id) return res.status(403).json({ error: 'This task is not assigned to you' });
  if (req.user.role === 'manager' && task.createdBy !== req.user!.id) return res.status(403).json({ error: 'You can only update tasks you created' });
  // Accept UI-friendly status values and enforce allowed transitions
  const allowedStatuses = ['open', 'new', 'in-progress', 'completed'];
  const nextStatus = req.body?.status;
  if (!allowedStatuses.includes(nextStatus)) return res.status(400).json({ error: `Status must be one of: open, in-progress, completed`, field: 'status' });
  const normalizeStatus = (s: any) => {
    const v = String(s || '').trim();
    const map: Record<string, string> = { new: 'open', todo: 'open', open: 'open', in_progress: 'in-progress', 'in-progress': 'in-progress', completed: 'completed', done: 'completed' };
    return map[v] || v || 'open';
  };
  const currentStatusNorm = normalizeStatus(task.status);
  const nextStatusNorm = normalizeStatus(nextStatus);
  // write the normalized status to DB
  req.body.status = nextStatusNorm;
  const updatedInfo: any = await new Promise((resolve, reject) => {
    db.run('UPDATE tasks SET status = ? WHERE id = ?', [nextStatusNorm, Number(req.params.id)], function (this: any, err: Error | null) {
      if (err) return reject(err);
      if (!this.changes) return reject(new Error('Task not found'));
      resolve({ id: Number(req.params.id), status: nextStatusNorm });
    });
  });
  // Audit log: oldValue captured before the UPDATE above; newValue is the normalized status
  try {
    db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['task', Number(req.params.id), 'update', req.user?.id || null, 'status', currentStatusNorm, nextStatusNorm], () => {});
  } catch (_) {}
  return res.json({ task: { ...task, status: updatedInfo.status } });
};

export const getTask = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const id = Number(req.params.id);
  const db = await database;
  const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  return res.json({ task: normalizeTask(rawTask) });
};

export const updateTask = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const id = Number(req.params.id);
  const db = await database;
  // update task (manager who created it or admin)
  const { title, description, priority, dueDate, assignedTo } = req.body || {};
  const rawTask: any = await new Promise((resolve, reject) => {
    db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); });
  });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  const task = normalizeTask(rawTask);
  if (req.user.role === 'manager' && task!.createdBy !== req.user!.id) return res.status(403).json({ error: 'You can only update tasks you created' });
  if (req.user.role === 'user') return res.status(403).json({ error: 'Forbidden' });
  const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
  if (assignedTo && (!assignee || assignee.role === 'admin')) return res.status(400).json({ error: 'Assigned user must be a valid employee account', field: 'assignedTo' });
  const assigneeName = assignee ? assignee.name : (task!.assignedToName || null);
  await new Promise((resolve, reject) => {
    db.run('UPDATE tasks SET title = ?, description = ?, priority = ?, due_date = ?, assigned_to = ?, assigned_to_name = ? WHERE id = ?', [title || task!.title, description || task!.description, priority || task!.priority, dueDate || task!.dueDate || '', assignedTo ? Number(assignedTo) : task!.assignedTo, assigneeName, id], function (this: any, err: Error | null) { if (err) return reject(err); resolve({ changes: this.changes }); });
  });
  // One audit row per changed field
  try {
    const fieldChanges: Array<{ field: string; oldVal: any; newVal: any }> = [
      { field: 'title',          oldVal: task!.title,               newVal: title || task!.title },
      { field: 'description',    oldVal: task!.description,         newVal: description !== undefined ? description : task!.description },
      { field: 'priority',       oldVal: task!.priority,            newVal: priority || task!.priority },
      { field: 'dueDate',        oldVal: task!.dueDate || '',       newVal: dueDate || task!.dueDate || '' },
      { field: 'assignedTo',     oldVal: task!.assignedTo ?? '',    newVal: assignedTo ? Number(assignedTo) : (task!.assignedTo ?? '') },
      { field: 'assignedToName', oldVal: task!.assignedToName || '', newVal: assigneeName || '' },
    ];
    for (const fc of fieldChanges) {
      if (String(fc.oldVal) !== String(fc.newVal)) {
        db.run(
          'INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ['task', id, 'update', req.user?.id || null, fc.field, String(fc.oldVal), String(fc.newVal)],
          () => {}
        );
      }
    }
  } catch (_) {}
  const rawNew: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
  return res.json({ task: normalizeTask(rawNew) });
};

export const deleteTask = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const id = Number(req.params.id);
  const db = await database;
  const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  await new Promise((resolve, reject) => { db.run('DELETE FROM tasks WHERE id = ?', [id], function (this: any, err: Error | null) { if (err) return reject(err); resolve(undefined); }); });
  try {
    const deleteFields = [
      { field: 'title',          val: rawTask.title },
      { field: 'description',    val: rawTask.description || '' },
      { field: 'status',         val: rawTask.status },
      { field: 'priority',       val: rawTask.priority },
      { field: 'dueDate',        val: rawTask.due_date || '' },
      { field: 'assignedTo',     val: rawTask.assigned_to != null ? String(rawTask.assigned_to) : '' },
      { field: 'assignedToName', val: rawTask.assigned_to_name || '' },
    ];
    for (const f of deleteFields) {
      if (f.val !== '' && f.val != null) {
        db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ['task', id, 'delete', req.user?.id || null, f.field, String(f.val), null], () => {});
      }
    }
  } catch (_) {}
  return res.status(204).send();
};

export const listComments = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const db = await database;
  const taskId = Number(req.params.id);
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  // Ensure task exists
  const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  // Ensure comments table exists (best-effort migration for older DBs)
  try {
    await new Promise((resolve) => db.run(`CREATE TABLE IF NOT EXISTS task_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taskId INTEGER NOT NULL,
      userId INTEGER NOT NULL,
      comment TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(taskId) REFERENCES tasks(id),
      FOREIGN KEY(userId) REFERENCES users(id)
    )`, () => resolve(undefined)));
  } catch (_) {}

  try {
    const comments: any[] = await new Promise((resolve, reject) => { db.all('SELECT tc.*, u.name as userName FROM task_comments tc LEFT JOIN users u ON u.id = tc.userId WHERE taskId = ? ORDER BY id DESC', [taskId], (err: Error | null, rows: any[]) => { if (err) return reject(err); resolve(rows || []); }); });
    return res.json({ comments });
  } catch (err: any) {
    // If the table doesn't exist or other DB issue, return empty comments gracefully
    return res.json({ comments: [] });
  }
};

export const createComment = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const db = await database;
  const taskId = Number(req.params.id);
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  // Ensure task exists
  const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  const task = normalizeTask(rawTask);
  // Ensure comments table exists (best-effort migration for older DBs)
  try {
    await new Promise((resolve) => db.run(`CREATE TABLE IF NOT EXISTS task_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taskId INTEGER NOT NULL,
      userId INTEGER NOT NULL,
      comment TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(taskId) REFERENCES tasks(id),
      FOREIGN KEY(userId) REFERENCES users(id)
    )`, () => resolve(undefined)));
  } catch (_) {}

  const { comment } = req.body || {};
  if (!comment || String(comment).trim().length === 0) return res.status(400).json({ error: 'Comment text is required', field: 'comment' });
  const allowed = req.user.role === 'admin' || (req.user.role === 'manager' && task!.createdBy === req.user!.id) || (req.user.role === 'user' && task!.assignedTo === req.user!.id);
  if (!allowed) return res.status(403).json({ error: 'Forbidden' });
  const created = await new Promise((resolve, reject) => { db.run('INSERT INTO task_comments (taskId, userId, comment) VALUES (?, ?, ?)', [taskId, req.user!.id, String(comment).trim()], function (this: any, err: Error | null) { if (err) return reject(err); resolve({ id: this.lastID, taskId, userId: req.user!.id, comment: String(comment).trim() }); }); });
  try { db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?)', ['task_comment', taskId, 'create', req.user?.id || null, null, String(comment).trim()], () => {}); } catch (_) {}
  return res.status(201).json({ comment: created });
};

export const getTaskAudit = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const db = await database;
  const taskId = Number(req.params.id);
  const rawTask: any = await new Promise((resolve, reject) => {
    db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
  if (!rawTask) return res.status(404).json({ error: 'Task not found' });
  const task = normalizeTask(rawTask);
  const isAllowed = req.user.role === 'admin' || (req.user.role === 'manager' && task!.createdBy === req.user!.id) || (req.user.role === 'user' && task!.assignedTo === req.user!.id);
  if (!isAllowed) return res.status(403).json({ error: 'Forbidden' });
  const logs: any[] = await new Promise((resolve, reject) => {
    db.all('SELECT * FROM audit_logs WHERE entityType = ? AND entityId = ? ORDER BY id DESC', ['task', taskId], (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
  return res.json({ audit: logs });
};
