import {HttpClient, HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {catchError, finalize, map, Observable, shareReplay, switchMap, throwError} from 'rxjs';
import {TokenService} from './tokenService';
import {UserService} from './userService';

let refreshInFlight: Observable<string> | null = null;

// Ghi du duong dan 'auth/...' chu khong chi 'register': khop bang includes() nen
// mot chuoi ngan se bo qua interceptor cho moi URL co chua tu do, vi du
const SKIP_URLS = ['auth/refresh-token', 'auth/employer/login', 'auth/register'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (SKIP_URLS.some(url => req.url.includes(url))) {
    return next(req);
  }

  const http = inject(HttpClient);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const tokenService = new TokenService();
      if (error.status !== 401 || !tokenService.getUser()?.refreshToken) {
        return throwError(() => error);
      }
      return refreshAccessToken(http).pipe(
        switchMap(accessToken => next(req.clone({
          setHeaders: {Authorization: `Bearer ${accessToken}`}
        })))
      );
    })
  );
};

function refreshAccessToken(http: HttpClient): Observable<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const userService = new UserService(http);
  const tokenService = new TokenService();

  refreshInFlight = userService.refreshToken().pipe(
    map(response => {
      const accessToken = response.success ? response.data?.accessToken : null;
      if (!accessToken) {
        throw new Error('SESSION_EXPIRED');
      }
      return accessToken as string;
    }),
    catchError(error => {
      tokenService.clearToken();
      return throwError(() => error);
    }),
    finalize(() => {
      refreshInFlight = null;
    }),
    shareReplay({bufferSize: 1, refCount: false})
  );

  return refreshInFlight;
}
