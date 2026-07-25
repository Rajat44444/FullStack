import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { ManagerService } from './manager.service';

@Component({ selector: 'app-manager-login', imports: [ReactiveFormsModule, RouterLink], templateUrl: './manager-login.component.html', styleUrl: './manager-login.component.css' })
export class ManagerLoginComponent {
  message = '';
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  constructor(private readonly managerService: ManagerService, private readonly auth: AuthService, private readonly router: Router) {}
  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.managerService.login(this.form.getRawValue()).subscribe({
      next: ({ token }) => { this.auth.saveToken(token); void this.router.navigateByUrl('/manager/dashboard'); },
      error: (error) => this.message = error.error?.error || 'Manager login failed. Please try again.',
    });
  }
}
