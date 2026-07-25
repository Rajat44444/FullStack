import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AuthService } from '../auth.service';

@Injectable({ providedIn: 'root' })
export class TasksService {
  constructor(private readonly http: HttpClient, private readonly auth: AuthService) {}

  private headers() {
    const token = this.auth.token();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined;
  }

  list(params?: any): Observable<any> {
    const options: any = { headers: this.headers() };
    if (params) options.params = params;
    return this.http.get('/api/tasks', options);
  }

  create(payload: any): Observable<any> {
    return this.http.post('/api/tasks', payload, { headers: this.headers() });
  }

  update(id: number, payload: any): Observable<any> {
    return this.http.put(`/api/tasks/${id}`, payload, { headers: this.headers() });
  }

  delete(id: number): Observable<any> {
    return this.http.delete(`/api/tasks/${id}`, { headers: this.headers() });
  }

  updateStatus(id: number, status: string): Observable<any> {
    return this.http.patch(`/api/tasks/${id}/status`, { status }, { headers: this.headers() });
  }

  audit(id: number): Observable<any> {
    return this.http.get(`/api/tasks/${id}/audit`, { headers: this.headers() });
  }

  comments(id: number): Observable<any> {
    return this.http.get(`/api/tasks/${id}/comments`, { headers: this.headers() });
  }

  addComment(id: number, comment: string): Observable<any> {
    return this.http.post(`/api/tasks/${id}/comments`, { comment }, { headers: this.headers() });
  }
}
