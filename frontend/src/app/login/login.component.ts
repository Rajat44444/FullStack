import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { LoginService } from './login.service';
import { ManagerService } from '../manager/manager.service';

@Component({ selector: 'app-login', imports: [ReactiveFormsModule, RouterLink], templateUrl: './login.component.html', styleUrl: './login.component.css' })
export class LoginComponent {
  message = '';
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({ role: ['user'], email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  constructor(private readonly loginService: LoginService, private readonly managerService: ManagerService, private readonly auth: AuthService, private readonly router: Router) {}
  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const raw = this.form.getRawValue() as any;
    const role = raw.role || 'user';
    if (role === 'user') {
      this.loginService.login({ email: raw.email, password: raw.password }).subscribe({ next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/dashboard'); }, error: (error) => {
        const serverMsg = error.error?.error || '';
        if (error.status === 401 || /invalid/i.test(serverMsg)) {
          this.message = 'Invalid Credentials as User';
        } else {
          this.message = serverMsg || 'Login failed. Please try again.';
        }
      } });
      return;
    }
    if (role === 'manager') {
      this.managerService.login({ email: raw.email, password: raw.password }).subscribe({ next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/manager/dashboard'); }, error: (error) => {
        const serverMsg = error.error?.error || '';
        if (error.status === 401 || /invalid/i.test(serverMsg)) {
          this.message = 'Invalid Credentials as Manager';
        } else {
          this.message = serverMsg || 'Manager login failed. Please try again.';
        }
      } });
      return;
    }
    this.message = 'Unsupported role';
  }
}
