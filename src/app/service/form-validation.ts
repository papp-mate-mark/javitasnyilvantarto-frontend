import {
  AbstractControl,
  FormArray,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { withMethods, patchState, signalStoreFeature } from '@ngrx/signals';
import {
  DestroyRef,
  effect,
  inject,
  InjectionToken,
  Injector,
  runInInjectionContext,
  Signal,
} from '@angular/core';
import { cloneDeep, isEqual } from 'lodash';

export interface ServerValidationError {
  fieldName: string;
  messageKey: string;
}

export interface ValidationState<T extends ServerValidationError = ServerValidationError> {
  validationMessages: T[];
}

export const initialValidationState: ValidationState = {
  validationMessages: [],
};

export function createInitialValidationState<
  T extends ServerValidationError = ServerValidationError,
>(): ValidationState<T> {
  return { validationMessages: [] };
}

export interface ValidationErrorStore<T extends ServerValidationError = ServerValidationError> {
  validationMessages: Signal<T[]>;
  clearFieldValidationErrors(fieldName: string): void;
}

export type ValidationMessageTranslator = (messageKey: string) => string;

export const VALIDATION_MESSAGE_TRANSLATOR = new InjectionToken<ValidationMessageTranslator>(
  'VALIDATION_MESSAGE_TRANSLATOR',
  {
    providedIn: 'root',
    factory: () => (messageKey: string) => messageKey,
  },
);

/**
 * Resolves the server side field path of a control.
 *
 * When `fieldName` is given, the control's immediate parent is treated as the
 * group owning the field, so only the ancestors above it add path segments.
 */
export function resolveFieldPath(control: AbstractControl, fieldName?: string): string {
  let previousControl: AbstractControl | undefined = control;
  let parent = control.parent;

  if (fieldName !== undefined) {
    previousControl = control.parent ?? control;
    parent = control.parent?.parent ?? null;
  }

  let prefix = '';

  while (parent) {
    if (parent instanceof FormArray) {
      const index = parent.controls.indexOf(previousControl!);

      if (index !== -1) {
        prefix = `[${index}].${prefix}`;
      }
    } else if (parent instanceof FormGroup) {
      const entry = Object.entries(parent.controls).find(([, value]) => value === previousControl);

      if (entry) {
        prefix = entry[0] + (previousControl instanceof FormGroup ? '.' : '') + prefix;
      }
    }

    previousControl = parent;
    parent = parent.parent;
  }

  return prefix + (fieldName ?? '');
}

function serverMessagesForField<T extends ServerValidationError>(
  messages: T[],
  fieldPath: string,
): string[] {
  return messages
    .filter((message) => message.fieldName === fieldPath)
    .map((message) => message.messageKey);
}

/**
 * Validator that mirrors server side validation errors from a validation store.
 *
 * It keeps the control in sync with the store automatically:
 * - when a server error appears for the control, the control is revalidated and
 *   marked touched so the error is shown even if the user never interacted with it;
 * - when the control's value changes, only that field's server errors are cleared.
 *
 * Must be called in an injection context so its reactive bindings are cleaned up
 * together with the component that owns the form.
 */
export function validationErrorValidator<T extends ServerValidationError>(
  store: ValidationErrorStore<T>,
  fieldName?: string,
): ValidatorFn {
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);

  let boundControl: AbstractControl | null = null;
  let previousValue: unknown;

  const validator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    if (!boundControl) {
      boundControl = control;
      bindControl(control);
    }

    const fieldPath = resolveFieldPath(control, fieldName);
    const fieldErrors = serverMessagesForField(store.validationMessages(), fieldPath);

    return fieldErrors.length > 0 ? { validationMessages: fieldErrors } : null;
  };

  function bindControl(control: AbstractControl): void {
    previousValue = cloneDeep(control.value);

    runInInjectionContext(injector, () => {
      effect(() => {
        const messages = store.validationMessages();
        const fieldPath = resolveFieldPath(control, fieldName);
        const hasServerErrors = messages.some((message) => message.fieldName === fieldPath);

        control.updateValueAndValidity({ emitEvent: true });

        if (hasServerErrors) {
          control.markAsDirty({ emitEvent: true });
          control.markAsTouched({ emitEvent: true });
        }
      });
    });

    const valueChangesSubscription = control.valueChanges.subscribe((value) => {
      if (isEqual(value, previousValue)) {
        return;
      }

      previousValue = cloneDeep(value);
      const fieldPath = resolveFieldPath(control, fieldName);

      if (store.validationMessages().some((message) => message.fieldName === fieldPath)) {
        store.clearFieldValidationErrors(fieldPath);
        control.updateValueAndValidity({ emitEvent: true });
      }
    });

    destroyRef.onDestroy(() => valueChangesSubscription.unsubscribe());
  }

  return validator;
}

export function withValidationOperations<T extends ServerValidationError = ServerValidationError>() {
  return signalStoreFeature(
    withMethods((store) => ({
      clearValidationErrors(): void {
        patchState(store, { validationMessages: [] as T[] });
      },
      clearFieldValidationErrors(fieldName: string): void {
        patchState(store, (state: ValidationState<T>) => ({
          validationMessages: state.validationMessages.filter(
            (validationMessage) => validationMessage.fieldName !== fieldName,
          ),
        }));
      },
      setValidationErrors(validationMap: T[]): void {
        patchState(store, { validationMessages: validationMap });
      },
    })),
  );
}
