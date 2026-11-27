import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const cloned = req.clone({
    setHeaders: { 'Content-Type': 'application/json' },
  });

  return next(cloned).pipe(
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
