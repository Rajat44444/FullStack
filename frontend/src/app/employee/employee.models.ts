export interface EmployeeProfile {
  id: number;
  userId: number;
  name: string;
  email: string;
  role: 'user' | 'manager' | 'admin';
  employeeCode: string;
  department: string;
  designation: string;
  phone?: string | null;
  managerId?: number | null;
  managerName?: string | null;
  employmentStatus: 'active' | 'inactive';
}

export interface EmployeeProfilePayload {
  userId?: string | number;
  employeeCode: string;
  department: string;
  designation: string;
  phone?: string;
  managerId?: string | number | null;
  employmentStatus?: 'active' | 'inactive';
}
