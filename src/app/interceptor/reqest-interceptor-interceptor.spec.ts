import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Store } from '@ngrx/store';
import { requestInterceptor } from './reqest-interceptor-interceptor';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import LoginResponse from '../model/login-response';
import TokenResponse from '../model/token-response';
import { HttpHeader } from '../model/enums/http-header';
import CurrentUser from '../model/current-user';
import { MessageService } from 'primeng/api';
import { environment } from '../../environments/environment';
import { CurrentUserApiActions } from '../state/current-user.actions';
import { CURRENT_USER_STORAGE_KEY } from '../helper/current-user-storage';
import { provideRouter } from '@angular/router';

const TEST_URL = 'https://api.example.com/test';

const createStoreMock = (initialState: CurrentUser) =>
  ({
    selectSignal: () => () => initialState,
    dispatch: jasmine.createSpy('dispatch'),
  }) as unknown as Store;

const getProviders = (store: Store) => [
  provideHttpClient(withInterceptors([requestInterceptor])),
  provideHttpClientTesting(),
  provideRouter([{ path: 'login', children: [] }]),
  MessageService,
  { provide: Store, useValue: store },
];

describe('reqestInterceptorInterceptor', () => {
  let apiService: HttpClient;
  let httpTesting: HttpTestingController;
  const originalLocks = navigator.locks;

  afterAll(() => {
    Object.defineProperty(navigator, 'locks', { value: originalLocks, configurable: true });
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
    // Cross-tab locking is covered by AuthenticationService's spec; disable it for fakeAsync.
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
    TestBed.resetTestingModule();
  });

  describe('when access token is not expired', () => {
    let store: Store;

    const initialState = {
      accessToken: 'mockAccessToken',
      accessTokenExpiration: Date.now() + 3600 * 1000,
      refreshToken: 'mockRefreshToken',
      refreshTokenExpiration: Date.now() + 7 * 24 * 3600 * 1000,
    } as CurrentUser;

    beforeEach(() => {
      store = createStoreMock(initialState);
      TestBed.configureTestingModule({
        providers: getProviders(store),
      });
      httpTesting = TestBed.inject(HttpTestingController);
      apiService = TestBed.inject(HttpClient);
    });

    it('should attach authorization header when token is not expired', () => {
      apiService.get(TEST_URL).subscribe();

      const req = httpTesting.expectOne(TEST_URL);
      expect(req.request.headers.get(HttpHeader.AUTHORIZATION)).toBe('Bearer mockAccessToken');
    });

    it('should refresh if the token is valid but the server responds with 401', fakeAsync(() => {
      let result: unknown;
      apiService.get(TEST_URL).subscribe((res) => (result = res));

      const firstReq = httpTesting.expectOne(TEST_URL);
      firstReq.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      tick();

      const refreshReq = httpTesting.expectOne(environment.API_URL + environment.REFRESH_ENDPOINT);
      expect(refreshReq.request.method).toBe('POST');
      expect(refreshReq.request.body).toBe('mockRefreshToken');
      refreshReq.flush(new LoginResponse(new TokenResponse('newAccessToken', 'newRefreshToken')));
      tick();

      const ackReq = httpTesting.expectOne(environment.API_URL + environment.ACK_ENDPOINT);
      expect(ackReq.request.method).toBe('POST');
      expect(ackReq.request.body).toBe('newRefreshToken');
      expect(ackReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();
      ackReq.flush(null);
      tick();

      const retriedReq = httpTesting.expectOne(TEST_URL);
      expect(retriedReq.request.headers.get(HttpHeader.AUTHORIZATION)).toBe(
        'Bearer newAccessToken',
      );

      retriedReq.flush({ ok: true });

      expect(result).toEqual({ ok: true });
    }));

    it('should logout if refreshing fails', fakeAsync(() => {
      apiService.get(TEST_URL).subscribe();

      const firstReq = httpTesting.expectOne(TEST_URL);
      firstReq.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      tick();

      const refreshReq = httpTesting.expectOne(environment.API_URL + environment.REFRESH_ENDPOINT);
      refreshReq.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      tick();

      expect(store.dispatch).toHaveBeenCalledWith(CurrentUserApiActions.unsetCurrentUser());
    }));

    it('should not attach header for login, refresh and ack endpoints', () => {
      apiService.post(environment.API_URL + environment.LOGIN_ENDPOINT, {}).subscribe();
      const loginReq = httpTesting.expectOne(environment.API_URL + environment.LOGIN_ENDPOINT);
      expect(loginReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();

      apiService.post(environment.API_URL + environment.REFRESH_ENDPOINT, {}).subscribe();
      const authReq = httpTesting.expectOne(environment.API_URL + environment.REFRESH_ENDPOINT);
      expect(authReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();

      apiService.post(environment.API_URL + environment.ACK_ENDPOINT, {}).subscribe();
      const ackReq = httpTesting.expectOne(environment.API_URL + environment.ACK_ENDPOINT);
      expect(ackReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();
    });
  });

  describe('when access token is expired', () => {
    let store: Store;

    const initialState = {
      accessToken: 'mockAccessToken',
      accessTokenExpiration: Date.now() - 3600 * 1000,
      refreshToken: 'mockRefreshToken',
      refreshTokenExpiration: Date.now() + 7 * 24 * 3600 * 1000,
    } as CurrentUser;

    beforeEach(() => {
      store = createStoreMock(initialState);
      TestBed.configureTestingModule({
        providers: getProviders(store),
      });

      httpTesting = TestBed.inject(HttpTestingController);
      apiService = TestBed.inject(HttpClient);
    });

    it('should not attach header for login and refresh endpoints', () => {
      apiService.post(environment.API_URL + environment.LOGIN_ENDPOINT, {}).subscribe();
      const loginReq = httpTesting.expectOne(environment.API_URL + environment.LOGIN_ENDPOINT);
      expect(loginReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();

      apiService.post(environment.API_URL + environment.REFRESH_ENDPOINT, {}).subscribe();
      const authReq = httpTesting.expectOne(environment.API_URL + environment.REFRESH_ENDPOINT);
      expect(authReq.request.headers.has(HttpHeader.AUTHORIZATION)).toBeFalse();
    });

    it('should refresh when access token is expired but refresh isnt', fakeAsync(() => {
      let result: unknown;
      apiService.get(TEST_URL).subscribe((res) => (result = res));
      tick();

      const refreshReq = httpTesting.expectOne(environment.API_URL + environment.REFRESH_ENDPOINT);
      expect(refreshReq.request.method).toBe('POST');
      expect(refreshReq.request.body).toBe('mockRefreshToken');
      refreshReq.flush(new LoginResponse(new TokenResponse('newAccessToken', 'newRefreshToken')));
      tick();

      const ackReq = httpTesting.expectOne(environment.API_URL + environment.ACK_ENDPOINT);
      expect(ackReq.request.body).toBe('newRefreshToken');
      ackReq.flush(null);
      tick();

      const req = httpTesting.expectOne(TEST_URL);
      expect(req.request.headers.get(HttpHeader.AUTHORIZATION)).toBe('Bearer newAccessToken');
      req.flush({ ok: true });
      expect(result).toEqual({ ok: true });
    }));
  });

  describe('when all tokens are expired', () => {
    let store: Store;

    const initialState = {
      accessToken: 'mockAccessToken',
      accessTokenExpiration: Date.now() - 3600 * 1000,
      refreshToken: 'mockRefreshToken',
      refreshTokenExpiration: Date.now() - 7 * 24 * 3600 * 1000,
    } as CurrentUser;

    beforeEach(() => {
      store = createStoreMock(initialState);
      TestBed.configureTestingModule({
        providers: getProviders(store),
      });
      httpTesting = TestBed.inject(HttpTestingController);
      apiService = TestBed.inject(HttpClient);
    });

    it('should logout without a round-trip if both tokens are expired', fakeAsync(() => {
      apiService.get(TEST_URL).subscribe();
      tick();

      httpTesting.expectNone(TEST_URL);
      httpTesting.expectNone(environment.API_URL + environment.REFRESH_ENDPOINT);
      expect(store.dispatch).toHaveBeenCalledWith(CurrentUserApiActions.unsetCurrentUser());
    }));
  });
});
