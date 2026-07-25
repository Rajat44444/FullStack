import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TasksService } from './tasks.service';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-tasks',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tasks.component.html',
  styleUrls: ['./tasks.component.css']
})
export class TasksComponent implements OnInit {
  columnDefs = [
    { field: 'id', headerName: 'ID', width: 80 },
    { field: 'title', headerName: 'Title', flex: 1 },
    { field: 'description', headerName: 'Description', flex: 2 },
    { field: 'priority', headerName: 'Priority', width: 120 },
    { field: 'status', headerName: 'Status', width: 140 },
    { field: 'dueDate', headerName: 'Due Date', width: 160 },
    { field: 'assignedTo', headerName: 'Assigned To', width: 140 },
    { headerName: 'Actions', width: 240 }
  ];
  rowData: any[] = [];
  // modal form state
  showForm = false;
  formMode: 'create' | 'edit' = 'create';
  formModel: any = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
  editingId: number | null = null;
  // query/pagination
  search = '';
  statusFilter = '';
  priorityFilter = '';
  page = 1;
  pageSize = 10;
  total = 0;

  constructor(private readonly tasks: TasksService, private readonly auth: AuthService) {}

  ngOnInit(): void { this.load(); }

  todayString(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  load(): void {
    const params: any = { page: this.page, pageSize: this.pageSize };
    if (this.search) params.search = this.search;
    if (this.statusFilter) params.status = this.statusFilter;
    if (this.priorityFilter) params.priority = this.priorityFilter;
    this.tasks.list(params).subscribe({ next: (res) => { this.rowData = res.tasks || []; this.total = res.total || 0; }, error: () => alert('Unable to load tasks') });
  }

  actionRenderer(params: any) {
    return `<div style="display:flex;gap:8px;align-items:center;">
      <button class="btn-edit" data-action="edit">Edit</button>
      <button class="btn-change" data-action="change">Change Status</button>
      <button class="btn-audit" data-action="audit">Audit</button>
      <button class="btn-delete" data-action="delete">Delete</button>
      <button class="btn-comment" data-action="comment">Comment</button>
    </div>`;
  }

  changeStatus(id: number): void {
    const status = prompt('Enter status (open, in_progress, completed):');
    if (!status) return;
    this.tasks.updateStatus(id, status).subscribe({ next: () => { alert('Status updated'); this.load(); }, error: (err) => alert(err.error?.error || 'Unable to update status') });
  }

  showAudit(id: number): void {
    this.tasks.audit(id).subscribe({ next: ({ audit }) => { alert(JSON.stringify(audit, null, 2)); }, error: () => alert('Unable to fetch audit') });
  }

  openCreate(): void {
    this.formMode = 'create'; this.showForm = true; this.editingId = null;
    this.formModel = { title: '', description: '', priority: 'medium', dueDate: '', assignedTo: undefined };
  }

  submitForm(): void {
    if (!this.formModel.title || this.formModel.title.trim().length < 3) return alert('Title required (min 3 chars)');
    if (this.formMode === 'create') {
      if (!this.formModel.description || this.formModel.description.trim().length < 5) return alert('Description required (min 5 chars)');
      if (!this.formModel.priority) return alert('Priority is required');
      if (!this.formModel.dueDate) return alert('Due date is required');
      const today = this.todayString();
      if (this.formModel.dueDate < today) return alert('Due date cannot be in the past');
      if (!this.formModel.assignedTo) return alert('Please assign the task to a valid user');
      this.tasks.create(this.formModel).subscribe({ next: () => { alert('Task created'); this.showForm = false; this.load(); }, error: (err) => alert(err.error?.error || 'Unable to create task') });
    } else if (this.formMode === 'edit' && this.editingId) {
      this.tasks.update(this.editingId, this.formModel).subscribe({ next: () => { alert('Task updated'); this.showForm = false; this.load(); }, error: (err) => alert(err.error?.error || 'Unable to update task') });
    }
  }

  cancelForm(): void { this.showForm = false; }

  editTask(id: number): void {
    // open modal and load existing task
    const found = this.rowData.find(r => r.id === id);
    if (!found) return alert('Task not found');
    this.formMode = 'edit'; this.editingId = id; this.showForm = true;
    this.formModel = { title: found.title, description: found.description, priority: found.priority || 'medium', dueDate: found.dueDate || '', assignedTo: found.assignedTo || undefined };
  }

  deleteTask(id: number): void {
    if (!confirm('Delete this task?')) return;
    this.tasks.delete(id).subscribe({ next: () => { alert('Deleted'); this.load(); }, error: (err) => alert(err.error?.error || 'Unable to delete task') });
  }

  commentTask(id: number): void {
    const text = prompt('Add comment:');
    if (!text) return;
    this.tasks.addComment(id, text).subscribe({ next: () => { alert('Comment added'); }, error: (err) => alert(err.error?.error || 'Unable to add comment') });
  }

  // pagination controls
  prevPage(): void { if (this.page > 1) { this.page--; this.load(); } }
  nextPage(): void { if (this.page * this.pageSize < this.total) { this.page++; this.load(); } }
}
