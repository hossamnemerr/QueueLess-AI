import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

// Turns any failed API call into an Error with a message that is safe to show in the UI.
// (HttpClient already sends object bodies as JSON, so no headers need to be added here.)
export const apiErrorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      // FastAPI sends `detail` as a string for our own errors (400) but as a list for
      // request-validation errors (422), so only a string can be shown as-is.
      const detail: unknown = err.error?.detail;
      const isLocalhost =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const offlineMessage = isLocalhost
        ? 'ML API is offline. Run "uvicorn ai:app --reload" inside the AI folder to get live predictions.'
        : 'ML API is offline. Live predictions are unavailable right now.';
      const message =
        typeof detail === 'string'
          ? detail
          : err.status === 0
            ? offlineMessage
            : `Request failed (${err.status}).`;
      return throwError(() => new Error(message));
    })
  );
