import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideStore, Store } from '@ngrx/store';
import { firstValueFrom, of, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { CURRENT_USER_STORAGE_KEY } from '../helper/current-user-storage';
import CurrentUser from '../model/current-user';
import LoginResponse from '../model/login-response';
import TokenResponse from '../model/token-response';
import { CurrentUserApiActions } from '../state/current-user.actions';
import { currentUserReducer } from '../state/current-user.reducer';
import { selectCurrentUser } from '../state/current-user.selector';
import { AppState, localStorageSyncReducer } from '../state/persistence';
import { userPreferencesReducer } from '../state/user-preferences.reducer';
import { ApiService } from './api.service';
import { AuthenticationService } from './authentication.service';

/** Builds a structurally valid JWT for reducer decoding; the signature isn't verified client-side. */
const jwt = (payload: object) =>
  [
    btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
    btoa(JSON.stringify(payload)),
    'signature',
  ]
    .map((part) => part.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
    .join('.');

const session = (
  id: string,
  { accessExpiresIn = 300_000, refreshExpiresIn = 600_000, name = 'Test User' } = {},
): CurrentUser => {
  const issuedAt = Math.floor(Date.now() / 1000);
  const accessToken = jwt({
    sub: 'alice',
    exp: Math.floor((Date.now() + accessExpiresIn) / 1000),
    iat: issuedAt,
    token_type: 'access',
    authorities: [],
    jti: id,
  });
  const refreshToken = jwt({
    sub: 'alice',
    exp: Math.floor((Date.now() + refreshExpiresIn) / 1000),
    iat: issuedAt,
    token_type: 'refresh',
    jti: id,
  });

  return new CurrentUser(
    name,
    'alice',
    accessToken,
    Date.now() + accessExpiresIn,
    refreshToken,
    Date.now() + refreshExpiresIn,
    [],
  );
};

describe('AuthenticationService cross-tab refresh', () => {
  let service: AuthenticationService;
  let store: Store<AppState>;
  let postReq: jasmine.Spy;

  const currentUser = () => store.selectSignal(selectCurrentUser)();

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);

    postReq = jasmine.createSpy('postReq');

    TestBed.configureTestingModule({
      providers: [
        AuthenticationService,
        provideRouter([]),
        provideStore(
          { currentUser: currentUserReducer, userPreferences: userPreferencesReducer },
          { metaReducers: [localStorageSyncReducer] },
        ),
        { provide: ApiService, useValue: { postReq } as unknown as ApiService },
      ],
    });

    service = TestBed.inject(AuthenticationService);
    store = TestBed.inject(Store);

    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  });

  it('adopts the rotation another tab completed instead of rotating again', async () => {
    const rejected = session('old');
    const rotated = session('rotated', { name: 'Rotated User' });

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: rejected }));
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(rotated));

    const response = await firstValueFrom(service.refreshTokens());

    expect(response.tokens.accessToken).toBe(rotated.accessToken);
    expect(response.tokens.refreshToken).toBe(rotated.refreshToken);
    expect(response.name).toBe('Rotated User');
    expect(postReq).not.toHaveBeenCalled();
    expect(currentUser()).toEqual(JSON.parse(JSON.stringify(rotated)));
  });

  it('rotates, persists the new chain and acknowledges receipt', async () => {
    const before = session('before');
    const after = session('after');

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: before }));
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(before));

    postReq.and.callFake((endpoint: string) =>
      endpoint === environment.REFRESH_ENDPOINT
        ? of(
            new LoginResponse(
              new TokenResponse(after.accessToken, after.refreshToken),
              'Test User',
            ),
          )
        : of(undefined),
    );

    const response = await firstValueFrom(service.refreshTokens());

    expect(response.tokens.refreshToken).toBe(after.refreshToken);
    expect(postReq).toHaveBeenCalledWith(
      environment.REFRESH_ENDPOINT,
      jasmine.anything(),
      before.refreshToken,
    );
    expect(postReq).toHaveBeenCalledWith(
      environment.ACK_ENDPOINT,
      jasmine.anything(),
      after.refreshToken,
      undefined,
      undefined,
      true,
    );
    expect(currentUser().refreshToken).toBe(after.refreshToken);
    expect(JSON.parse(localStorage.getItem(CURRENT_USER_STORAGE_KEY)!).refreshToken).toBe(
      after.refreshToken,
    );
  });

  it('shares one rotation between concurrent refreshes in the same tab', async () => {
    const before = session('before');
    const after = session('after');

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: before }));
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(before));

    postReq.and.callFake((endpoint: string) =>
      endpoint === environment.REFRESH_ENDPOINT
        ? of(new LoginResponse(new TokenResponse(after.accessToken, after.refreshToken)))
        : of(undefined),
    );

    await Promise.all([
      firstValueFrom(service.refreshTokens()),
      firstValueFrom(service.refreshTokens()),
    ]);

    const rotations = postReq.calls
      .allArgs()
      .filter(([endpoint]) => endpoint === environment.REFRESH_ENDPOINT);

    expect(rotations.length).toBe(1);
  });

  it('reports a 401 when there is no session left to refresh', async () => {
    let failure: HttpErrorResponse | undefined;

    try {
      await firstValueFrom(service.refreshTokens());
    } catch (error) {
      failure = error as HttpErrorResponse;
    }

    expect(failure?.status).toBe(401);
    expect(postReq).not.toHaveBeenCalled();
  });

  it('rejects with the refresh failure when the server refuses the rotation', async () => {
    const before = session('before');

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: before }));
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(before));

    postReq.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));

    let failure: HttpErrorResponse | undefined;

    try {
      await firstValueFrom(service.refreshTokens());
    } catch (error) {
      failure = error as HttpErrorResponse;
    }

    expect(failure?.status).toBe(401);
    expect(postReq.calls.allArgs().some(([endpoint]) => endpoint === environment.ACK_ENDPOINT)).toBe(
      false,
    );
  });
});
