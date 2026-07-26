import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ToastService } from '../toast/toast.service';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.css',
})
export class AdminUsersComponent implements OnInit {
  users: any[] = [];
  isLoading = false;
  currentUserId: number | null = null;

  showCreateModal = false;
  isSaving = false;
  createModel = { name: '', email: '', password: '', role: 'user' };
  createError = '';

  constructor(private readonly http: HttpClient, private readonly toast: ToastService, private readonly auth: AuthService) {}

  ngOnInit(): void { this.currentUserId = this.auth.id(); this.load(); }

  load(): void {
    this.isLoading = true;
    this.http.get<{ users: any[] }>('/api/admin/users').subscribe({
      next: (res) => { this.users = res.users || []; this.isLoading = false; },
      error: () => { this.users = []; this.isLoading = false; },
    });
  }

  update(u: any): void {
    this.http.put(`/api/admin/users/${u.id}`, { status: u.status, role: u.role }).subscribe({
      next: () => { this.toast.success('User updated'); this.load(); },
      error: (err) => this.toast.error(err.error?.error || 'Unable to update user'),
    });
  }

  deleteUser(u: any): void {
    if (!confirm(`Delete user "${u.name}" (${u.email})? This cannot be undone.`)) return;
    this.http.delete(`/api/admin/users/${u.id}`).subscribe({
      next: () => { this.toast.success(`User "${u.name}" deleted`); this.load(); },
      error: (err) => this.toast.error(err.error?.error || 'Unable to delete user'),
    });
  }

  openCreate(): void {
    this.createModel = { name: '', email: '', password: '', role: 'user' };
    this.createError = '';
    this.showCreateModal = true;
  }

  cancelCreate(): void { this.showCreateModal = false; }

  submitCreate(): void {
    this.createError = '';
    const { name, email, password, role } = this.createModel;
    if (!name.trim()) { this.createError = 'Full name is required'; return; }
    if (!email.trim()) { this.createError = 'Email is required'; return; }
    if (!password || password.length < 8) { this.createError = 'Password must be at least 8 characters'; return; }
    this.isSaving = true;
    this.http.post<{ user: any }>('/api/admin/users', { name: name.trim(), email: email.trim(), password, role }).subscribe({
      next: () => {
        this.isSaving = false;
        this.showCreateModal = false;
        this.toast.success(`${role.charAt(0).toUpperCase() + role.slice(1)} account created`);
        this.load();
      },
      error: (err) => {
        this.isSaving = false;
        this.createError = err.error?.error || 'Unable to create user';
      },
    });
  }
}
