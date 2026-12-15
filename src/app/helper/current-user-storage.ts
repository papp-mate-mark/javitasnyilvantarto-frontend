import CurrentUser from '../model/current-user';

/** localStorage key ngrx-store-localstorage persists the currentUser slice under. */
export const CURRENT_USER_STORAGE_KEY = 'currentUser';

/** Reads the session most recently persisted by any tab, or null if absent or unreadable. */
export function readPersistedCurrentUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const currentUser = JSON.parse(raw) as CurrentUser | null;

    return currentUser?.refreshToken ? currentUser : null;
  } catch {
    return null;
  }
}
