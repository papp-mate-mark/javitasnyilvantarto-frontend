import { inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import LoginRequest from '../model/login-request';
import { environment } from '../../environments/environment';
import { Store } from '@ngrx/store';
import { defer, finalize, firstValueFrom, from, Observable, shareReplay } from 'rxjs';
import { CurrentUserApiActions } from '../state/current-user.actions';
import { ApiService } from './api.service';
import { Router } from '@angular/router';
import { PageTitle } from '../model/enums/PageTitle';
import ErrorMessage from '../model/error-message';
import LoginResponse from '../model/login-response';
import CurrentUser from '../model/current-user';
import TokenResponse from '../model/token-response';
import {
  hasActiveRefreshToken,
  hasValidAccessToken,
  selectCurrentUser,
} from '../state/current-user.selector';
import { readPersistedCurrentUser } from '../helper/current-user-storage';

// Origin-wide lock so only one tab rotates the refresh chain at a time.
const REFRESH_LOCK_NAME = 'javitasnyilvantarto-frontend-refresh';

@Injectable({
  providedIn: 'root',
})
export class AuthenticationService {
  private readonly apiService = inject(ApiService);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly TITLE = $localize`:@@auth.title:Authenticaion`;
  private refreshRequest: Observable<LoginResponse> | null = null;

  login(request: LoginRequest) {
    return this.apiService.postReq<LoginResponse>(
      environment.LOGIN_ENDPOINT,
      new ErrorMessage(
        $localize`:@@loginFailed.title:Login failed`,
        $localize`:@@loginFailed.message:Incorrect username or password`,
      ),
      request,
    );
  }

  /**
   * Rotates the refresh chain, or joins an in-flight rotation. The token is read from the
   * store at call time and rotation is serialised across tabs with a Web Lock.
   */
  refreshTokens(): Observable<LoginResponse> {
    if (this.refreshRequest) {
      return this.refreshRequest;
    }

    this.refreshRequest = defer(() =>
      from(this.withRefreshLock(() => this.rotateRefreshToken())),
    ).pipe(
      finalize(() => {
        this.refreshRequest = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.refreshRequest;
  }

  /** Adopts a rotation another tab already persisted, or rotates under the cross-tab lock. */
  private async rotateRefreshToken(): Promise<LoginResponse> {
    const remembered = this.session();
    const persisted = readPersistedCurrentUser();

    if (persisted?.refreshToken && persisted.refreshToken !== remembered?.refreshToken) {
      this.store.dispatch(
        CurrentUserApiActions.synchronizedCurrentUser({ currentUser: persisted }),
      );

      if (hasValidAccessToken(persisted)) {
        return new LoginResponse(
          new TokenResponse(persisted.accessToken, persisted.refreshToken),
          persisted.name,
        );
      }
    }

    const currentUser = this.session();

    if (!hasActiveRefreshToken(currentUser)) {
      throw new HttpErrorResponse({ status: 401, statusText: 'No refresh token' });
    }

    const response = await firstValueFrom(
      this.apiService.postReq<LoginResponse>(
        environment.REFRESH_ENDPOINT,
        new ErrorMessage(
          this.TITLE,
          $localize`:@@auth.refreshFailed:Requesting refresh token failed`,
        ),
        currentUser.refreshToken,
      ),
    );

    // Persisted synchronously while the lock is still held.
    this.store.dispatch(CurrentUserApiActions.retrievedCurrentUser({ loginResponse: response }));
    this.acknowledgeRefresh(response.tokens.refreshToken);

    return response;
  }

  /** Runs [operation] under the cross-tab lock when the Web Locks API is available. */
  private withRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
    if (!navigator.locks) {
      return operation();
    }

    // The DOM typings don't unwrap the callback's promise; the runtime one does.
    return navigator.locks.request(REFRESH_LOCK_NAME, operation) as Promise<T>;
  }

  private session(): CurrentUser {
    return this.store.selectSignal(selectCurrentUser)();
  }

  /** Best-effort, silent ACK that lets the server expire the previous refresh token. */
  private acknowledgeRefresh(rotatedRefreshToken: string) {
    this.apiService
      .postReq<void>(
        environment.ACK_ENDPOINT,
        new ErrorMessage(
          this.TITLE,
          $localize`:@@auth.refreshFailed:Requesting refresh token failed`,
        ),
        rotatedRefreshToken,
        undefined,
        undefined,
        true,
      )
      .subscribe({ error: () => undefined });
  }

  logout() {
    const currentUser = this.store.selectSignal(selectCurrentUser)();
    this.apiService
      .postReq<void>(
        '/auth/logout',
        new ErrorMessage(
          $localize`:@@logoutFailed.title:Logout failed`,
          $localize`:@@logoutFailed.message:Sending logout request failed`,
        ),
        currentUser.refreshToken,
      )
      .subscribe(() => {
        this.clearTokenAndRedirect();
      });
  }

  clearTokenAndRedirect() {
    this.store.dispatch(CurrentUserApiActions.unsetCurrentUser());
    this.router.navigate([PageTitle.LOGIN]);
  }
}
