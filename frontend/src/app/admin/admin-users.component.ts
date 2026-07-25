import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="admin-wrap card">
    <div class="admin-header"><h2>Users</h2><p class="muted">Manage user roles and statuses</p></div>
    <div *ngIf="users.length===0" class="empty">No users</div>
    <table *ngIf="users.length>0" class="admin-table">
      <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>
      <tr *ngFor="let u of users">
        <td>{{u.id}}</td>
        <td>{{u.name}}</td>
        <td>{{u.email}}</td>
        <td>
          <select [(ngModel)]="u.role">
            <option value="user">User</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </select>
        </td>
        <td>
          <select [(ngModel)]="u.status">
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="rejected">Rejected</option>
          </select>
        </td>
        <td><button class="small" (click)="update(u)">Update</button></td>
      </tr>
      </tbody>
    </table>
  </div>
  `,
  styles: [
    `.admin-wrap { padding:16px; max-width:1100px; margin:20px auto; }
     .admin-header h2 { margin:0; }
     .muted { color:#64748b; }
     .admin-table { width:100%; border-collapse:collapse; margin-top:12px; }
     .admin-table th, .admin-table td { border:1px solid #e6eef8; padding:8px; text-align:left; }
     .card { background:#fff; border-radius:12px; box-shadow:0 8px 24px rgba(15,23,42,.06); }
     .empty { padding:12px; color:#94a3b8; }
     .small { padding:6px 8px; border-radius:6px; }`,
  ],
})
export class AdminUsersComponent {
  users: any[] = [];
  token = '';
  constructor(private http: HttpClient) {
    // token should be provided via app-wide auth in real app
    this.load();
  }
  headers() {
    return this.token ? new HttpHeaders({ Authorization: `Bearer ${this.token}` }) : undefined;
  }
  load() {
    this.http.get('/api/admin/users', { headers: this.headers() as any }).subscribe({ next: (res: any) => { this.users = res.users || []; }, error: () => { this.users = []; } });
  }
  update(u: any) {
    this.http.put(`/api/admin/users/${u.id}`, { status: u.status, role: u.role }, { headers: this.headers() as any }).subscribe({ next: () => this.load(), error: (err) => alert(err.error?.error || 'Unable to update') });
  }
}
