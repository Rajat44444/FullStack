import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard/dashboard.component';
import { EmployeeComponent } from './employee/employee.component';
import { LoginComponent } from './login/login.component';
import { ManagerDashboardComponent } from './manager/manager-dashboard.component';
import { ManagerLoginComponent } from './manager/manager-login.component';
import { RegistrationComponent } from './registration/registration.component';
import { TasksComponent } from './tasks/tasks.component';
import { AdminUsersComponent } from './admin/admin-users.component';
import { AdminAuditComponent } from './admin/admin-audit.component';
import { AdminLoginComponent } from './admin/admin-login.component';

export const routes: Routes = [
  { path: '', component: RegistrationComponent },
  { path: 'login', component: LoginComponent },
  { path: 'manager/login', component: ManagerLoginComponent },
  { path: 'admin/login', component: AdminLoginComponent },
  { path: 'manager/dashboard', component: ManagerDashboardComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'employees', component: EmployeeComponent },
  { path: 'tasks', component: TasksComponent },
  { path: 'admin/users', component: AdminUsersComponent },
  { path: 'admin/audit', component: AdminAuditComponent },
  { path: '**', redirectTo: '' },
];
