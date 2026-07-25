import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { EmployeeProfile, EmployeeProfilePayload } from './employee.models';
import { User } from '../auth.models';

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  constructor(private readonly http: HttpClient) {}

  list(): Observable<{ employees: EmployeeProfile[] }> {
    return this.http.get<{ employees: EmployeeProfile[] }>('/api/employees', { headers: this.headers() });
  }

  managers(search: string): Observable<{ managers: User[] }> {
    return this.http.get<{ managers: User[] }>('/api/employees/managers', { headers: this.headers(), params: new HttpParams().set('search', search) });
  }

  users(search: string): Observable<{ users: User[] }> {
    return this.http.get<{ users: User[] }>('/api/employees/users', { headers: this.headers(), params: new HttpParams().set('search', search) });
  }

  create(payload: EmployeeProfilePayload): Observable<{ employee: EmployeeProfile }> {
    return this.http.post<{ employee: EmployeeProfile }>('/api/employees', payload, { headers: this.headers() });
  }

  update(id: number, payload: EmployeeProfilePayload): Observable<{ employee: EmployeeProfile }> {
    return this.http.put<{ employee: EmployeeProfile }>(`/api/employees/${id}`, payload, { headers: this.headers() });
  }

  deactivate(id: number): Observable<void> {
    return this.http.delete<void>(`/api/employees/${id}`, { headers: this.headers() });
  }

  private headers(): HttpHeaders {
    const token = localStorage.getItem('authToken');
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }
}
