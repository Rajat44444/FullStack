import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div style="padding:16px">
    <h2>Admin - Audit Logs</h2>
    <div style="margin-bottom:8px;"><input placeholder="Entity Type (task|user|task_comment)" [(ngModel)]="entityType" /> <input placeholder="Entity ID (optional)" [(ngModel)]="entityId" /> <button (click)="load()">Load</button></div>
    <div *ngIf="logs.length===0">No logs</div>
    <ul *ngIf="logs.length>0">
      <li *ngFor="let l of logs">[{{l.createdAt||l.created_at}}] {{l.action}} - {{l.entityType}}#{{l.entityId}} by {{l.userId}} — {{l.newValue || l.oldValue}}</li>
    </ul>
  </div>
  `
})
export class AdminAuditComponent {
  logs: any[] = [];
  entityType = 'task';
  entityId: any = '';
  token = '';
  constructor(private http: HttpClient) { this.load(); }
  headers() { return this.token ? new HttpHeaders({ Authorization: `Bearer ${this.token}` }) : undefined; }
  load() {
    const params: any = {};
    if (this.entityType) params.entityType = this.entityType;
    if (this.entityId) params.entityId = this.entityId;
    this.http.get('/api/admin/audit', { params, headers: this.headers() as any }).subscribe({ next: (res: any) => { this.logs = res.audit || []; }, error: () => { this.logs = []; } });
  }
}
