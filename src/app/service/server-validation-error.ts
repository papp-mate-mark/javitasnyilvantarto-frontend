import { HttpErrorResponse } from '@angular/common/http';
import { catchError, OperatorFunction, throwError } from 'rxjs';
import { ErrorTypes } from '../model/enums/error-types';
import { ValidationErrorResponse } from '../model/validation-error-response';
import { ValidationFieldError } from '../model/validation-field-error';

/**
 * Maps API validation errors into the validation store.
 * Kept separate from the generic form validation helpers because the error
 * response shape is specific to this application's API.
 */
export function validateOnServerError<T>(store: {
  setValidationErrors: (validationMap: ValidationFieldError[]) => void;
}): OperatorFunction<T, T> {
  return catchError((err: HttpErrorResponse) => {
    if (
      err.status === 400 &&
      err.error &&
      err.error.errorType &&
      err.error.errorType === ErrorTypes.VALIDATION_ERROR &&
      err.error.errorKey === 'error.validation.failed'
    ) {
      const validationErrorResponse = err.error as ValidationErrorResponse;
      store.setValidationErrors(validationErrorResponse.fieldErrors);
    }

    return throwError(() => err);
  });
}
