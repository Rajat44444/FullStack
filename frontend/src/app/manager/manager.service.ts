import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { LoginPayload, LoginResponse, User } from '../auth.models';

@Injectable({ providedIn: 'root' })
export class ManagerService {
  constructor(private readonly http: HttpClient) {}

  login(payload: LoginPayload): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/manager/login', payload);
  }

  dashboard(): Observable<{ user: User }> {
    const token = localStorage.getItem('authToken');
    return this.http.get<{ user: User }>('/api/manager/dashboard', {
      headers: token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined,
    });
  }

  // Search users for assignee autocomplete (returns users: {id,name,email}[])
  searchUsers(search: string): Observable<any> {
    const token = localStorage.getItem('authToken');
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined;
    return this.http.get(`/api/employees/users`, { headers, params: { search } });
  }
}
