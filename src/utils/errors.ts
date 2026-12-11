import { HttpError, NetworkError } from '../api/client';

/** Turns a read failure (list or detail) into wording a courier can act on. */
export function readErrorMessage(error: unknown): string {
  if (error instanceof NetworkError) {
    return error.reason === 'timeout'
      ? 'The server is taking too long to answer. Check your signal and try again.'
      : 'No connection to Kerbwise. Check your signal and try again.';
  }
  if (error instanceof HttpError) {
    if (error.status === 401) return 'The app is not signed in to Kerbwise. Call the office.';
    if (error.status === 429 || error.status === 503) return 'Kerbwise is busy right now. Wait a moment and try again.';
    if (error.status >= 500) return 'Kerbwise had a problem. Try again in a moment.';
    return 'Kerbwise sent something the app did not understand. Try again, or call the office.';
  }
  return 'Something went wrong. Try again.';
}
