import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { signalStore, withState } from '@ngrx/signals';
import { ValidationFeedback } from '../components/validation-feedback/validation-feedback';
import ValidationErrorTranslator from '../helper/validation-error-translator';
import { ValidationFieldError } from '../model/validation-field-error';
import {
  createInitialValidationState,
  VALIDATION_MESSAGE_TRANSLATOR,
  validationErrorValidator,
  withValidationOperations,
} from './form-validation';

const TestValidationStore = signalStore(
  { providedIn: 'root' },
  withState(createInitialValidationState<ValidationFieldError>()),
  withValidationOperations<ValidationFieldError>(),
);

@Component({
  selector: 'app-test-validation-form',
  imports: [ReactiveFormsModule, ValidationFeedback],
  template: `
    <form [formGroup]="parentGroup">
      <div id="name-field">
        <input id="name" formControlName="nameControl" />
        <app-validation-feedback [parentGroup]="parentGroup" controlName="nameControl" />
      </div>
      <div id="note-field">
        <input id="note" formControlName="noteControl" />
        <app-validation-feedback [parentGroup]="parentGroup" controlName="noteControl" />
      </div>
      <div formArrayName="jobs">
        <div [formGroupName]="0" id="object-field">
          <input id="object" formControlName="objectControl" />
          <app-validation-feedback [parentGroup]="jobGroup" controlName="objectControl" />
        </div>
      </div>
      <button id="submit" type="button" (click)="submit()">Submit</button>
    </form>
  `,
})
class TestValidationForm {
  readonly store = inject(TestValidationStore);

  readonly jobGroup = new FormGroup({
    objectControl: new FormControl('', {
      nonNullable: true,
      validators: [validationErrorValidator(this.store, 'objectname')],
    }),
  });

  readonly parentGroup = new FormGroup({
    nameControl: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, validationErrorValidator(this.store, 'name')],
    }),
    noteControl: new FormControl('', {
      nonNullable: true,
      validators: [validationErrorValidator(this.store, 'note')],
    }),
    jobs: new FormArray([this.jobGroup]),
  });

  submitCount = 0;

  submit() {
    if (!this.parentGroup.valid) {
      this.parentGroup.markAllAsDirty();
      this.parentGroup.markAllAsTouched();

      return;
    }

    this.submitCount++;
  }
}

