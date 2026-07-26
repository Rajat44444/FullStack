import { Response } from 'express';
import { database } from '../db.instance';
import { createEmployeeSchema, updateEmployeeSchema } from '../schemas/employee.schema';
import { AuthenticatedRequest, AuthenticatedUser } from '../types';
import * as dbExports from '../db';
const {
  createEmployeeProfile,
  deactivateEmployeeProfile,
  findEmployeeProfileById,
  findUserById,
  listEmployeeProfiles,
  searchUsers,
} = (dbExports as any) || {};

function canAccessEmployee(user: AuthenticatedUser, employee: any): boolean {
  return user.role === 'admin' || employee.userId === user.id || (user.role === 'manager' && employee.managerId === user.id);
}

function validationError(res: Response, issue: { message: string; path: PropertyKey[] }): Response {
  return res.status(400).json({ error: issue.message, field: issue.path[0] });
}

export const listEmployees = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const db = await database;
  const employees = await listEmployeeProfiles({
    db,
    userId: req.user.role === 'user' ? req.user.id : undefined,
    managerId: req.user.role === 'manager' ? req.user.id : undefined,
  });
  return res.json({ employees });
};

export const searchManagers = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  if (search.trim().length < 2) return res.json({ managers: [] });
  return res.json({ managers: await searchUsers({ db: await database, search, roles: ['manager', 'admin'] }) });
};

export const searchUsersHandler = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  if (search.trim().length < 2) return res.json({ users: [] });
  const users = await searchUsers({ db: await database, search, userId: req.user.role === 'user' ? req.user.id : undefined });
  return res.json({ users });
};

export const createEmployee = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const parsed = createEmployeeSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues[0]);
  const db = await database;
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
};

export const getEmployee = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const id = Number(req.params.id);
  const db = await database;
  const employee = await findEmployeeProfileById({ id, db });
  if (!employee) return res.status(404).json({ error: 'Employee profile not found' });
  if (!canAccessEmployee(req.user, employee)) return res.status(403).json({ error: 'You do not have access to this employee profile' });
  return res.json({ employee });
};

export const updateEmployee = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const id = Number(req.params.id);
  const db = await database;
  const employee = await findEmployeeProfileById({ id, db });
  if (!employee) return res.status(404).json({ error: 'Employee profile not found' });
  if (!canAccessEmployee(req.user, employee)) return res.status(403).json({ error: 'You do not have access to this employee profile' });
  const parsed = updateEmployeeSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues[0]);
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
};

export const deleteEmployee = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const id = Number(req.params.id);
  const db = await database;
  const employee = await findEmployeeProfileById({ id, db });
  if (!employee) return res.status(404).json({ error: 'Employee profile not found' });
  if (!canAccessEmployee(req.user, employee)) return res.status(403).json({ error: 'You do not have access to this employee profile' });
  await deactivateEmployeeProfile({ id, db });
  return res.status(204).send();
};
