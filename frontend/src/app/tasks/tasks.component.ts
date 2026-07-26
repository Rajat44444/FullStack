import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TasksService } from './tasks.service';
import { ToastService } from '../toast/toast.service';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-tasks',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tasks.component.html',
  styleUrls: ['./tasks.component.css'],
})
export class TasksComponent implements OnInit {
  rowData: any[] = [];
  isLoading = false;

  // Task create/edit modal
  showForm = false;
  formMode: 'create' | 'edit' = 'create';
  formModel: any = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
  editingId: number | null = null;

  // Status change modal
  showStatusModal = false;
  statusModalTaskId: number | null = null;
  statusModalValue = 'open';

  // Comment modal
  showCommentModal = false;
  commentModalTaskId: number | null = null;
  commentText = '';

  // Audit modal
  showAuditModal = false;
  auditLogs: any[] = [];
  auditPage = 1;
  auditPageSize = 10;
  auditTotal = 0;
  auditTaskId: number | null = null;

  // Detail modal
  showDetailModal = false;
  detailRow: any = null;

  // Filters & pagination
  search = '';
  statusFilter = '';
  priorityFilter = '';
  page = 1;
  pageSize = 10;
  readonly pageSizeOptions = [10, 25, 50, 100];
  total = 0;

  constructor(
    private readonly tasks: TasksService,
    private readonly toast: ToastService,
    private readonly auth: AuthService,
  ) {}

  get isUser(): boolean { return this.auth.role() === 'user'; }
  get canManage(): boolean { return this.auth.role() === 'manager' || this.auth.role() === 'admin'; }
  get isAdmin(): boolean { return this.auth.role() === 'admin'; }

  ngOnInit(): void { this.load(); }

