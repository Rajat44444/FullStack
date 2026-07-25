import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { HttpClient } from '@angular/common/http';

@Component({ selector: 'app-admin-login', imports: [ReactiveFormsModule, RouterLink], templateUrl: './admin-login.component.html', styleUrl: './admin-login.component.css', standalone: true })
export class AdminLoginComponent {
  message = '';
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  constructor(private readonly http: HttpClient, private readonly auth: AuthService, private readonly router: Router) {}
  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.http.post('/api/admin/login', this.form.getRawValue()).subscribe({ next: (res: any) => { this.auth.saveToken(res.token); void this.router.navigateByUrl('/admin/users'); }, error: (err: any) => this.message = err.error?.error || 'Admin login failed' });
  }
}
