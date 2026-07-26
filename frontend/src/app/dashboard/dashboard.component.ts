import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AgGridAngular } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent, SortChangedEvent, CellClickedEvent } from 'ag-grid-community';
import { AuthService } from '../auth.service';
import { TasksService } from '../tasks/tasks.service';
import { ToastService } from '../toast/toast.service';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AgGridAngular],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  name = '';
  userId: number | null = null;
  tasks: any[] = [];
  isLoading = false;

  search = '';
  filterStatus = '';
  filterPriority = '';
  sortBy = 'createdAt';
  sortDir = 'DESC';

  page = 1;
  pageSize = 10;
  readonly pageSizeOptions = [10, 25, 50, 100];
  total = 0;

  gridApi: GridApi | null = null;

  readonly defaultColDef: ColDef = { resizable: true };

  readonly colDefs: ColDef[] = [
    { headerName: 'Task ID', field: 'id', width: 80, sortable: false, cellStyle: { borderRight: '1px solid #e2e8f0' } },
    {
      headerName: 'Title', field: 'title', width: 180, sortable: true,
      cellStyle: { borderRight: '1px solid #e2e8f0' },
      cellRenderer: (p: any) => {
        const title = (p.data?.title || '').replace(/</g, '&lt;');
        const display = title.length > 50 ? title.slice(0, 50) + '…' : title;
        const id = p.data?.id;
        return `<button class="ag-action" data-action="detail" data-id="${id}" title="${title}" style="background:none;border:none;padding:0;color:#1d4ed8;cursor:pointer;font-size:inherit;font-family:inherit;text-align:left;text-decoration:underline;text-decoration-style:dotted;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px;display:block">${display}</button>`;
      },
    },
    {
      headerName: 'Description', field: 'description', flex: 1, sortable: false,
      cellStyle: { color: '#64748b', fontSize: '0.855rem', borderRight: '1px solid #e2e8f0', wordBreak: 'break-word', whiteSpace: 'normal', lineHeight: '1.4' },
      cellRenderer: (p: any) => {
        const v = (p.value || '').replace(/</g, '&lt;');
        return v.length > 250 ? v.slice(0, 247) + '…' : (v || '—');
      },
    },
    {
      headerName: 'Priority', field: 'priority', width: 110, sortable: true,
      cellStyle: { borderRight: '1px solid #e2e8f0' },
      cellRenderer: (p: any) => {
        const v = p.value || '';
        const s: Record<string, string> = {
          high:   'background:#fee2e2;color:#991b1b',
          medium: 'background:#fef9c3;color:#854d0e',
          low:    'background:#f0fdf4;color:#166534',
        };
        return `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:0.78rem;font-weight:600;text-transform:capitalize;${s[v] || s['medium']}">${v}</span>`;
      },
    },
    {
      headerName: 'Due Date', field: 'dueDate', width: 120, sortable: true,
      valueFormatter: (p: any) => p.value || '—',
      cellStyle: { borderRight: '1px solid #e2e8f0' },
    },
    {
      headerName: 'Status', field: 'status', width: 140, sortable: true,
      cellStyle: { borderRight: '1px solid #e2e8f0' },
      cellRenderer: (p: any) => {
        const v = p.value || 'open';
        const map: Record<string, { s: string; label: string }> = {
          'open':        { s: 'background:#e0f2fe;color:#0369a1',  label: 'Open' },
          'in-progress': { s: 'background:#fef9c3;color:#92400e',  label: 'In Progress' },
          'completed':   { s: 'background:#dcfce7;color:#166534',  label: 'Completed' },
        };
        const { s, label } = map[v] ?? map['open'];
        return `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:0.78rem;font-weight:600;${s}">${label}</span>`;
      },
    },
    {
      headerName: 'Actions', sortable: false, width: 175, suppressSizeToFit: true,
      cellRenderer: (p: any) => {
        const id = p.data?.id;
        return `<div style="display:flex;gap:6px;align-items:center;height:100%">
          <button class="ag-action" data-action="update" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#f0fdf4;color:#15803d;font-family:inherit">Update</button>
          <button class="ag-action" data-action="comments" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#f1f5f9;color:#475569;font-family:inherit">Comments</button>
        </div>`;
      },
    },
  ];

  showEditModal = false;
  editTaskId: number | null = null;
  pendingStatus: string | null = null;
  pendingComment = '';
  showViewComments = false;
  myComments: Array<{ id: number; comment: string; createdAt?: string }> = [];
  showDetailModal = false;
  detailTask: any = null;

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly tasksService: TasksService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    if (!this.auth.token()) { void this.router.navigateByUrl('/login'); return; }
    this.auth.currentUser().subscribe({
      next: ({ user }) => { this.name = user.name; this.userId = user.id; this.loadTasks(); },
      error: () => { this.auth.logout(); void this.router.navigateByUrl('/login'); },
    });
  }

  logout(): void { this.auth.logout(); void this.router.navigateByUrl('/login'); }

  loadTasks(): void {
    this.isLoading = true;
    const params: any = {
      page: String(this.page),
      pageSize: String(this.pageSize),
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
    if (this.search) params['search'] = this.search;
    if (this.filterStatus) params['status'] = this.filterStatus;
    if (this.filterPriority) params['priority'] = this.filterPriority;
    this.tasksService.list(params).subscribe({
      next: (res: any) => {
        this.tasks = res.tasks || res || [];
        this.total = res.total || 0;
        this.isLoading = false;
      },
      error: () => { this.tasks = []; this.isLoading = false; },
    });
  }

  applyFilters(): void { this.page = 1; this.loadTasks(); }

  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; }

  onSortChanged(event: SortChangedEvent): void {
    const sorted = event.api.getColumnState().find(s => s.sort != null);
    if (sorted) {
      this.sortBy = sorted.colId;
      this.sortDir = sorted.sort === 'asc' ? 'ASC' : 'DESC';
    } else {
      this.sortBy = 'createdAt';
      this.sortDir = 'DESC';
    }
    this.page = 1;
    this.loadTasks();
  }

  onCellClicked(event: CellClickedEvent): void {
    const target = event.event?.target as HTMLElement;
    if (!target) return;
    const btn = target.closest('[data-action]') as HTMLElement;
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const task = event.data;
    if (action === 'detail') { this.detailTask = task; this.showDetailModal = true; }
    if (action === 'update') this.openEditModal(task);
    if (action === 'comments') this.viewComments(task);
  }

  prevPage(): void { if (this.page > 1) { this.page--; this.loadTasks(); } }
  nextPage(): void { if (this.page < this.totalPages) { this.page++; this.loadTasks(); } }
  get totalPages(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  changePageSize(size: number): void { this.pageSize = size; this.page = 1; this.loadTasks(); }

  openEditModal(task: any): void {
    this.editTaskId = task.id;
    this.pendingStatus = task.status || 'open';
    this.pendingComment = '';
    this.showEditModal = true;
  }

  async submitSave(): Promise<void> {
    if (!this.editTaskId) return;
    const task = this.tasks.find(t => t.id === this.editTaskId);
    if (!task) { this.toast.error('Task not found'); return; }

    const actions: Promise<any>[] = [];
    if (this.pendingStatus !== null && this.pendingStatus !== task.status) {
      actions.push(firstValueFrom(this.tasksService.updateStatus(task.id, this.pendingStatus)));
    }
    if (this.pendingComment?.trim().length) {
      actions.push(firstValueFrom(this.tasksService.addComment(task.id, this.pendingComment.trim())));
    }

    if (!actions.length) { this.showEditModal = false; return; }

    try {
      await Promise.all(actions);
      this.loadTasks();
      this.toast.success('Task updated successfully');
      this.showEditModal = false;
      this.editTaskId = null;
      this.pendingStatus = null;
      this.pendingComment = '';
    } catch (err: any) {
      this.toast.error(err?.error?.error || 'Unable to save changes');
    }
  }

  viewComments(task: any): void {
    if (!task?.id) return;
    this.tasksService.comments(task.id).subscribe({
      next: (res: any) => {
        const all = res.comments || [];
        this.myComments = all
          .filter((c: any) => Number(c.userId) === Number(this.userId))
          .map((c: any) => ({ id: c.id, comment: c.comment, createdAt: c.createdAt }));
        this.showViewComments = true;
      },
      error: () => { this.myComments = []; this.showViewComments = true; },
    });
  }

  statusOptionsForEdit(): string[] {
    const task = this.tasks.find(t => t.id === this.editTaskId);
    const current = task ? (task.status || 'open') : (this.pendingStatus || 'open');
    const transitions: Record<string, string[]> = {
      'open': ['in-progress', 'completed'],
      'in-progress': ['completed'],
      'completed': [],
    };
    return Array.from(new Set([current, ...(transitions[current] || [])]));
  }

  statusLabel(s: string): string {
    if (s === 'open') return 'Open';
    if (s === 'in-progress') return 'In Progress';
    return 'Completed';
  }
}
