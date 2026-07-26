import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AgGridAngular } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent, SortChangedEvent, CellClickedEvent } from 'ag-grid-community';
import { AuthService } from '../auth.service';
import { ManagerService } from './manager.service';
import { TasksService } from '../tasks/tasks.service';
import { ToastService } from '../toast/toast.service';

@Component({
  selector: 'app-manager-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AgGridAngular],
  templateUrl: './manager-dashboard.component.html',
  styleUrl: './manager-dashboard.component.css',
})
export class ManagerDashboardComponent implements OnInit {
  name = '';
  tasks: any[] = [];

  searchTerm = '';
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
    { headerName: '#', field: 'id', width: 60, sortable: false, cellStyle: { borderRight: '1px solid #e2e8f0' } },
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
      cellStyle: { color: '#64748b', fontSize: '0.875rem', borderRight: '1px solid #e2e8f0', wordBreak: 'break-word', whiteSpace: 'normal', lineHeight: '1.4' },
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
      headerName: 'Due Date', field: 'dueDate', width: 120, sortable: true,
      valueFormatter: (p: any) => p.value || '—',
      cellStyle: { color: '#64748b', fontSize: '0.875rem', borderRight: '1px solid #e2e8f0' },
    },
    {
      headerName: 'Assigned To', field: 'assignedToName', width: 150, sortable: false,
      valueFormatter: (p: any) => p.value || '—',
      cellStyle: { borderRight: '1px solid #e2e8f0' },
    },
    {
      headerName: 'Manager', field: 'managerName', width: 150, sortable: false,
      valueFormatter: (p: any) => p.value || '—',
      cellStyle: { color: '#64748b', fontSize: '0.875rem', borderRight: '1px solid #e2e8f0' },
    },
    {
      headerName: 'Actions', sortable: false, width: 175, suppressSizeToFit: true,
      cellRenderer: (p: any) => {
        const id = p.data?.id;
        return `<div style="display:flex;gap:6px;align-items:center;height:100%">
          <button class="ag-action" data-action="edit" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#eff6ff;color:#1d4ed8;font-family:inherit">Edit</button>
          <button class="ag-action" data-action="comments" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#f1f5f9;color:#475569;font-family:inherit">Comments</button>
        </div>`;
      },
    },
  ];

  showForm = false;
  formMode: 'create' | 'edit' = 'create';
  editTaskId: number | null = null;
  formModel: any = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
  showComments = false;
  comments: any[] = [];
  showDetailModal = false;
  detailTask: any = null;
  teamMembers: Array<{ id: number; name: string; email: string }> = [];
  assigneeText = '';
  assigneeId: number | null = null;
  private assigneeDebounce: any = null;

  constructor(
    private readonly managerService: ManagerService,
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly tasksService: TasksService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    this.managerService.dashboard().subscribe({
      next: ({ user }) => { this.name = user.name; this.loadTasks(); },
      error: () => { this.auth.logout(); void this.router.navigateByUrl('/manager/login'); },
    });
  }

  todayString(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  logout(): void { this.auth.logout(); void this.router.navigateByUrl('/manager/login'); }

  loadTasks(): void {
    const params: any = {
      page: String(this.page),
      pageSize: String(this.pageSize),
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
    if (this.searchTerm) params.search = this.searchTerm;
    if (this.filterStatus) params.status = this.filterStatus;
    if (this.filterPriority) params.priority = this.filterPriority;
    this.tasksService.list(params).subscribe({
      next: (res) => { this.tasks = res.tasks || []; this.total = res.total || 0; },
      error: () => this.toast.error('Unable to load tasks'),
    });
  }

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
    if (action === 'detail' && event.data) { this.detailTask = event.data; this.showDetailModal = true; }
    if (action === 'edit' && event.data) this.openEdit(event.data);
    if (action === 'comments' && event.data) this.viewComments(event.data);
  }

  openCreate(): void {
    this.formMode = 'create';
    this.editTaskId = null;
    this.assigneeText = '';
    this.assigneeId = null;
    this.formModel = { title: '', description: '', priority: 'medium', dueDate: '' };
    this.showForm = true;
  }

  openEdit(task: any): void {
    this.formMode = 'edit';
    this.editTaskId = task.id;
    this.formModel = { title: task.title, description: task.description, priority: task.priority, dueDate: task.dueDate || '' };
    this.assigneeText = task.assignedToName || (task.assignedTo ? String(task.assignedTo) : '');
    this.assigneeId = task.assignedTo || null;
    this.showForm = true;
  }

  cancelForm(): void {
    this.showForm = false;
    this.formMode = 'create';
    this.editTaskId = null;
    this.assigneeText = '';
    this.assigneeId = null;
  }

  submitForm(): void {
    if (!this.formModel.title || this.formModel.title.trim().length < 3) { this.toast.error('Title required (min 3 chars)'); return; }
    if (!this.formModel.description || this.formModel.description.trim().length < 5) { this.toast.error('Description required (min 5 chars)'); return; }
    if (!this.formModel.priority) { this.toast.error('Priority is required'); return; }
    if (!this.formModel.dueDate) { this.toast.error('Due date is required'); return; }
    if (this.formModel.dueDate < this.todayString()) { this.toast.error('Due date cannot be in the past'); return; }

    const proceed = (assignedId: number | null) => {
      const payload = { ...this.formModel, assignedTo: assignedId ?? this.formModel.assignedTo };
      if (this.formMode === 'edit' && this.editTaskId) {
        this.tasksService.update(this.editTaskId, payload).subscribe({
          next: () => { this.toast.success('Task updated'); this.cancelForm(); this.loadTasks(); },
          error: (err) => this.toast.error(err.error?.error || 'Unable to update task'),
        });
      } else {
        this.tasksService.create(payload).subscribe({
          next: () => { this.toast.success('Task created'); this.cancelForm(); this.loadTasks(); },
          error: (err) => this.toast.error(err.error?.error || 'Unable to create task'),
        });
      }
    };

    if (this.formMode === 'create') {
      if (this.assigneeId) { proceed(this.assigneeId); return; }
      if (!(this.assigneeText || '').trim().length) { alert('Please assign the task to a valid user'); return; }
      this.managerService.searchUsers(this.assigneeText).subscribe({
        next: (res: any) => {
          const users = res.users || res || [];
          if (users.length === 1) proceed(users[0].id);
          else if (!users.length) this.toast.error('No users found; pick an email from suggestions.');
          else this.toast.error('Multiple matches; pick an exact email from suggestions.');
        },
        error: () => this.toast.error('Unable to resolve assignee'),
      });
      return;
    }

    if (!this.assigneeId && (this.assigneeText || '').trim().length >= 2) {
      this.managerService.searchUsers(this.assigneeText).subscribe({
        next: (res: any) => {
          const users = res.users || res || [];
          proceed(users.length === 1 ? users[0].id : (this.assigneeId ?? null));
        },
        error: () => proceed(this.assigneeId ?? null),
      });
      return;
    }

    proceed(this.assigneeId ?? null);
  }

  viewComments(task: any): void {
    this.tasksService.comments(task.id).subscribe({
      next: (res: any) => { this.comments = res.comments || []; this.showComments = true; },
      error: () => { this.comments = []; this.showComments = true; },
    });
  }

  onAssigneeInput(val: string): void {
    this.assigneeText = val || '';
    this.assigneeId = null;
    if (this.assigneeDebounce) clearTimeout(this.assigneeDebounce);
    if (this.assigneeText.trim().length < 2) { this.teamMembers = []; return; }
    this.assigneeDebounce = setTimeout(() => {
      this.managerService.searchUsers(this.assigneeText).subscribe({
        next: (res: any) => { this.teamMembers = res.users || res || []; },
        error: () => { this.teamMembers = []; },
      });
    }, 250);
  }

  onAssigneeChange(val: string): void {
    const found = this.teamMembers.find(m =>
      String(m.email).toLowerCase() === String(val).toLowerCase() || String(m.id) === String(val)
    );
    this.assigneeId = found ? found.id : null;
  }

  totalPages(): number { return Math.max(1, Math.ceil((this.total || 0) / this.pageSize)); }
  nextPage(): void { if (this.page < this.totalPages()) { this.page++; this.loadTasks(); } }
  prevPage(): void { if (this.page > 1) { this.page--; this.loadTasks(); } }
  changePageSize(s: number): void { this.pageSize = s; this.page = 1; this.loadTasks(); }
}
