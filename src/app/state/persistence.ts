import { Action, ActionReducer, MetaReducer } from '@ngrx/store';
import { localStorageSync } from 'ngrx-store-localstorage';
import { CURRENT_USER_STORAGE_KEY } from '../helper/current-user-storage';
import CurrentUser from '../model/current-user';
import UserPreferences from '../model/user-preferences';

export interface AppState {
  currentUser: CurrentUser;
  userPreferences: UserPreferences;
}

/** Mirrors the store into localStorage so reloads and other tabs see the session. */
export function localStorageSyncReducer(reducer: ActionReducer<AppState>): ActionReducer<AppState> {
  return localStorageSync({
    keys: [CURRENT_USER_STORAGE_KEY, 'userPreferences'],
    rehydrate: true,
  })(reducer);
}

export const metaReducers: MetaReducer<AppState, Action>[] = [localStorageSyncReducer];
