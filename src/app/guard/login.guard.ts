import { CanActivateFn } from '@angular/router';
import { inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { AuthenticationService } from '../service/authentication.service';
import { hasActiveRefreshToken, selectCurrentUser } from '../state/current-user.selector';

export const loginGuard: CanActivateFn = () => {
  const store = inject(Store);
  const authService = inject(AuthenticationService);
  const currentUser = store.selectSignal(selectCurrentUser);

  if (hasActiveRefreshToken(currentUser())) {
    return true;
  }

  authService.clearTokenAndRedirect();

  return false;
};