  todayString(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  load(): void {
    this.isLoading = true;
    const params: any = { page: this.page, pageSize: this.pageSize };
    if (this.search) params['search'] = this.search;
    if (this.statusFilter) params['status'] = this.statusFilter;
    if (this.priorityFilter) params['priority'] = this.priorityFilter;
    this.tasks.list(params).subscribe({
      next: (res) => { this.rowData = res.tasks || []; this.total = res.total || 0; this.isLoading = false; },
      error: () => { this.toast.error('Unable to load tasks'); this.isLoading = false; },
    });
  }

  // ── Create / Edit ──────────────────────────────────────────────────────────

  openCreate(): void {
    this.formMode = 'create';
    this.editingId = null;
    this.formModel = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
    this.showForm = true;
  }

  editTask(id: number): void {
    const found = this.rowData.find(r => r.id === id);
    if (!found) { this.toast.error('Task not found'); return; }
    this.formMode = 'edit';
    this.editingId = id;
    this.formModel = { title: found.title, description: found.description, priority: found.priority || 'medium', dueDate: found.dueDate || '', assignedTo: found.assignedTo };
    this.showForm = true;
  }

  submitForm(): void {
    if (!this.formModel.title || this.formModel.title.trim().length < 3) { this.toast.error('Title required (min 3 chars)'); return; }
    if (this.formMode === 'create') {
      if (!this.formModel.description || this.formModel.description.trim().length < 5) { this.toast.error('Description required (min 5 chars)'); return; }
      if (!this.formModel.dueDate) { this.toast.error('Due date is required'); return; }
      if (this.formModel.dueDate < this.todayString()) { this.toast.error('Due date cannot be in the past'); return; }
      if (!this.formModel.assignedTo) { this.toast.error('Please assign the task to a valid user ID'); return; }
      this.tasks.create(this.formModel).subscribe({
        next: () => { this.toast.success('Task created'); this.showForm = false; this.load(); },
        error: (err) => this.toast.error(err.error?.error || 'Unable to create task'),
      });
    } else if (this.formMode === 'edit' && this.editingId) {
      this.tasks.update(this.editingId, this.formModel).subscribe({
        next: () => { this.toast.success('Task updated'); this.showForm = false; this.load(); },
        error: (err) => this.toast.error(err.error?.error || 'Unable to update task'),
      });
    }
  }

  cancelForm(): void { this.showForm = false; }

  deleteTask(id: number): void {
    if (!confirm('Delete this task? This cannot be undone.')) return;
    this.tasks.delete(id).subscribe({
      next: () => { this.toast.success('Task deleted'); this.load(); },
      error: (err) => this.toast.error(err.error?.error || 'Unable to delete task'),
    });
  }

  // ── Status change modal ────────────────────────────────────────────────────

  openStatusModal(id: number): void {
    const task = this.rowData.find(r => r.id === id);
    this.statusModalTaskId = id;
    this.statusModalValue = task?.status || 'new';
    this.showStatusModal = true;
  }

  confirmStatusChange(): void {
    if (!this.statusModalTaskId) return;
    this.tasks.updateStatus(this.statusModalTaskId, this.statusModalValue).subscribe({
      next: () => { this.toast.success('Status updated'); this.showStatusModal = false; this.load(); },
      error: (err) => this.toast.error(err.error?.error || 'Unable to update status'),
    });
  }

  // ── Comment modal ──────────────────────────────────────────────────────────

  openCommentModal(id: number): void {
    this.commentModalTaskId = id;
    this.commentText = '';
    this.showCommentModal = true;
  }

  confirmComment(): void {
    if (!this.commentModalTaskId || !this.commentText.trim()) { this.toast.error('Comment cannot be empty'); return; }
    this.tasks.addComment(this.commentModalTaskId, this.commentText.trim()).subscribe({
      next: () => { this.toast.success('Comment added'); this.showCommentModal = false; },
      error: (err) => this.toast.error(err.error?.error || 'Unable to add comment'),
    });
  }

  // ── Detail modal ────────────────────────────────────────────────────────────

  openDetail(row: any): void { this.detailRow = row; this.showDetailModal = true; }

  // ── Audit modal ────────────────────────────────────────────────────────────

  showAudit(id: number): void {
    this.auditTaskId = id;
    this.auditPage = 1;
    this.loadAuditPage();
  }

  loadAuditPage(): void {
    if (!this.auditTaskId) return;
    this.tasks.audit(this.auditTaskId).subscribe({
      next: ({ audit }) => {
        this.auditLogs = audit || [];
        this.auditTotal = this.auditLogs.length;
        this.showAuditModal = true;
      },
      error: () => this.toast.error('Unable to fetch audit log'),
    });
  }

  auditPrevPage(): void { if (this.auditPage > 1) { this.auditPage--; this.loadAuditPage(); } }
  auditNextPage(): void { if (this.auditPage * this.auditPageSize < this.auditTotal) { this.auditPage++; this.loadAuditPage(); } }
  get auditTotalPages(): number { return Math.max(1, Math.ceil(this.auditTotal / this.auditPageSize)); }
  get pagedAuditLogs(): any[] {
    const start = (this.auditPage - 1) * this.auditPageSize;
    return this.auditLogs.slice(start, start + this.auditPageSize);
  }

  formatAuditValue(val: string | null | undefined): string {
    if (!val) return '—';
    try {
      const obj = JSON.parse(val);
      if (typeof obj === 'object' && obj !== null) {
        return Object.entries(obj)
          .filter(([, v]) => v !== null && v !== undefined && v !== '')
          .map(([k, v]) => `${k}: ${v}`)
          .join(' | ');
      }
    } catch (_) {}
    return val.length > 250 ? val.slice(0, 247) + '…' : val;
  }

  // ── Pagination ─────────────────────────────────────────────────────────────

  prevPage(): void { if (this.page > 1) { this.page--; this.load(); } }
  nextPage(): void { if (this.page < this.totalPages) { this.page++; this.load(); } }
  changePageSize(size: number): void { this.pageSize = size; this.page = 1; this.load(); }
  get totalPages(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
}
