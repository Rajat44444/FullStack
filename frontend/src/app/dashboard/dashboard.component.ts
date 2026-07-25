import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../auth.service';
import { TasksService } from '../tasks/tasks.service';
import { firstValueFrom } from 'rxjs';

@Component({ selector: 'app-dashboard', imports: [RouterLink, CommonModule, FormsModule], templateUrl: './dashboard.component.html', styleUrl: './dashboard.component.css' })
export class DashboardComponent implements OnInit {
  name = '';
  userId: number | null = null;
  tasks: any[] = [];
  // pagination
  page = 1;
  pageSize = 10;
  total = 0;
  showEditModal = false;
  // pending edit state
  editTaskId: number | null = null;
  pendingStatus: string | null = null;
  pendingComment = '';
  // which field to focus when opening modal: 'status' | 'comment' | null
  editFocus: 'status' | 'comment' | null = null;
  // view comments modal
  showViewComments = false;
  myComments: Array<{ id: number; comment: string; createdAt?: string }> = [];

  constructor(private readonly auth: AuthService, private readonly router: Router, private readonly tasksService: TasksService) {}

  ngOnInit(): void {
    if (!this.auth.token()) { void this.router.navigateByUrl('/login'); return; }
    this.auth.currentUser().subscribe({
      next: ({ user }) => {
        this.name = user.name;
        this.userId = user.id;
        this.loadTasks();
      },
      error: () => { this.auth.logout(); void this.router.navigateByUrl('/login'); },
    });
  }

  logout(): void { this.auth.logout(); void this.router.navigateByUrl('/login'); }

  loadTasks(): void {
    const params: any = { page: String(this.page), pageSize: String(this.pageSize) };
    this.tasksService.list(params).subscribe({ next: (res: any) => {
      const all = res.tasks || res || [];
      this.total = res.total || 0;
      if (this.userId) this.tasks = all; else this.tasks = all;
    }, error: () => { this.tasks = []; } });
  }

  openEditModal(task: any, focus: 'status' | 'comment' = 'status'): void {
    this.editTaskId = task.id;
    this.pendingStatus = task.status || 'new';
    this.pendingComment = '';
    this.editFocus = focus;
    this.showEditModal = true;
  }

  async submitSave(): Promise<void> {
    if (!this.editTaskId) return;
    const task = this.tasks.find((t) => t.id === this.editTaskId);
    if (!task) return alert('Task not found');

    const actions: Promise<any>[] = [];
    // if status changed, call updateStatus
    if (this.pendingStatus !== null && this.pendingStatus !== task.status) {
      actions.push(firstValueFrom(this.tasksService.updateStatus(task.id, this.pendingStatus)));
    }
    // if comment provided, call addComment
    if (this.pendingComment && this.pendingComment.trim().length) {
      actions.push(firstValueFrom(this.tasksService.addComment(task.id, this.pendingComment.trim())));
    }

    try {
      await Promise.all(actions);
      // refresh local task list so UI matches server
      this.loadTasks();
      alert('Details saved successfully');
      this.showEditModal = false;
      this.editTaskId = null;
      this.pendingStatus = null;
      this.pendingComment = '';
      this.editFocus = null;
    } catch (err: any) {
      alert(err?.error?.error || 'Unable to save changes');
    }
  }

  viewComments(task: any): void {
    if (!task || !task.id) return;
    this.tasksService.comments(task.id).subscribe({ next: (res: any) => {
      const all = res.comments || [];
      // show only comments by this user
      this.myComments = (all || []).filter((c: any) => Number(c.userId) === Number(this.userId)).map((c: any) => ({ id: c.id, comment: c.comment, createdAt: c.createdAt || c.createdAt }));
      this.showViewComments = true;
    }, error: () => { this.myComments = []; this.showViewComments = true; } });
  }

  statusOptionsForEdit(): string[] {
    const task = this.tasks.find((t) => t.id === this.editTaskId);
    const current = task ? (task.status || 'new') : (this.pendingStatus || 'new');
    const transitions: Record<string, string[]> = {
      'new': ['in-progress', 'completed'],
      'in-progress': ['completed'],
      'completed': [],
    };
    const options = [current, ...(transitions[current] || [])];
    // ensure uniqueness and keep order
    return Array.from(new Set(options));
  }
}
