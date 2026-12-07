// HTTP errors with safe, user-facing messages. Stack traces never leave the server.

export type FieldErrors = Record<string, string>;

export class HttpError extends Error {
  status: number;
  code: string;
  fields: FieldErrors | undefined;
  headers: Record<string, string> | undefined;
  constructor(status: number, code: string, message: string, fields?: FieldErrors, headers?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.headers = headers;
  }
}

export const badRequest = (message: string, fields?: FieldErrors) => new HttpError(400, 'bad_request', message, fields);
export const invalid = (fields: FieldErrors, message = 'Please fix the highlighted fields.') => new HttpError(400, 'validation', message, fields);
export const unauthorized = (message = 'Please sign in.') => new HttpError(401, 'unauthorized', message);
export const forbidden = (message = 'Not allowed.') => new HttpError(403, 'forbidden', message);
export const notFound = (message = 'Not found.') => new HttpError(404, 'not_found', message);
export const conflict = (message: string) => new HttpError(409, 'conflict', message);
export const tooLarge = (message = 'Request is too large.') => new HttpError(413, 'too_large', message);

export interface ErrorBody {
  error: { code: string; message: string; fields?: FieldErrors };
}

export function errorBody(err: HttpError): ErrorBody {
  return { error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) } };
}
