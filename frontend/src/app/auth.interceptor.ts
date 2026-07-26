import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();

  // Don't send an existing (possibly expired) token to auth endpoints —
  // the server middleware rejects any invalid token before the login handler runs.
  const isAuthEndpoint = req.url.includes('/login') || req.url.includes('/register');
  const authReq = (token && !isAuthEndpoint)
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      // Don't intercept 401s from login requests — let the component's error handler show the message
      const isLoginRequest = req.url.includes('/login');
      if (err.status === 401 && !isLoginRequest) {
        const role = auth.role();
        auth.logout();
        if (role === 'admin') void router.navigateByUrl('/admin/login');
        else if (role === 'manager') void router.navigateByUrl('/manager/login');
        else void router.navigateByUrl('/login');
      }
      return throwError(() => err);
    })
  );
};
