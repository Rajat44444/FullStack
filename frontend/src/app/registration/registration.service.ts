import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RegistrationPayload, User, LoginResponse } from '../auth.models';

@Injectable({ providedIn: 'root' })
export class RegistrationService {
  constructor(private readonly http: HttpClient) {}

  register(payload: RegistrationPayload): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/register', payload);
  }
}
