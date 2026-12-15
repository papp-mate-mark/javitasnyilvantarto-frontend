import { Component, effect, inject, input, InputSignal, signal } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import { VALIDATION_MESSAGE_TRANSLATOR } from '../../service/form-validation';

@Component({
  selector: 'app-validation-feedback',
  imports: [],
  templateUrl: './validation-feedback.html',
  styleUrl: './validation-feedback.scss',
})
export class ValidationFeedback {
  /**
   * The parent form group containing the control.
   */
  readonly parentGroup: InputSignal<FormGroup> = input.required();
  /**
   * The name of the control to validate.
   */
  readonly controlName: InputSignal<string> = input.required();

  protected readonly errorMessages = signal<string[] | undefined>(undefined);
  private readonly translateMessage = inject(VALIDATION_MESSAGE_TRANSLATOR);

  constructor() {
    effect((onCleanup) => {
      const control = this.parentGroup().get(this.controlName());

      if (!control) {
        this.errorMessages.set(undefined);

        return;
      }

      const refresh = () => this.updateErrorMessages(control);
      const subscription = control.events.subscribe(refresh);

      refresh();
      onCleanup(() => subscription.unsubscribe());
    });
  }

  protected updateErrorMessages(control: AbstractControl): void {
    if (!control.invalid || !control.dirty) {
      this.errorMessages.set(undefined);

      return;
    }

    const errors = control.errors;

    if (!errors) {
      this.errorMessages.set(undefined);

      return;
    }

    if (errors['required']) {
      this.errorMessages.set([
        $localize`:@@validationFeedback.requiredField:This field is required.`,
      ]);

      return;
    }

    if (errors['validationMessages']) {
      this.errorMessages.set(
        (errors['validationMessages'] as string[]).map((key) => this.translateMessage(key)),
      );

      return;
    }

    this.errorMessages.set(undefined);
  }
}
