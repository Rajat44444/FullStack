import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './admin-audit.component.html',
  styleUrl: './admin-audit.component.css',
})
export class AdminAuditComponent implements OnInit {
  logs: any[] = [];
  isLoading = false;
  entityId = '';
  total = 0;
  page = 1;
  pageSize = 25;
  readonly pageSizeOptions = [10, 25, 50, 100];
  sortBy = 'id';
  sortDir: 'ASC' | 'DESC' = 'DESC';

  constructor(
    private readonly http: HttpClient,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['entityId']) this.entityId = String(params['entityId']);
      this.load();
    });
  }

  get totalPages(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  prevPage(): void { if (this.page > 1) { this.page--; this.load(); } }
  nextPage(): void { if (this.page < this.totalPages) { this.page++; this.load(); } }
  changePageSize(size: number): void { this.pageSize = size; this.page = 1; this.load(); }

  sort(col: string): void {
    if (this.sortBy === col) {
      this.sortDir = this.sortDir === 'ASC' ? 'DESC' : 'ASC';
    } else {
      this.sortBy = col;
      this.sortDir = 'DESC';
    }
    this.page = 1;
    this.load();
  }

  sortIcon(col: string): string {
    if (this.sortBy !== col) return '↕';
    return this.sortDir === 'ASC' ? '↑' : '↓';
  }

  load(): void {
    this.isLoading = true;
    const params: any = {
      page: this.page,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortDir: this.sortDir,
    };
    if (this.entityId) params['entityId'] = this.entityId;
    this.http.get<{ audit: any[]; total: number }>('/api/admin/audit', { params }).subscribe({
      next: (res) => { this.logs = res.audit || []; this.total = res.total || 0; this.isLoading = false; },
      error: () => { this.logs = []; this.total = 0; this.isLoading = false; },
    });
  }

  openInNewTab(): void {
    const params = new URLSearchParams();
    if (this.entityId) params.set('entityId', this.entityId);
    const qs = params.toString();
    window.open(`/admin/audit${qs ? '?' + qs : ''}`, '_blank');
  }

  displayValue(val: string | null | undefined): string {
    if (val == null || val === '') return '—';
    return val.length > 120 ? val.slice(0, 117) + '…' : val;
  }

  actionStyle(action: string): Record<string, string> {
    const styles: Record<string, Record<string, string>> = {
      create: { background: '#dcfce7', color: '#166534' },
      update: { background: '#dbeafe', color: '#1e40af' },
      delete: { background: '#fee2e2', color: '#991b1b' },
    };
    return styles[action] || { background: '#f1f5f9', color: '#475569' };
  }
}
