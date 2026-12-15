import {
  ApplicationConfig,
  importProvidersFrom,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import Aura from '@primeuix/themes/aura';

import { routes } from './app.routes';
import { HttpClientModule, provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideStore } from '@ngrx/store';
import { currentUserReducer } from './state/current-user.reducer';
import { DatePipe } from '@angular/common';
import { requestInterceptor } from './interceptor/reqest-interceptor-interceptor';
import { ConfirmationService, MessageService } from 'primeng/api';
import { userPreferencesReducer } from './state/user-preferences.reducer';
import { metaReducers } from './state/persistence';
import { SessionSyncService } from './service/session-sync.service';
import { VALIDATION_MESSAGE_TRANSLATOR } from './service/form-validation';
import ValidationErrorTranslator from './helper/validation-error-translator';

export const appConfig: ApplicationConfig = {
  providers: [
    {
      provide: VALIDATION_MESSAGE_TRANSLATOR,
      useValue: (messageKey: string) =>
        ValidationErrorTranslator.translateValidationErrorCode(messageKey),
    },
    MessageService,
    DatePipe,
    ConfirmationService,
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => {
      inject(SessionSyncService);
    }),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(withInterceptors([requestInterceptor])),
    provideRouter(routes),
    provideAnimationsAsync(),
    importProvidersFrom(HttpClientModule),
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: '.my-app-dark',
        },
      },
    }),
    provideStore(
      { currentUser: currentUserReducer, userPreferences: userPreferencesReducer },
      { metaReducers },
    ),
  ],
};
