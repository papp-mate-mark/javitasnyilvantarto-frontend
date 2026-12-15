import { signalStore, withMethods, withState, patchState } from '@ngrx/signals';
import PageResponse from '../model/page-response';
import User from '../model/user';
import {
  createInitialValidationState,
  ValidationState,
  withValidationOperations,
} from '../service/form-validation';
import { ValidationFieldError } from '../model/validation-field-error';

interface UserState extends ValidationState<ValidationFieldError> {
  users: PageResponse<User>;
  usersLoading: boolean;
}

const initialState: UserState = {
  users: {} as PageResponse<User>,
  usersLoading: false,
  ...createInitialValidationState<ValidationFieldError>(),
};

export const UserStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withValidationOperations<ValidationFieldError>(),
  withMethods((store) => ({
    setUsers(users: PageResponse<User>) {
      patchState(store, { users });
    },
    setUsersLoading(usersLoading: boolean) {
      patchState(store, { usersLoading });
    },
  }))
);
