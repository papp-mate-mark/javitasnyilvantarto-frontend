import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideStore, Store } from '@ngrx/store';
import { CURRENT_USER_STORAGE_KEY } from '../helper/current-user-storage';
import CurrentUser from '../model/current-user';
import { PageTitle } from '../model/enums/PageTitle';
import { CurrentUserApiActions } from '../state/current-user.actions';
import { currentUserReducer } from '../state/current-user.reducer';
import { selectCurrentUser } from '../state/current-user.selector';
import { AppState } from '../state/persistence';
import { userPreferencesReducer } from '../state/user-preferences.reducer';
import { SessionSyncService } from './session-sync.service';

describe('SessionSyncService', () => {
  let store: Store<AppState>;
  let router: Router;

  const session = (refreshToken: string) =>
    new CurrentUser(
      'Test User',
      'alice',
      'access-token',
      Date.now() + 300_000,
      refreshToken,
      Date.now() + 600_000,
      [],
    );

  const storageEvent = (key: string, newValue: string | null) =>
    new StorageEvent('storage', { key, newValue, storageArea: localStorage });

  const currentUser = () => store.selectSignal(selectCurrentUser)();

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideStore({ currentUser: currentUserReducer, userPreferences: userPreferencesReducer }),
      ],
    });

    store = TestBed.inject(Store);
    router = TestBed.inject(Router);

    TestBed.inject(SessionSyncService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  });

  it('adopts the session another tab persisted', () => {
    const rotated = session('rotated-refresh');

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: session('old') }));
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(rotated));

    window.dispatchEvent(storageEvent(CURRENT_USER_STORAGE_KEY, JSON.stringify(rotated)));

    expect(currentUser()).toEqual(JSON.parse(JSON.stringify(rotated)));
  });

  it('ignores changes to keys other than the session', () => {
    const original = session('original');

    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: original }));

    window.dispatchEvent(storageEvent('userPreferences', '{"isDarkMode":true}'));

    expect(currentUser()).toEqual(original);
  });

  it('signs this tab out when the shared session is cleared', () => {
    store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser: session('old') }));
    const navigate = spyOn(router, 'navigate');

    localStorage.setItem(CURRENT_USER_STORAGE_KEY, '{}');
    window.dispatchEvent(storageEvent(CURRENT_USER_STORAGE_KEY, '{}'));

    expect(currentUser()).toEqual({} as CurrentUser);
    expect(navigate).toHaveBeenCalledWith([PageTitle.LOGIN]);
  });
});
