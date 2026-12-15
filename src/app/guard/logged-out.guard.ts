import { CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { hasActiveRefreshToken, selectCurrentUser } from '../state/current-user.selector';
import { inject } from '@angular/core';

export const loggedOutGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);

  if (hasActiveRefreshToken(store.selectSignal(selectCurrentUser)())) {
    return router.createUrlTree([]);
  }

  return true;
};