describe('Form validation handling', () => {
  let fixture: ComponentFixture<TestValidationForm>;
  let host: TestValidationForm;
  let nameInput: HTMLInputElement;
  let noteInput: HTMLInputElement;
  let objectInput: HTMLInputElement;
  let submitButton: HTMLButtonElement;

  const fieldErrors = (fieldId: string): string[] =>
    Array.from(
      fixture.nativeElement.querySelectorAll(`#${fieldId}-field app-validation-feedback p`),
    ).map((element) => (element as HTMLElement).textContent?.trim() ?? '');

  const flush = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const setInputValue = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await flush();
  };

  const blurInput = async (input: HTMLInputElement) => {
    input.dispatchEvent(new Event('blur'));
    await flush();
  };

  const clickSubmit = async () => {
    submitButton.click();
    await flush();
  };

  const makeClientValid = async () => {
    host.parentGroup.controls.nameControl.setValue('Alice');
    await flush();
  };

  const setServerErrors = async (...errors: ValidationFieldError[]) => {
    host.store.setValidationErrors(errors);
    await flush();
  };

  const isFieldMarkedInvalid = (input: HTMLInputElement): boolean =>
    input.classList.contains('ng-invalid') && input.classList.contains('ng-dirty');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestValidationForm],
      providers: [
        {
          provide: VALIDATION_MESSAGE_TRANSLATOR,
          useValue: (messageKey: string) =>
            ValidationErrorTranslator.translateValidationErrorCode(messageKey),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestValidationForm);
    host = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    nameInput = fixture.nativeElement.querySelector('#name');
    noteInput = fixture.nativeElement.querySelector('#note');
    objectInput = fixture.nativeElement.querySelector('#object');
    submitButton = fixture.nativeElement.querySelector('#submit');
  });

  it('does not show client validation errors while a field is untouched', () => {
    expect(host.parentGroup.valid).toBeFalse();
    expect(host.parentGroup.controls.nameControl.touched).toBeFalse();
    expect(isFieldMarkedInvalid(nameInput)).toBeFalse();
    expect(fieldErrors('name')).toEqual([]);
  });

  it('shows errors and marks invalid once a field is dirty even before blur', async () => {
    const nameControl = host.parentGroup.controls.nameControl;

    await setInputValue(nameInput, 'a');
    await setInputValue(nameInput, '');

    expect(nameControl.dirty).toBeTrue();
    expect(nameControl.touched).toBeFalse();
    expect(nameControl.valid).toBeFalse();
    expect(isFieldMarkedInvalid(nameInput)).toBeTrue();
    expect(fieldErrors('name')).toContain('This field is required.');
  });

  it('does not show errors or mark invalid when a pristine field is only blurred', async () => {
    await blurInput(nameInput);

    expect(host.parentGroup.controls.nameControl.touched).toBeTrue();
    expect(host.parentGroup.controls.nameControl.dirty).toBeFalse();
    expect(isFieldMarkedInvalid(nameInput)).toBeFalse();
    expect(fieldErrors('name')).toEqual([]);
  });

  it('keeps showing live errors on a dirty field as the value changes', async () => {
    await setInputValue(nameInput, 'a');
    await setInputValue(nameInput, '');
    expect(fieldErrors('name')).toContain('This field is required.');

    await setInputValue(nameInput, 'Alice');
    expect(fieldErrors('name')).toEqual([]);
    expect(isFieldMarkedInvalid(nameInput)).toBeFalse();

    await setInputValue(nameInput, '');
    expect(fieldErrors('name')).toContain('This field is required.');
    expect(isFieldMarkedInvalid(nameInput)).toBeTrue();
  });

  it('does not submit an invalid form and marks all fields dirty to show their errors', async () => {
    await clickSubmit();

    expect(host.submitCount).toBe(0);
    expect(host.parentGroup.controls.nameControl.touched).toBeTrue();
    expect(host.parentGroup.controls.nameControl.dirty).toBeTrue();
    expect(isFieldMarkedInvalid(nameInput)).toBeTrue();
    expect(fieldErrors('name')).toContain('This field is required.');
  });

  it('submits a valid form', async () => {
    await makeClientValid();
    await clickSubmit();

    expect(host.submitCount).toBe(1);
    expect(host.parentGroup.valid).toBeTrue();
  });

  it('marks an untouched field dirty and touched and shows the error when a server error arrives', async () => {
    await makeClientValid();
    const noteControl = host.parentGroup.controls.noteControl;

    expect(noteControl.touched).toBeFalse();
    expect(noteControl.dirty).toBeFalse();
    expect(host.parentGroup.valid).toBeTrue();

    await setServerErrors(
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    expect(noteControl.touched).toBeTrue();
    expect(noteControl.dirty).toBeTrue();
    expect(noteControl.invalid).toBeTrue();
    expect(isFieldMarkedInvalid(noteInput)).toBeTrue();
    expect(host.parentGroup.valid).toBeFalse();
    expect(fieldErrors('note')).toContain('The email address is not valid.');
  });

  it('blocks submission when only a server validation error remains', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    await clickSubmit();

    expect(host.submitCount).toBe(0);
    expect(host.parentGroup.valid).toBeFalse();
    expect(fieldErrors('note')).toContain('The email address is not valid.');
  });

  it('clears a field server error when that field changes and allows submitting again', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    await setInputValue(noteInput, 'fixed@example.com');

    expect(host.store.validationMessages()).toEqual([]);
    expect(host.parentGroup.controls.noteControl.valid).toBeTrue();
    expect(host.parentGroup.valid).toBeTrue();
    expect(fieldErrors('note')).toEqual([]);

    await clickSubmit();

    expect(host.submitCount).toBe(1);
  });

  it('clears only the edited field server error when multiple fields have server errors', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('name', 'validation.username.already.exists', 'exists'),
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    await setInputValue(noteInput, 'fixed@example.com');

    expect(host.store.validationMessages().map((error) => error.fieldName)).toEqual(['name']);
    expect(host.parentGroup.controls.noteControl.valid).toBeTrue();
    expect(host.parentGroup.controls.nameControl.invalid).toBeTrue();
    expect(fieldErrors('note')).toEqual([]);
    expect(fieldErrors('name')).toContain('Username already exists.');
    expect(host.parentGroup.valid).toBeFalse();

    await clickSubmit();
    expect(host.submitCount).toBe(0);

    await setInputValue(nameInput, 'Alice2');
    expect(host.store.validationMessages()).toEqual([]);
    expect(host.parentGroup.valid).toBeTrue();
    expect(fieldErrors('name')).toEqual([]);

    await clickSubmit();
    expect(host.submitCount).toBe(1);
  });

  it('replaces a cleared server error with the current client validation error', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('name', 'validation.username.already.exists', 'exists'),
    );

    await setInputValue(nameInput, '');

    const nameControl = host.parentGroup.controls.nameControl;

    expect(host.store.validationMessages()).toEqual([]);
    expect(nameControl.errors?.['required']).toBeTruthy();
    expect(nameControl.errors?.['validationMessages']).toBeUndefined();
    expect(fieldErrors('name')).toContain('This field is required.');
    expect(fieldErrors('name')).not.toContain('Username already exists.');
  });

  it('does not clear a field server error when another field changes', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    await setInputValue(nameInput, 'Bob');

    expect(host.store.validationMessages().length).toBe(1);
    expect(host.parentGroup.controls.noteControl.invalid).toBeTrue();
    expect(fieldErrors('note')).toContain('The email address is not valid.');
    expect(host.parentGroup.valid).toBeFalse();
  });

  it('resolves nested FormArray field paths for server errors and clearing them', async () => {
    await makeClientValid();
    const objectControl = host.jobGroup.controls.objectControl;

    await setServerErrors(
      new ValidationFieldError('jobs[0].objectname', 'validation.email.invalid', 'invalid'),
    );

    expect(objectControl.touched).toBeTrue();
    expect(objectControl.invalid).toBeTrue();
    expect(host.parentGroup.valid).toBeFalse();
    expect(fieldErrors('object')).toContain('The email address is not valid.');

    await setInputValue(objectInput, 'Fridge');

    expect(host.store.validationMessages()).toEqual([]);
    expect(objectControl.valid).toBeTrue();
    expect(host.parentGroup.valid).toBeTrue();
    expect(fieldErrors('object')).toEqual([]);
  });

  it('clears server errors and validity when the validation store is cleared', async () => {
    await makeClientValid();
    await setServerErrors(
      new ValidationFieldError('note', 'validation.email.invalid', 'invalid'),
    );

    expect(host.parentGroup.valid).toBeFalse();
    expect(fieldErrors('note')).toContain('The email address is not valid.');

    host.store.clearValidationErrors();
    await flush();

    expect(host.parentGroup.valid).toBeTrue();
    expect(fieldErrors('note')).toEqual([]);
  });

  it('hides validation messages when the form is reset', async () => {
    await setInputValue(nameInput, 'a');
    await setInputValue(nameInput, '');
    expect(fieldErrors('name')).toContain('This field is required.');

    host.parentGroup.reset();
    await flush();

    expect(host.parentGroup.controls.nameControl.touched).toBeFalse();
    expect(host.parentGroup.controls.nameControl.dirty).toBeFalse();
    expect(isFieldMarkedInvalid(nameInput)).toBeFalse();
    expect(fieldErrors('name')).toEqual([]);
  });

  it('does not show errors for programmatic value changes on an untouched field', async () => {
    host.parentGroup.controls.nameControl.setValue('a');
    host.parentGroup.controls.nameControl.setValue('');
    await flush();

    expect(host.parentGroup.controls.nameControl.touched).toBeFalse();
    expect(isFieldMarkedInvalid(nameInput)).toBeFalse();
    expect(fieldErrors('name')).toEqual([]);
  });
});
