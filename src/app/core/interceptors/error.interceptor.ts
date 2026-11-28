import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  // HttpClient serializes object bodies as JSON itself; only set the header when a body exists.
  // Adding it to GET requests would trigger an unnecessary CORS preflight.
  const hasBody = req.body !== null && req.body !== undefined;
  const request = hasBody
    ? req.clone({ setHeaders: { 'Content-Type': 'application/json' } })
    : req;

  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      const msg =
        err.error?.detail ||
        (err.status === 0
          ? 'ML API is offline. Run "uvicorn ai:app --reload" inside the AI folder to get live predictions.'
          : `Request failed (${err.status}).`);
      return throwError(() => new Error(msg));
    })
  );
};
