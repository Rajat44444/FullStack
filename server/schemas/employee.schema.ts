import { z } from 'zod';

const employeeCode = z.string().trim().toUpperCase().min(3, 'Employee code must be at least 3 characters').max(20, 'Employee code cannot exceed 20 characters').regex(/^[A-Z0-9-]+$/, 'Employee code can contain uppercase letters, numbers, and hyphens only');
const requiredText = (field: string) => z.string().trim().min(2, `${field} must be at least 2 characters`).max(100, `${field} cannot exceed 100 characters`);

export const createEmployeeSchema = z.object({
  userId: z.coerce.number().int().positive().optional(),
  employeeCode,
  department: requiredText('Department'),
  designation: requiredText('Designation'),
  phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, 'Enter a valid phone number').optional().or(z.literal('')),
  managerId: z.preprocess((value) => value === '' || value === undefined || value === null ? null : value, z.union([z.coerce.number({ error: 'Manager user ID must be a number' }).int().positive('Manager user ID must be positive'), z.null()])),
});

export const updateEmployeeSchema = z.object({
  employeeCode,
  department: requiredText('Department'),
  designation: requiredText('Designation'),
  phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, 'Enter a valid phone number').optional().or(z.literal('')),
  managerId: z.preprocess((value) => value === '' || value === undefined || value === null ? null : value, z.union([z.coerce.number({ error: 'Manager user ID must be a number' }).int().positive('Manager user ID must be positive'), z.null()])),
  employmentStatus: z.enum(['active', 'inactive']).default('active'),
});
