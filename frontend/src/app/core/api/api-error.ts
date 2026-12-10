import { HttpErrorResponse } from '@angular/common/http';

export interface ApiIssue {
  path: string;
  message: string;
}

export interface ApiError {
  message: string;
  issues: ApiIssue[];
}

/** Normalizes API errors: `{ error, issues? }` from the backend, or a network failure. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return { message: 'Cannot reach the server.', issues: [] };
    const body = err.error as { error?: string; issues?: ApiIssue[] } | null;
    return { message: body?.error ?? err.message, issues: body?.issues ?? [] };
  }
  return { message: 'Something went wrong.', issues: [] };
}
