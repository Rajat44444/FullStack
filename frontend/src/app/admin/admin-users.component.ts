import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ToastService } from '../toast/toast.service';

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

  constructor(private readonly http: HttpClient, private readonly toast: ToastService) {}

  ngOnInit(): void { this.load(); }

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
}
