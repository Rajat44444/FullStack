import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { User } from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private readonly http: HttpClient) {}

  currentUser(): Observable<{ user: User }> {
    const token = this.token();
    return this.http.get<{ user: User }>('/api/me', {
      headers: token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined,
    });
  }

  saveToken(token: string): void { localStorage.setItem('authToken', token); }
  token(): string | null { return localStorage.getItem('authToken'); }
  logout(): void { localStorage.removeItem('authToken'); }
}
