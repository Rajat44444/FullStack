import { Request, Response } from 'express';
// Import DB helpers as a single module to avoid ESM/CommonJS interop issues
import * as dbExports from '../db';
const {
  authenticateUser,
  createEmployeeProfile,
  createUser,
  deactivateEmployeeProfile,
  findEmployeeProfileById,
  findTaskById,
  findUserByEmail,
  findUserById,
  initDatabase,
  listEmployeeProfiles,
  listTasks,
  listUsers,
  searchUsers,
  updateEmployeeProfile,
  listTasksQuery,
  listAuditLogs,
  createAuditLog,
} = (dbExports as any) || {};
import { signToken } from '../middleware/auth';
import { registrationSchema, registrationWithRoleSchema } from '../schemas/auth.schema';
import { createEmployeeSchema, updateEmployeeSchema } from '../schemas/employee.schema';

interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser | null;
}

class AppController {
  private readonly database: Promise<any>;

  public constructor(database: Promise<any> = initDatabase()) {
    this.database = database;
  }

  public async handle(req: AuthenticatedRequest, res: Response): Promise<Response> {
    const requestUrl = req.path || req.originalUrl || req.url || '/';

    if (req.method === 'POST' && requestUrl === '/api/register') {
      const parsed = registrationWithRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return res.status(400).json({ error: issue.message, field: issue.path[0] });
      }

      try {
        const db = await this.database;
        const existingUser = await findUserByEmail({ email: parsed.data.email, db });
        if (existingUser) {
          return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
        }
        let requestedRole = (parsed.data as any).role || 'user';
        if (requestedRole === 'admin') {
          const existingAdmin = await new Promise<any>((resolve, reject) => {
            db.get("SELECT id FROM users WHERE role = 'admin' LIMIT 1", (err: Error | null, row: any) => {
              if (err) return reject(err);
              resolve(row || null);
            });
          });
          if (existingAdmin) {
            return res.status(400).json({ error: 'An admin account already exists. Ask your admin to create your account via the Users panel.' });
          }
        }
        // Create user as active so they can log in immediately
        const user = await createUser({ ...parsed.data, role: requestedRole, status: 'active', db });
        // Auto-issue token so frontend can auto-login
        const token = signToken(user as any);
        return res.status(201).json({ message: 'Registration successful', user, token });
      } catch (error: any) {
        if (error?.message?.includes('UNIQUE constraint failed')) {
          return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
        }
        return res.status(500).json({ error: 'Unable to register user' });
      }
    }

    if (req.method === 'POST' && requestUrl === '/api/login') {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      try {
        const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await this.database });
        if (!result) {
          return res.status(401).json({ error: 'Invalid email or password' });
        }
        // Only allow regular 'user' role to sign in at this route. Managers and admins must use their dedicated login route.
        if (result.user.role !== 'user') {
          return res.status(403).json({ error: 'Invalid credentials for this login route' });
        }

