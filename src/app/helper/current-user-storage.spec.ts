import CurrentUser from '../model/current-user';
import { CURRENT_USER_STORAGE_KEY, readPersistedCurrentUser } from './current-user-storage';

describe('readPersistedCurrentUser', () => {
  const session = new CurrentUser(
    'Test User',
    'alice',
    'access-token',
    Date.now() + 60_000,
    'refresh-token',
    Date.now() + 600_000,
    [],
  );

  afterEach(() => {
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  });

  it('reads the session the store persisted', () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(session));

    expect(readPersistedCurrentUser()).toEqual(JSON.parse(JSON.stringify(session)));
  });

  it('returns null when nothing has been persisted', () => {
    expect(readPersistedCurrentUser()).toBeNull();
  });

  it('returns null for the empty state a logout leaves behind', () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, '{}');

    expect(readPersistedCurrentUser()).toBeNull();
  });

  it('returns null instead of throwing when the stored state is unreadable', () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, 'not json');

    expect(readPersistedCurrentUser()).toBeNull();
  });
});
