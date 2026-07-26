import { Response } from 'express';
import { database } from '../db.instance';
import { registrationWithRoleSchema } from '../schemas/auth.schema';
import { AuthenticatedRequest } from '../types';
import { normalizeTask } from '../utils/task.utils';
import * as dbExports from '../db';
const {
  createUser: dbCreateUser,
  findUserByEmail,
  findUserById,
  listUsers: dbListUsers,
  createAuditLog,
} = (dbExports as any) || {};

export const adminDashboard = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const db = await database;
  const users = await dbListUsers(db);
  const tasks: any[] = await new Promise((resolve, reject) => {
    db.all('SELECT * FROM tasks ORDER BY id DESC', (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve((rows || []).map((r: any) => normalizeTask(r)));
    });
  });
  return res.json({ usersCount: users.length, tasksCount: tasks.length, users, tasks });
};

export const listUsers = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  return res.json({ users: await dbListUsers(await database) });
};

export const createUser = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const parsed = registrationWithRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({ error: issue.message, field: issue.path[0] });
  }
  const db = await database;
  const existing = await findUserByEmail({ email: parsed.data.email, db });
  if (existing) return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
  const role = (parsed.data as any).role || 'user';
  try {
    const user = await dbCreateUser({ ...parsed.data, role, status: 'active', db });
    return res.status(201).json({ user });
  } catch (error: any) {
    if (error?.message?.includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'An account with this email already exists', field: 'email' });
    return res.status(500).json({ error: 'Unable to create user' });
  }
};

export const updateUser = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const { status, role } = req.body || {};
  if (!['pending', 'active', 'inactive', 'rejected'].includes(status) || !['user', 'manager', 'admin'].includes(role)) return res.status(400).json({ error: 'Provide a valid status and role' });
  const db = await database;
  const targetId = Number(req.params.id);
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
};

export const deleteUser = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const db = await database;
  const targetId = Number(req.params.id);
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
};
