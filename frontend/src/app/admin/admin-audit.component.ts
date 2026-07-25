import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AgGridAngular } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [CommonModule, FormsModule, AgGridAngular],
  templateUrl: './admin-audit.component.html',
  styleUrl: './admin-audit.component.css',
})
export class AdminAuditComponent implements OnInit {
  logs: any[] = [];
  isLoading = false;
  entityType = 'task';
  entityId = '';
  total = 0;

  gridApi: GridApi | null = null;

  readonly defaultColDef: ColDef = { resizable: true, sortable: true };

  readonly colDefs: ColDef[] = [
    { headerName: '#', field: 'id', width: 70, sortable: true, sort: 'desc' },
    {
      headerName: 'Time', field: 'createdAt', width: 170, sortable: true,
      valueFormatter: (p: any) => {
        if (!p.value) return '—';
        return new Date(p.value).toLocaleString('en-US', {
          month: 'short', day: 'numeric', year: '2-digit',
          hour: '2-digit', minute: '2-digit',
        });
      },
      cellStyle: { color: '#64748b', fontSize: '0.85rem' },
    },
    {
      headerName: 'Entity', width: 130, sortable: true,
      valueGetter: (p: any) => `${p.data?.entityType || ''} #${p.data?.entityId || ''}`,
      cellStyle: { color: '#334155', fontWeight: '500' },
    },
    {
      headerName: 'Action', field: 'action', width: 170, sortable: true,
      cellRenderer: (p: any) => {
        const raw = (p.value || '').toLowerCase();
        const styles: Record<string, string> = {
          create:             'background:#dcfce7;color:#166534',
          update:             'background:#dbeafe;color:#1e40af',
          delete:             'background:#fee2e2;color:#991b1b',
          status_change:      'background:#fef9c3;color:#854d0e',
          update_status_role: 'background:#f3e8ff;color:#6b21a8',
        };
        const s = styles[raw] || 'background:#f1f5f9;color:#475569';
        const label = (p.value || '').replace(/_/g, ' ').toUpperCase();
        return `<span style="display:inline-block;padding:2px 9px;border-radius:10px;font-size:0.72rem;font-weight:700;letter-spacing:0.05em;${s}">${label}</span>`;
      },
    },
    {
      headerName: 'User', field: 'userId', width: 90, sortable: true,
      cellStyle: { color: '#64748b' },
      valueFormatter: (p: any) => p.value ? `#${p.value}` : '—',
    },
    {
      headerName: 'Old Value', field: 'oldValue', flex: 1, sortable: false,
      cellStyle: { fontFamily: 'monospace', fontSize: '0.8rem', color: '#94a3b8' },
      valueFormatter: (p: any) => p.value || '—',
      tooltipField: 'oldValue',
    },
    {
      headerName: 'New Value', field: 'newValue', flex: 1, sortable: false,
      cellStyle: { fontFamily: 'monospace', fontSize: '0.8rem', color: '#334155' },
      valueFormatter: (p: any) => p.value || '—',
      tooltipField: 'newValue',
    },
  ];

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void { this.load(); }

  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; }

  load(): void {
    this.isLoading = true;
    const params: any = {};
    if (this.entityType) params['entityType'] = this.entityType;
    if (this.entityId) params['entityId'] = this.entityId;
    this.http.get<{ audit: any[] }>('/api/admin/audit', { params }).subscribe({
      next: (res) => {
        this.logs = res.audit || [];
        this.total = this.logs.length;
        this.isLoading = false;
      },
      error: () => { this.logs = []; this.total = 0; this.isLoading = false; },
    });
  }
}
