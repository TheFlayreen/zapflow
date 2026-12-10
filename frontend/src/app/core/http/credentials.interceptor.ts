import type { HttpInterceptorFn } from '@angular/common/http';

/**
 * The API authenticates with an httpOnly session cookie, so every request to
 * our own /api must send cookies. Requests are same-origin in dev thanks to
 * proxy.conf.json, which keeps CORS out of the local setup.
 */
export const credentialsInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith('/api') ? next(req.clone({ withCredentials: true })) : next(req);
