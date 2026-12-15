import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { AuthenticationService } from '../service/authentication.service';
import { hasValidAccessToken, selectCurrentUser } from '../state/current-user.selector';
import { catchError, EMPTY, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

export const requestInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(Store);
  const authService = inject(AuthenticationService);

  const currentUser = store.selectSignal(selectCurrentUser)();
  const hasAccessToken = hasValidAccessToken(currentUser);

  // Auth endpoints never trigger a refresh or carry an access token.
  if (
    req.url.includes(environment.LOGIN_ENDPOINT) ||
    req.url.includes(environment.REFRESH_ENDPOINT) ||
    req.url.includes(environment.ACK_ENDPOINT)
  ) {
    return next(req);
  }

  if (hasAccessToken) {
    const cloned = addAuthHeader(req, currentUser.accessToken);

    return next(cloned).pipe(
      catchError((error) => {
        if (error.status !== 401) {
          return throwError(() => error);
        }

        // Another tab may have rotated; refreshTokens re-reads the shared session under the lock.
        return authService.refreshTokens().pipe(
          switchMap((newUser) => next(addAuthHeader(req, newUser.tokens.accessToken))),
          catchError((refreshError) => {
            if (refreshError.status === 401) {
              authService.clearTokenAndRedirect();
            }

            return EMPTY;
          }),
        );
      }),
    );
  }

  // Access token missing or expired: rotate first, then send.
  return authService.refreshTokens().pipe(
    switchMap((newUser) => next(addAuthHeader(req, newUser.tokens.accessToken))),
    catchError((error) => {
      if (error.status === 401) {
        authService.clearTokenAndRedirect();

        return EMPTY;
      }

      return throwError(() => error);
    }),
  );
};

function addAuthHeader(req: HttpRequest<unknown>, token: string) {
  return req.clone({
    setHeaders: { Authorization: `Bearer ${token}` },
  });
}
