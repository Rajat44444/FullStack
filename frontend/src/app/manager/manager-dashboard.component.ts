import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../auth.service';
import { ManagerService } from './manager.service';
import { TasksService } from '../tasks/tasks.service';

@Component({ selector: 'app-manager-dashboard', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './manager-dashboard.component.html', styleUrl: './manager-dashboard.component.css' })
export class ManagerDashboardComponent implements OnInit {
  name = '';
  tasks: any[] = [];
  // UI state: filters & pagination
  searchTerm = '';
  filterStatus = '';
  filterPriority = '';
  page = 1;
  pageSize = 10;
  total = 0;
  // modal state for create
  showForm = false;
  formMode: 'create' | 'edit' = 'create';
  editTaskId: number | null = null;
  formModel: any = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
  // comments modal
  showComments = false;
  comments: any[] = [];
  // comments modal
  // placeholder team members for assignee autocomplete (filled later when wiring)
  teamMembers: Array<{ id: number; name: string; email: string; idStr?: string }> = [];
  assigneeText = '';
  assigneeId: number | null = null;
  assigneeDebounce: any = null;
  // Simple table UI (pre-AGGrid)
  // Toggle to use AG Grid; set to false to use simple table fallback (avoids module errors)
  agGridAvailable = false;

  constructor(private readonly managerService: ManagerService, private readonly auth: AuthService, private readonly router: Router, private readonly tasksService: TasksService) {}

  ngOnInit(): void {
    this.managerService.dashboard().subscribe({
      next: ({ user }) => { this.name = user.name; this.loadTasks(); },
      error: () => { this.auth.logout(); void this.router.navigateByUrl('/login'); },
    });
  }

