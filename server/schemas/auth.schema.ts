import { z } from 'zod';

export const registrationSchema = z.object({
  name: z.string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be between 2 and 50 characters')
    .max(50, 'Name must be between 2 and 50 characters')
    .regex(/^[A-Za-z ]+$/, 'Name can contain only alphabets and spaces'),
  email: z.string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Enter a valid email address'),
  password: z.string({ error: 'Password is required' })
    .min(8, 'Password must be between 8 and 64 characters')
    .max(64, 'Password must be between 8 and 64 characters')
    .regex(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/, 'Password must include uppercase, lowercase, number, and special character'),
});

// allow optional role from client (will be validated/normalized server-side)
export const registrationWithRoleSchema = registrationSchema.extend({
  role: z.enum(['user', 'manager', 'admin']).optional(),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