        if (result.user.status !== 'active') {
          return res.status(403).json({ error: result.user.status === 'pending' ? 'Your account is pending admin approval' : 'Your account is inactive. Please contact Admin' });
        }
        return res.json({ message: 'Login successful', user: result.user, token: signToken(result.user) });
      } catch {
        return res.status(500).json({ error: 'Unable to log in' });
      }
    }

    if (req.method === 'POST' && requestUrl === '/api/manager/login') {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      try {
        const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await this.database });
        if (!result) {
          return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (result.user.role !== 'manager') {
          return res.status(403).json({ error: 'This account does not have manager access' });
        }
        if (result.user.status !== 'active') {
          return res.status(403).json({ error: result.user.status === 'pending' ? 'Your account is pending admin approval' : 'Your account is inactive. Please contact Admin' });
        }
        return res.json({ message: 'Manager login successful', user: result.user, token: signToken(result.user) });
      } catch {
        return res.status(500).json({ error: 'Unable to log in' });
      }
    }

    if (req.method === 'POST' && requestUrl === '/api/admin/login') {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      try {
        const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await this.database });
        if (!result) {
          return res.status(401).json({ error: 'Invalid email or password' });
        }
        if (result.user.role !== 'admin') {
          return res.status(403).json({ error: 'This account does not have admin access' });
        }
        if (result.user.status !== 'active') {
          return res.status(403).json({ error: result.user.status === 'pending' ? 'Your account is pending admin approval' : 'Your account is inactive. Please contact Admin' });
        }
        return res.json({ message: 'Admin login successful', user: result.user, token: signToken(result.user) });
      } catch {
        return res.status(500).json({ error: 'Unable to log in' });
      }
    }

    if (req.method === 'GET' && requestUrl === '/api/me') {
      if (!req.user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      return res.json({ message: 'User details fetched', url: requestUrl, user: req.user });
    }

    if (requestUrl === '/api/admin/users' && req.method === 'GET') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      return res.json({ users: await listUsers(await this.database) });
    }

    if (requestUrl === '/api/admin/users' && req.method === 'POST') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      const parsed = registrationWithRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return res.status(400).json({ error: issue.message, field: issue.path[0] });
      }
      const db = await this.database;
      const existing = await findUserByEmail({ email: parsed.data.email, db });
      if (existing) return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
      const role = (parsed.data as any).role || 'user';
      try {
        const user = await createUser({ ...parsed.data, role, status: 'active', db });
        return res.status(201).json({ user });
      } catch (error: any) {
        if (error?.message?.includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
        return res.status(500).json({ error: 'Unable to create user' });
      }
    }

    if (requestUrl === '/api/admin/dashboard' && req.method === 'GET') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      const db = await this.database;
      const users = await listUsers(db);
      const tasks: any[] = await new Promise((resolve, reject) => {
        db.all('SELECT * FROM tasks ORDER BY id DESC', (err: Error | null, rows: any[]) => {
          if (err) return reject(err);
          resolve((rows || []).map(r => this.normalizeTask(r)));
        });
      });
      return res.json({ usersCount: users.length, tasksCount: tasks.length, users, tasks });
    }

    const adminUserMatch = requestUrl.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUserMatch && req.method === 'PUT') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      const { status, role } = req.body || {};
      if (!['pending', 'active', 'inactive', 'rejected'].includes(status) || !['user', 'manager', 'admin'].includes(role)) return res.status(400).json({ error: 'Provide a valid status and role' });
      const db = await this.database;
      const targetId = Number(adminUserMatch[1]);
      const oldUser = await findUserById({ id: targetId, db });
      return await new Promise<Response>((resolve) => {
        db.run('UPDATE users SET status = ?, role = ? WHERE id = ?', [status, role, targetId], async function (this: { changes: number }, error: Error | null) {
          if (error) return resolve(res.status(500).json({ error: 'Unable to update user' }));
          if (!this.changes) return resolve(res.status(404).json({ error: 'User not found' }));
          try {
            await createAuditLog({ entityType: 'user', entityId: targetId, action: 'update_status_role', userId: req.user?.id, oldValue: JSON.stringify(oldUser || null), newValue: JSON.stringify({ status, role }), db });
          } catch (_) {
            // audit failure should not block the response
          }
          return resolve(res.json({ message: 'User updated' }));
        });
      });
    }

    if (adminUserMatch && req.method === 'DELETE') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      const db = await this.database;
      const targetId = Number(adminUserMatch[1]);
      if (targetId === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account' });
      const userToDelete = await findUserById({ id: targetId, db });
      if (!userToDelete) return res.status(404).json({ error: 'User not found' });
      return await new Promise<Response>((resolve) => {
        db.run('DELETE FROM users WHERE id = ?', [targetId], async function (this: { changes: number }, error: Error | null) {
          if (error) return resolve(res.status(500).json({ error: 'Unable to delete user' }));
          if (!this.changes) return resolve(res.status(404).json({ error: 'User not found' }));
          try {
            const userDeleteFields = [
              { field: 'name',   val: userToDelete.name },
              { field: 'email',  val: userToDelete.email },
              { field: 'role',   val: userToDelete.role },
              { field: 'status', val: userToDelete.status },
            ];
            for (const f of userDeleteFields) {
              await createAuditLog({ entityType: 'user', entityId: targetId, action: 'delete', userId: req.user?.id, field: f.field, oldValue: String(f.val ?? ''), newValue: null, db });
            }
          } catch (_) {}
          return resolve(res.json({ message: 'User deleted' }));
        });
      });
    }

    if (requestUrl === '/api/employees' && req.method === 'GET') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const db = await this.database;
      const employees = await listEmployeeProfiles({
        db,
        userId: req.user.role === 'user' ? req.user.id : undefined,
        managerId: req.user.role === 'manager' ? req.user.id : undefined,
      });
      return res.json({ employees });
    }

    if (requestUrl === '/api/employees/managers' && req.method === 'GET') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      if (search.trim().length < 2) return res.json({ managers: [] });
      return res.json({ managers: await searchUsers({ db: await this.database, search, roles: ['manager', 'admin'] }) });
    }

    if (requestUrl === '/api/employees/users' && req.method === 'GET') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      if (search.trim().length < 2) return res.json({ users: [] });
      const users = await searchUsers({ db: await this.database, search, userId: req.user.role === 'user' ? req.user.id : undefined });
      return res.json({ users });
    }

    if (requestUrl === '/api/employees' && req.method === 'POST') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const parsed = createEmployeeSchema.safeParse(req.body);
      if (!parsed.success) return this.validationError(res, parsed.error.issues[0]);
      const db = await this.database;
      const targetUserId = req.user.role === 'user' ? req.user.id : parsed.data.userId;
      if (!targetUserId) return res.status(400).json({ error: 'User ID is required for manager and admin profile creation', field: 'userId' });
      const targetUser = await findUserById({ id: targetUserId, db });
      if (!targetUser) return res.status(404).json({ error: 'User not found', field: 'userId' });
      const managerId = req.user.role === 'manager' ? req.user.id : parsed.data.managerId;
      if (managerId) {
        const manager = await findUserById({ id: managerId, db });
        if (!manager || !['manager', 'admin'].includes(manager.role)) return res.status(400).json({ error: 'Select a valid manager account', field: 'managerId' });
      }
      try {
        const employee = await createEmployeeProfile({ ...parsed.data, userId: targetUserId, managerId, db });
        return res.status(201).json({ employee });
      } catch (error: any) {
        if (error?.message?.includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'An employee profile already exists for this user or employee code', field: 'employeeCode' });
        return res.status(500).json({ error: 'Unable to create employee profile' });
      }
    }

    const employeeMatch = requestUrl.match(/^\/api\/employees\/(\d+)$/);
    if (employeeMatch) {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const id = Number(employeeMatch[1]);
      const db = await this.database;
      const employee = await findEmployeeProfileById({ id, db });
      if (!employee) return res.status(404).json({ error: 'Employee profile not found' });
      if (!this.canAccessEmployee(req.user, employee)) return res.status(403).json({ error: 'You do not have access to this employee profile' });
      if (req.method === 'GET') return res.json({ employee });
      if (req.method === 'PUT') {
        const parsed = updateEmployeeSchema.safeParse(req.body);
        if (!parsed.success) return this.validationError(res, parsed.error.issues[0]);
        const managerId = req.user.role === 'manager' ? req.user.id : req.user.role === 'user' ? employee.managerId : parsed.data.managerId;
        const employmentStatus = req.user.role === 'user' ? employee.employmentStatus : parsed.data.employmentStatus;
        if (managerId) {
          const manager = await findUserById({ id: managerId, db });
          if (!manager || !['manager', 'admin'].includes(manager.role)) return res.status(400).json({ error: 'Select a valid manager account', field: 'managerId' });
        }
        try {
          const updatedEmployee = await updateEmployeeProfile({ ...parsed.data, id, managerId, employmentStatus, db });
          return res.json({ employee: updatedEmployee });
        } catch (error: any) {
          if (error?.message?.includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Employee code already exists', field: 'employeeCode' });
          return res.status(500).json({ error: 'Unable to update employee profile' });
        }
      }
      if (req.method === 'DELETE') {
        await deactivateEmployeeProfile({ id, db });
        return res.status(204).send();
      }
    }

    if (req.method === 'GET' && requestUrl === '/api/manager/dashboard') {
      if (!req.user || req.user.role !== 'manager') {
        return res.status(403).json({ error: 'Manager access required' });
      }
      return res.json({ message: 'Manager dashboard data fetched', user: req.user });
    }

    if (requestUrl === '/api/tasks' && req.method === 'GET') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const db = await this.database;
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
        const tasks = (rows || []).map((r: any) => this.normalizeTask(r));
        await this.enrichWithManagerNames(tasks, db);
        return res.json({ tasks, total: tasks.length, page: 1, pageSize: tasks.length });
      }

      const offset = (Math.max(1, Number(page)) - 1) * Number(pageSize);
      const total: number = await new Promise((resolve, reject) => {
        db.get(countSql, params, (err: Error | null, row: any) => { if (err) return reject(err); resolve(row?.total || 0); });
      });
      const rows: any[] = await new Promise((resolve, reject) => {
        db.all(`SELECT * FROM tasks ${whereSql} ORDER BY ${safeSort} ${safeDir} LIMIT ? OFFSET ?`, [...params, Number(pageSize), offset], (err: Error | null, rows: any[]) => { if (err) return reject(err); resolve(rows || []); });
      });
      const tasks = (rows || []).map((r: any) => this.normalizeTask(r));
      await this.enrichWithManagerNames(tasks, db);
      return res.json({ tasks, total: total || 0, page, pageSize });
    }

    if (requestUrl === '/api/tasks' && req.method === 'POST') {
      if (!req.user || (req.user.role !== 'manager' && req.user.role !== 'admin')) return res.status(403).json({ error: 'Manager or admin access required' });
      const { title, description, priority, dueDate, assignedTo } = req.body || {};
      if (!title || typeof title !== 'string' || title.trim().length < 3) return res.status(400).json({ error: 'Task title is required', field: 'title' });
      if (!['low', 'medium', 'high'].includes(priority || 'medium')) return res.status(400).json({ error: 'Priority must be low, medium, or high', field: 'priority' });
      if (assignedTo !== undefined && Number.isNaN(Number(assignedTo))) return res.status(400).json({ error: 'assignedTo must be a user id', field: 'assignedTo' });
      const db = await this.database;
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
      const task = { id: createdId, title: title.trim(), description: description?.trim() || '', status: 'open', priority, dueDate: dueDate || null, assignedTo: assignedTo ? Number(assignedTo) : null, createdBy: req.user!.id };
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
    }

    const taskStatusMatch = requestUrl.match(/^\/api\/tasks\/(\d+)\/status$/);
    if (taskStatusMatch && req.method === 'PATCH') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const db = await this.database;
      const rawTask: any = await new Promise((resolve, reject) => {
        db.get('SELECT * FROM tasks WHERE id = ?', [Number(taskStatusMatch[1])], (err: Error | null, row: any) => {
          if (err) return reject(err);
          resolve(row || null);
        });
      });
      const task = this.normalizeTask(rawTask)!;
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
        db.run('UPDATE tasks SET status = ? WHERE id = ?', [nextStatusNorm, Number(taskStatusMatch[1])], function (this: any, err: Error | null) {
          if (err) return reject(err);
          if (!this.changes) return reject(new Error('Task not found'));
          resolve({ id: Number(taskStatusMatch[1]), status: nextStatusNorm });
        });
      });
      // Audit log: oldValue captured before the UPDATE above; newValue is the normalized status
      try {
        db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ['task', Number(taskStatusMatch[1]), 'update', req.user?.id || null, 'status', currentStatusNorm, nextStatusNorm], () => {});
      } catch (_) {}
      return res.json({ task: { ...task, status: updatedInfo.status } });
    }

    const taskMatch = requestUrl.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch) {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const id = Number(taskMatch[1]);
      const db = await this.database;
      if (req.method === 'PUT') {
        // update task (manager who created it or admin)
        const { title, description, priority, dueDate, assignedTo } = req.body || {};
        const rawTask: any = await new Promise((resolve, reject) => {
          db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); });
        });
        if (!rawTask) return res.status(404).json({ error: 'Task not found' });
        const task = this.normalizeTask(rawTask);
        if (req.user.role === 'manager' && task!.createdBy !== req.user!.id) return res.status(403).json({ error: 'You can only update tasks you created' });
        if (req.user.role === 'user') return res.status(403).json({ error: 'Forbidden' });
        const assignee = assignedTo ? await findUserById({ id: Number(assignedTo), db }) : null;
        if (assignedTo && (!assignee || assignee.role === 'admin')) return res.status(400).json({ error: 'Assigned user must be a valid employee account', field: 'assignedTo' });
        const assigneeName = assignee ? assignee.name : (task!.assignedToName || null);
        const updated = await new Promise((resolve, reject) => {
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
        return res.json({ task: this.normalizeTask(rawNew) });
      }

      if (req.method === 'DELETE') {
        if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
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
      }

      if (req.method === 'GET') {
        const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
        if (!rawTask) return res.status(404).json({ error: 'Task not found' });
        return res.json({ task: this.normalizeTask(rawTask) });
      }
    }

    const taskCommentsMatch = requestUrl.match(/^\/api\/tasks\/(\d+)\/comments$/);
    if (taskCommentsMatch) {
      const db = await this.database;
      const taskId = Number(taskCommentsMatch[1]);
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      // Ensure task exists
      const rawTask: any = await new Promise((resolve, reject) => { db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err: Error | null, row: any) => { if (err) return reject(err); resolve(row || null); }); });
      if (!rawTask) return res.status(404).json({ error: 'Task not found' });
      const task = this.normalizeTask(rawTask);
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

      if (req.method === 'POST') {
        const { comment } = req.body || {};
        if (!comment || String(comment).trim().length === 0) return res.status(400).json({ error: 'Comment text is required', field: 'comment' });
        const allowed = req.user.role === 'admin' || (req.user.role === 'manager' && task!.createdBy === req.user!.id) || (req.user.role === 'user' && task!.assignedTo === req.user!.id);
        if (!allowed) return res.status(403).json({ error: 'Forbidden' });
        const created = await new Promise((resolve, reject) => { db.run('INSERT INTO task_comments (taskId, userId, comment) VALUES (?, ?, ?)', [taskId, req.user!.id, String(comment).trim()], function (this: any, err: Error | null) { if (err) return reject(err); resolve({ id: this.lastID, taskId, userId: req.user!.id, comment: String(comment).trim() }); }); });
        try { db.run('INSERT INTO audit_logs (entityType, entityId, action, userId, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?)', ['task_comment', taskId, 'create', req.user?.id || null, null, String(comment).trim()], () => {}); } catch (_) {}
        return res.status(201).json({ comment: created });
      }

      if (req.method === 'GET') {
        try {
          const comments: any[] = await new Promise((resolve, reject) => { db.all('SELECT tc.*, u.name as userName FROM task_comments tc LEFT JOIN users u ON u.id = tc.userId WHERE taskId = ? ORDER BY id DESC', [taskId], (err: Error | null, rows: any[]) => { if (err) return reject(err); resolve(rows || []); }); });
          return res.json({ comments });
        } catch (err: any) {
          // If the table doesn't exist or other DB issue, return empty comments gracefully
          return res.json({ comments: [] });
        }
      }
    }

    const taskAuditMatch = requestUrl.match(/^\/api\/tasks\/(\d+)\/audit$/);
    if (taskAuditMatch && req.method === 'GET') {
      if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
      const db = await this.database;
      const taskId = Number(taskAuditMatch[1]);
      const rawTask: any = await new Promise((resolve, reject) => {
        db.get('SELECT * FROM tasks WHERE id = ?', [taskId], (err: Error | null, row: any) => {
          if (err) return reject(err);
          resolve(row || null);
        });
      });
      if (!rawTask) return res.status(404).json({ error: 'Task not found' });
      const task = this.normalizeTask(rawTask);
      const isAllowed = req.user.role === 'admin' || (req.user.role === 'manager' && task!.createdBy === req.user!.id) || (req.user.role === 'user' && task!.assignedTo === req.user!.id);
      if (!isAllowed) return res.status(403).json({ error: 'Forbidden' });
      const logs: any[] = await new Promise((resolve, reject) => {
        db.all('SELECT * FROM audit_logs WHERE entityType = ? AND entityId = ? ORDER BY id DESC', ['task', taskId], (err: Error | null, rows: any[]) => {
          if (err) return reject(err);
          resolve(rows || []);
        });
      });
      return res.json({ audit: logs });
    }

    if (requestUrl === '/api/admin/audit' && req.method === 'GET') {
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
      const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : 'task';
      const entityId = req.query.entityId !== undefined ? Number(req.query.entityId) : undefined;
      const page = Number(req.query.page || 1);
      const pageSize = Math.min(Number(req.query.pageSize || 25), 100);
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'id';
      const sortDir = req.query.sortDir === 'ASC' ? 'ASC' : 'DESC';
      const { rows, total } = await listAuditLogs({ db: await this.database, entityType, entityId, page, pageSize, sortBy, sortDir });
      return res.json({ audit: rows, total, page, pageSize });
    }

    if (req.method === 'GET') {
      return res.json({ message: 'GET handler from AppController', url: requestUrl });
    }

    if (req.method === 'POST') {
      return res.status(201).json({ message: 'POST handler from AppController', url: requestUrl, body: req.body });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  private normalizeTask(row: any) {
    if (!row) return null;
    const statusMap: Record<string, string> = {
      new: 'open', todo: 'open', open: 'open', in_progress: 'in-progress', 'in-progress': 'in-progress',
      completed: 'completed', done: 'completed',
    };
    const rawStatus = String(row.status || '');
    return {
      id: row.id,
      title: row.title,
      description: row.description || '',
      status: statusMap[rawStatus] || rawStatus || 'open',
      priority: row.priority || 'medium',
      dueDate: row.due_date || row.dueDate || null,
      assignedTo: row.assigned_to ?? row.assignedTo ?? null,
      assignedToName: row.assigned_to_name || row.assignedToName || null,
      managerName: row.manager_name || null,
      createdBy: row.created_by ?? row.createdBy ?? null,
      createdAt: row.created_at || row.createdAt || null,
    };
  }

  private async enrichWithManagerNames(tasks: any[], db: any): Promise<void> {
    // Manager = the user who created the task (only managers/admins create tasks)
    const creatorIds = [...new Set(tasks.filter(t => t?.createdBy != null).map(t => t!.createdBy as number))];
    if (!creatorIds.length) return;
    const placeholders = creatorIds.map(() => '?').join(',');
    const creators: any[] = await new Promise((resolve) => {
      db.all(
        `SELECT id, name FROM users WHERE id IN (${placeholders})`,
        creatorIds,
        (err: Error | null, rows: any[]) => resolve(err ? [] : (rows || []))
      );
    });
    const creatorMap: Record<number, string> = {};
    creators.forEach(r => { creatorMap[r.id] = r.name; });
    tasks.forEach(t => { if (t) t.managerName = creatorMap[t.createdBy] ?? null; });
  }

  private canAccessEmployee(user: AuthenticatedUser, employee: any): boolean {
    return user.role === 'admin' || employee.userId === user.id || (user.role === 'manager' && employee.managerId === user.id);
  }

  private validationError(res: Response, issue: { message: string; path: PropertyKey[] }): Response {
    return res.status(400).json({ error: issue.message, field: issue.path[0] });
  }
}

export default AppController;