  // today's date in YYYY-MM-DD for datepicker min
  todayString(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  logout(): void { this.auth.logout(); void this.router.navigateByUrl('/login'); }

  loadTasks(): void {
    const params: any = { page: String(this.page), pageSize: String(this.pageSize) };
    if (this.searchTerm) params.search = this.searchTerm;
    if (this.filterStatus) params.status = this.filterStatus;
    if (this.filterPriority) params.priority = this.filterPriority;
    this.tasksService.list(params).subscribe({ next: (res) => { this.tasks = res.tasks || []; this.total = res.total || 0; this.pageSize = res.pageSize || this.pageSize; }, error: () => alert('Unable to load tasks') });
  }

  openCreate(): void { 
    this.formMode = 'create';
    this.editTaskId = null;
    this.assigneeText = '';
    this.assigneeId = null;
    this.formModel = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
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
  cancelForm(): void { this.showForm = false; this.formMode = 'create'; this.editTaskId = null; this.assigneeText = ''; this.assigneeId = null; }
  submitForm(): void {
    if (!this.formModel.title || this.formModel.title.trim().length < 3) return alert('Title required (min 3 chars)');
    if (!this.formModel.description || this.formModel.description.trim().length < 5) return alert('Description required (min 5 chars)');
    if (!this.formModel.priority) return alert('Priority is required');
    if (!this.formModel.dueDate) return alert('Due date is required');
    const today = this.todayString();
    if (this.formModel.dueDate < today) return alert('Due date cannot be in the past');

    const proceedCreate = (assignedId: number | null) => {
      const payload = { ...this.formModel, assignedTo: assignedId ?? this.formModel.assignedTo };
      if (this.formMode === 'edit' && this.editTaskId) {
        this.tasksService.update(this.editTaskId, payload).subscribe({ next: () => { alert('Task updated'); this.showForm = false; this.assigneeText = ''; this.assigneeId = null; this.formMode = 'create'; this.editTaskId = null; this.loadTasks(); }, error: (err) => alert(err.error?.error || 'Unable to update task') });
      } else {
        this.tasksService.create(payload).subscribe({ next: () => { alert('Task created'); this.showForm = false; this.assigneeText = ''; this.assigneeId = null; this.loadTasks(); }, error: (err) => alert(err.error?.error || 'Unable to create task') });
      }
    };

    // For create, require a valid assignee
    if (this.formMode === 'create') {
      if (this.assigneeId) { proceedCreate(this.assigneeId); return; }
      if (!(this.assigneeText || '').trim().length) return alert('Please assign the task to a valid user');
      // try to resolve typed email to a user id
      if ((this.assigneeText || '').trim().length >= 2) {
        this.managerService.searchUsers(this.assigneeText).subscribe({ next: (res: any) => {
          const users = res.users || res || [];
          if (users.length === 1) {
            proceedCreate(users[0].id);
          } else if (users.length === 0) {
            this.showAlert('No users found for the given assignee; please pick an exact email from suggestions.');
          } else {
            this.showAlert('Multiple users match the assignee text; please pick an exact email from suggestions.');
          }
        }, error: () => this.showAlert('Unable to resolve assignee; please try again') });
        return;
      }
      return alert('Please assign the task to a valid user');
    }

    // Edit flow: best-effort resolve, but allow empty
    if (!this.assigneeId && (this.assigneeText || '').trim().length >= 2) {
      this.managerService.searchUsers(this.assigneeText).subscribe({ next: (res: any) => {
        const users = res.users || res || [];
        if (users.length === 1) { proceedCreate(users[0].id); } else { proceedCreate(this.assigneeId ?? null); }
      }, error: () => proceedCreate(this.assigneeId ?? null) });
      return;
    }

    proceedCreate(this.assigneeId ?? null);
  }

  // Simple client-side filtering and pagination (UI-only until wired to backend)
  get filteredTasks(): any[] {
    // server-side filtering in use; filteredTasks returns current tasks array
    return this.tasks || [];
  }

  get pagedTasks(): any[] {
    return this.filteredTasks;
  }

  totalPages(): number { return Math.max(1, Math.ceil((this.filteredTasks || []).length / this.pageSize)); }
  nextPage(): void { if (this.page < this.totalPages()) this.page++; }
  prevPage(): void { if (this.page > 1) this.page--; }

  showAlert(msg: string): void { window.alert(msg); }

  // total pages based on server-provided total when available
  totalPagesServer(): number { return Math.max(1, Math.ceil((this.total || (this.filteredTasks || []).length) / this.pageSize)); }

  // Assignee autocomplete
  onAssigneeInput(val: string): void {
    this.assigneeText = val || '';
    this.assigneeId = null;
    if (this.assigneeDebounce) clearTimeout(this.assigneeDebounce);
    if ((this.assigneeText || '').trim().length < 2) { this.teamMembers = []; return; }
    this.assigneeDebounce = setTimeout(() => {
      this.managerService.searchUsers(this.assigneeText).subscribe({ next: (res: any) => { this.teamMembers = res.users || res || []; }, error: () => { this.teamMembers = []; } });
    }, 250);
  }

  // when user picks an email from datalist (input blur/change), resolve id
  onAssigneeChange(val: string): void {
    const found = (this.teamMembers || []).find(m => String(m.email).toLowerCase() === String(val).toLowerCase() || String(m.id) === String(val));
    if (found) this.assigneeId = found.id; else this.assigneeId = null;
  }

  // update pagination when controls change
  setPage(p: number): void { this.page = p; this.loadTasks(); }
  changePageSize(s: number): void { this.pageSize = s; this.page = 1; this.loadTasks(); }

  viewComments(task: any): void {
    this.tasksService.comments(task.id).subscribe({ next: (res: any) => { this.comments = res.comments || []; this.showComments = true; }, error: () => { this.comments = []; this.showComments = true; } });
  }

  onGridReady(params: any): void {
    // no-op in table mode
    void params;
  }


  onCellClicked(params: any): void {
    const tgt = params.event?.target as HTMLElement;
    if (!tgt) return;
    if (tgt.classList.contains('ag-action')) {
      const action = tgt.getAttribute('data-action');
      const idStr = tgt.getAttribute('data-id');
      const id = idStr ? Number(idStr) : null;
      if (action === 'edit' && params.data) this.openEdit(params.data);
      if (action === 'comments' && params.data) this.viewComments(params.data);
    }
  }
}
