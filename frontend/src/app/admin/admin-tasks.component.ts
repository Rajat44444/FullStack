import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AgGridAngular } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent, SortChangedEvent, CellClickedEvent } from 'ag-grid-community';
import { ToastService } from '../toast/toast.service';

@Component({
  selector: 'app-admin-tasks',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, AgGridAngular],
  templateUrl: './admin-tasks.component.html',
  styleUrl: './admin-tasks.component.css',
})
export class AdminTasksComponent implements OnInit {
  tasks: any[] = [];
  users: any[] = [];
  total = 0;
  page = 1;
  readonly pageSize = 10;
  search = '';
  filterStatus = '';
  filterPriority = '';
  sortBy = 'createdAt';
  sortDir = 'DESC';
  isLoading = false;

  gridApi: GridApi | null = null;

  readonly defaultColDef: ColDef = { resizable: true };

  readonly colDefs: ColDef[] = [
    { headerName: '#', field: 'id', width: 60, sortable: false },
    {
      headerName: 'Title', field: 'title', flex: 2, sortable: true,
      cellRenderer: (p: any) => {
        const title = (p.data?.title || '').replace(/</g, '&lt;');
        const desc = (p.data?.description || '').replace(/</g, '&lt;');
        return `<div style="line-height:1.4;padding:6px 0">
          <div style="font-weight:500;color:#0f172a">${title}</div>
          ${desc ? `<div style="font-size:0.78rem;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px">${desc}</div>` : ''}
        </div>`;
      },
    },
    {
      headerName: 'Status', field: 'status', width: 140, sortable: true,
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
      headerName: 'Priority', field: 'priority', width: 110, sortable: true,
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
      headerName: 'Assigned To', field: 'assignedToName', width: 150, sortable: false,
      valueFormatter: (p: any) => p.value || '—',
    },
    {
      headerName: 'Due Date', field: 'dueDate', width: 120, sortable: true,
      valueFormatter: (p: any) => p.value || '—',
      cellStyle: { color: '#64748b', fontSize: '0.875rem' },
    },
    {
      headerName: 'Actions', sortable: false, width: 165, suppressSizeToFit: true,
      cellRenderer: (p: any) => {
        const id = p.data?.id;
        return `<div style="display:flex;gap:6px;align-items:center;height:100%">
          <button class="ag-action" data-action="edit" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#eff6ff;color:#1d4ed8;font-family:inherit">Edit</button>
          <button class="ag-action" data-action="delete" data-id="${id}"
            style="padding:4px 10px;border-radius:6px;font-size:0.8rem;font-weight:600;cursor:pointer;border:none;background:#fef2f2;color:#dc2626;font-family:inherit">Delete</button>
        </div>`;
      },
    },
  ];

  editTask: any = null;
  deleteTaskId: number | null = null;
  isSaving = false;

  private readonly fb = inject(FormBuilder);
  readonly editForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
    priority: ['medium'],
    dueDate: [''],
    assignedTo: [''],
    status: ['open'],
  });

  constructor(private readonly http: HttpClient, private readonly toast: ToastService) {}

  ngOnInit(): void { this.loadTasks(); this.loadUsers(); }

  get totalPages(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }

  loadTasks(): void {
    this.isLoading = true;
    const params: any = {
      page: this.page,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
    if (this.search) params['search'] = this.search;
    if (this.filterStatus) params['status'] = this.filterStatus;
    if (this.filterPriority) params['priority'] = this.filterPriority;
    this.http.get<{ tasks: any[]; total: number }>('/api/tasks', { params }).subscribe({
      next: (res) => { this.tasks = res.tasks || []; this.total = res.total || 0; this.isLoading = false; },
      error: () => { this.isLoading = false; },
    });
  }

  loadUsers(): void {
    this.http.get<{ users: any[] }>('/api/admin/users').subscribe({
      next: (res) => { this.users = (res.users || []).filter((u: any) => u.role !== 'admin'); },
    });
  }

  applyFilters(): void { this.page = 1; this.loadTasks(); }
  prevPage(): void { if (this.page > 1) { this.page--; this.loadTasks(); } }
  nextPage(): void { if (this.page < this.totalPages) { this.page++; this.loadTasks(); } }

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
    if (action === 'edit' && event.data) this.openEdit(event.data);
    if (action === 'delete' && event.data) this.confirmDelete(event.data.id);
  }

  openEdit(task: any): void {
    this.editTask = { ...task };
    this.editForm.patchValue({
      title: task.title || '',
      description: task.description || '',
      priority: task.priority || 'medium',
      dueDate: task.dueDate ? String(task.dueDate).substring(0, 10) : '',
      assignedTo: task.assignedTo ? String(task.assignedTo) : '',
      status: task.status || 'open',
    });
  }

  closeEdit(): void { this.editTask = null; }

  saveEdit(): void {
    if (this.editForm.invalid) { this.editForm.markAllAsTouched(); return; }
    this.isSaving = true;
    const val = this.editForm.getRawValue();
    const payload: any = {
      title: val.title,
      description: val.description,
      priority: val.priority,
      dueDate: val.dueDate || '',
      assignedTo: val.assignedTo ? Number(val.assignedTo) : null,
    };
    this.http.put<{ task: any }>(`/api/tasks/${this.editTask.id}`, payload).subscribe({
      next: () => {
        const statusChanged = val.status !== (this.editTask.status || 'open');
        if (statusChanged) {
          this.http.patch(`/api/tasks/${this.editTask.id}/status`, { status: val.status }).subscribe({
            next: () => { this.finishSave(); },
            error: (err) => {
              this.isSaving = false;
              this.toast.error(err.error?.error || 'Status change failed');
              this.editTask = null;
              this.loadTasks();
            },
          });
        } else {
          this.finishSave();
        }
      },
      error: (err) => { this.isSaving = false; this.toast.error(err.error?.error || 'Failed to update task'); },
    });
  }

  private finishSave(): void {
    this.isSaving = false;
    this.editTask = null;
    this.toast.success('Task updated successfully');
    this.loadTasks();
  }

  confirmDelete(id: number): void { this.deleteTaskId = id; }
  cancelDelete(): void { this.deleteTaskId = null; }

  deleteTask(): void {
    if (!this.deleteTaskId) return;
    const id = this.deleteTaskId;
    this.deleteTaskId = null;
    this.http.delete(`/api/tasks/${id}`).subscribe({
      next: () => { this.toast.success('Task deleted'); this.loadTasks(); },
      error: (err) => { this.toast.error(err.error?.error || 'Failed to delete task'); },
    });
  }
}
