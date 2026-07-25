import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { LoginService } from './login.service';
import { ManagerService } from '../manager/manager.service';
import { ToastService } from '../toast/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  isLoading = false;
  serverError = '';

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.nonNullable.group({
    role: ['user'],
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  constructor(
    private readonly loginService: LoginService,
    private readonly managerService: ManagerService,
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly toast: ToastService,
  ) {}

  get emailCtrl() { return this.form.controls.email; }
  get passwordCtrl() { return this.form.controls.password; }

  submit(): void {
    this.serverError = '';
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { role, email, password } = this.form.getRawValue();
    this.isLoading = true;

    if (role === 'manager') {
      this.managerService.login({ email, password }).subscribe({
        next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/manager/dashboard'); },
        error: (err) => { this.isLoading = false; this.serverError = err.error?.error || 'Manager login failed. Please try again.'; },
      });
      return;
    }

    this.loginService.login({ email, password }).subscribe({
      next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/dashboard'); },
      error: (err) => { this.isLoading = false; this.serverError = err.error?.error || 'Login failed. Please try again.'; },
    });
  }
}
