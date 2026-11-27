import { CanDeactivateFn } from '@angular/router';

export interface HasUnsavedForm {
  hasUnsavedChanges: () => boolean;
}

export const unsavedBookingGuard: CanDeactivateFn<HasUnsavedForm> = (component) => {
  if (component.hasUnsavedChanges()) {
    return window.confirm('You started filling your queue details. Leave before joining?');
  }
  return true;
};
