import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { ManagerService } from './manager.service';

@Component({
  selector: 'app-manager-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './manager-login.component.html',
  styleUrl: './manager-login.component.css',
})
export class ManagerLoginComponent {
  isLoading = false;
  serverError = '';

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  constructor(
    private readonly managerService: ManagerService,
    private readonly auth: AuthService,
    private readonly router: Router,
  ) {}

  get emailCtrl() { return this.form.controls.email; }
  get passwordCtrl() { return this.form.controls.password; }

  submit(): void {
    this.serverError = '';
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.isLoading = true;
    this.managerService.login(this.form.getRawValue()).subscribe({
      next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/manager/dashboard'); },
      error: (err) => { this.isLoading = false; this.serverError = err.error?.error || 'Manager login failed. Please try again.'; },
    });
  }
}
