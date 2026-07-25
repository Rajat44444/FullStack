import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { LoginPayload, LoginResponse, User } from '../auth.models';

@Injectable({ providedIn: 'root' })
export class ManagerService {
  constructor(private readonly http: HttpClient) {}

  login(payload: LoginPayload): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/manager/login', payload);
  }

  dashboard(): Observable<{ user: User }> {
    return this.http.get<{ user: User }>('/api/manager/dashboard');
  }

  searchUsers(search: string): Observable<any> {
    return this.http.get('/api/employees/users', { params: { search } });
  }
}
