import { Response } from 'express';
import { database } from '../db.instance';
import { signToken } from '../middleware/auth';
import { registrationWithRoleSchema } from '../schemas/auth.schema';
import { AuthenticatedRequest } from '../types';
import * as dbExports from '../db';
const {
  authenticateUser,
  createUser,
  findUserByEmail,
} = (dbExports as any) || {};

export const register = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const parsed = registrationWithRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({ error: issue.message, field: issue.path[0] });
  }

  try {
    const db = await database;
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
};

export const login = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await database });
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
};

export const managerLogin = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await database });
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
};

export const adminLogin = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await authenticateUser({ email: String(email).trim(), password: String(password), db: await database });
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
};

export const me = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const requestUrl = req.originalUrl || req.path;
  return res.json({ message: 'User details fetched', url: requestUrl, user: req.user });
};

export const managerDashboard = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'manager') {
    return res.status(403).json({ error: 'Manager access required' });
  }
  return res.json({ message: 'Manager dashboard data fetched', user: req.user });
};
