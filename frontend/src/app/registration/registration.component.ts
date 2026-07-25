import { Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { RegistrationService } from './registration.service';
import { AuthService } from '../auth.service';
import { Router } from '@angular/router';

@Component({ selector: 'app-registration', imports: [ReactiveFormsModule, RouterLink], templateUrl: './registration.component.html', styleUrl: './registration.component.css' })
export class RegistrationComponent {
  message = '';
  isError = false;
  isLoading = false;
  serverField = '';
  serverFieldMessage = '';
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(/^[A-Za-z ]+$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(64), Validators.pattern(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9])/)]],
    confirmPassword: ['', Validators.required],
    role: ['user'],
  }, { validators: passwordsMatch });

  constructor(private readonly registrationService: RegistrationService, private readonly auth: AuthService, private readonly router: Router) {}

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { confirmPassword: _confirmPassword, ...payload } = this.form.getRawValue();
    this.serverField = '';
    this.serverFieldMessage = '';
    this.isLoading = true;
    this.registrationService.register(payload).pipe(timeout(3000)).subscribe({
      next: (res) => {
        this.isLoading = false;
        this.isError = false;
        // if token provided, save and navigate directly
        if (res?.token) {
          this.auth.saveToken(res.token);
          const target = (res.user?.role === 'manager') ? '/manager/dashboard' : '/dashboard';
          void this.router.navigateByUrl(target);
          return;
        }
        this.message = 'Registration successful. Please log in.';
        this.form.reset();
      },
      error: (error) => {
        this.isLoading = false;
        this.isError = true;
        this.serverField = error.error?.field || '';
        this.serverFieldMessage = error.error?.error || '';
        this.message = this.serverField ? '' : (this.serverFieldMessage || 'Registration failed. Please try again.');
      },
    });
  }

  errorFor(field: 'name' | 'email' | 'password' | 'confirmPassword'): string {
    const control = this.form.controls[field];
    if (!control.touched) return '';
    if (control.hasError('required')) return `${field === 'confirmPassword' ? 'Confirm password' : field[0].toUpperCase() + field.slice(1)} is required`;
    if (control.hasError('minlength')) return field === 'name' ? 'Name must have at least 2 characters' : 'Password must have at least 8 characters';
    if (control.hasError('maxlength')) return field === 'name' ? 'Name cannot exceed 50 characters' : 'Password cannot exceed 64 characters';
    if (control.hasError('pattern')) return field === 'name' ? 'Use alphabets and spaces only' : 'Use uppercase, lowercase, number, and special character';
    if (control.hasError('email')) return 'Enter a valid email address';
    if (field === 'confirmPassword' && this.form.hasError('passwordMismatch')) return 'Passwords do not match';
    return '';
  }

  messageFor(field: 'name' | 'email' | 'password' | 'confirmPassword'): string {
    return this.errorFor(field) || (this.serverField === field ? this.serverFieldMessage : '');
  }
}

const passwordsMatch: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  control.get('password')?.value === control.get('confirmPassword')?.value ? null : { passwordMismatch: true };
