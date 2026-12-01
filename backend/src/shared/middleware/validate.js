import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Unknown properties are stripped automatically by Zod object schemas.
 */
export function validate({ body, query, params }) {
  return (req, _res, next) => {
    const details = [];

    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) {
        details.push(...formatZodIssues(result.error.issues, 'params'));
      } else {
        req.params = result.data;
      }
    }

    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) {
        details.push(...formatZodIssues(result.error.issues, 'query'));
      } else {
        req.query = result.data;
      }
    }

    if (body) {
      const result = body.safeParse(req.body);
      if (!result.success) {
        details.push(...formatZodIssues(result.error.issues, 'body'));
      } else {
        req.body = result.data;
      }
    }

    if (details.length > 0) {
      return next(
        new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Request validation failed', details)
      );
    }

    return next();
  };
}

function formatZodIssues(issues, source) {
  return issues.map((issue) => ({
    source,
    field: issue.path.join('.'),
    code: issue.message || issue.code,
  }));
}
