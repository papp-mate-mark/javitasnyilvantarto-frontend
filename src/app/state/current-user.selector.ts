import { createFeatureSelector, createSelector } from '@ngrx/store';
import CurrentUser from '../model/current-user';
import { UserAuthorites } from '../model/user-autorities';

export const selectCurrentUser = createFeatureSelector<CurrentUser>('currentUser');

// These depend on the clock, so they must not be memoised with createSelector; the initial
// state is an empty object, so every field is checked.
export const hasValidAccessToken = (currentUser: CurrentUser | undefined): boolean =>
  !!currentUser?.accessToken && Date.now() < currentUser.accessTokenExpiration;

export const hasActiveRefreshToken = (currentUser: CurrentUser | undefined): boolean =>
  !!currentUser?.refreshToken && Date.now() < currentUser.refreshTokenExpiration;

export const selectUserAuthorities = createSelector(
  selectCurrentUser,
  (currentUser: CurrentUser) => {
    return currentUser.authorities ?? [];
  }
);

export const hasAuthority = (authority: UserAuthorites) =>
  createSelector(selectUserAuthorities, (authorities: UserAuthorites[] | undefined) => {
    return authorities?.includes(authority) ?? false;
  });
