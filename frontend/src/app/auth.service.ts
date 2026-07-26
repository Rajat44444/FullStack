import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { User } from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private readonly http: HttpClient) {}

  currentUser(): Observable<{ user: User }> {
    return this.http.get<{ user: User }>('/api/me');
  }

  token(): string | null { return localStorage.getItem('authToken'); }
  saveToken(token: string): void { localStorage.setItem('authToken', token); }
  logout(): void { localStorage.removeItem('authToken'); }

  /** Decodes the JWT payload to read the user role without a round-trip. */
  role(): string | null {
    return this.payload()?.role ?? null;
  }

  name(): string | null {
    return this.payload()?.name ?? null;
  }

  id(): number | null {
    const v = this.payload()?.id ?? this.payload()?.sub ?? null;
    return v != null ? Number(v) : null;
  }

  private payload(): any {
    const t = this.token();
    if (!t) return null;
    try { return JSON.parse(atob(t.split('.')[1])); } catch { return null; }
  }
}
