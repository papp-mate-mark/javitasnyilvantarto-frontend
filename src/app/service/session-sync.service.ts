import { inject, Injectable, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  CURRENT_USER_STORAGE_KEY,
  readPersistedCurrentUser,
} from '../helper/current-user-storage';
import { PageTitle } from '../model/enums/PageTitle';
import { CurrentUserApiActions } from '../state/current-user.actions';

/**
 * Syncs the session across tabs: adopts rotations made elsewhere and signs this tab out when
 * another tab clears the session.
 */
@Injectable({ providedIn: 'root' })
export class SessionSyncService implements OnDestroy {
  private readonly store = inject(Store);
  private readonly router = inject(Router);

  constructor() {
    window.addEventListener('storage', this.synchronise);
  }

  ngOnDestroy() {
    window.removeEventListener('storage', this.synchronise);
  }

  private readonly synchronise = (event: StorageEvent) => {
    // Ignore other persisted keys such as user preferences.
    if (event.storageArea !== window.localStorage || event.key !== CURRENT_USER_STORAGE_KEY) {
      return;
    }

    const currentUser = readPersistedCurrentUser();

    if (!currentUser) {
      this.store.dispatch(CurrentUserApiActions.unsetCurrentUser());
      this.router.navigate([PageTitle.LOGIN]);

      return;
    }

    this.store.dispatch(CurrentUserApiActions.synchronizedCurrentUser({ currentUser }));
  };
}
