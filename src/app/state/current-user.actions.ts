import { createActionGroup, emptyProps, props } from '@ngrx/store';
import CurrentUser from '../model/current-user';
import LoginResponse from '../model/login-response';

export const CurrentUserApiActions = createActionGroup({
  source: 'Current User API',
  events: {
    'Retrieved Current User': props<{ loginResponse: LoginResponse }>(),
    'Synchronized Current User': props<{ currentUser: CurrentUser }>(),
    'Unset Current User': emptyProps(),
  },
});
