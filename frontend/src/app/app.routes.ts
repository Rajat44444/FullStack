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
import { AdminShellComponent } from './admin/admin-shell.component';
import { AdminTasksComponent } from './admin/admin-tasks.component';
import { authGuard, managerGuard, adminGuard } from './auth.guard';

export const routes: Routes = [
  { path: '', component: RegistrationComponent },
  { path: 'login', component: LoginComponent },
  { path: 'manager/login', component: ManagerLoginComponent },
  { path: 'admin/login', component: AdminLoginComponent },
  { path: 'manager/dashboard', component: ManagerDashboardComponent, canActivate: [managerGuard] },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'employees', component: EmployeeComponent, canActivate: [authGuard] },
  { path: 'tasks', component: TasksComponent, canActivate: [authGuard] },
  {
    path: 'admin',
    component: AdminShellComponent,
    canActivate: [adminGuard],
    children: [
      { path: 'users', component: AdminUsersComponent },
      { path: 'tasks', component: AdminTasksComponent },
      { path: 'audit', component: AdminAuditComponent },
      { path: '', redirectTo: 'users', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: '' },
];
