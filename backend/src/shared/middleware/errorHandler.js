import { ZodError } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../errors/AppError.js';
import { ERROR_CODES } from '../errors/errorCodes.js';

const DUPLICATE_INDEX_CODE_MAP = {
  nationalId: ERROR_CODES.NATIONAL_ID_EXISTS,
  personId_1_accountType_1: ERROR_CODES.NATIONAL_ID_ACCOUNT_EXISTS,
  username: ERROR_CODES.USERNAME_EXISTS,
  email: ERROR_CODES.EMAIL_EXISTS,
  code: ERROR_CODES.ROLE_CODE_EXISTS,
  activeKey: ERROR_CODES.DUPLICATE_OPEN_APPLICATION,
  idempotencyKey: ERROR_CODES.IDEMPOTENCY_CONFLICT,
  applicationId_1_testTypeId_1_isOpen_1: ERROR_CODES.APPOINTMENT_ALREADY_OPEN,
  appointmentId: ERROR_CODES.APPOINTMENT_LOCKED,
  driverId_1_licenseClassId_1: ERROR_CODES.LICENSE_CLASS_ALREADY_HELD,
  licenseId: ERROR_CODES.LICENSE_DETAINED,
};

function mapDuplicateKeyError(err) {
  const keyPattern = err.keyPattern || {};
  const keys = Object.keys(keyPattern);
  const compoundKey = keys.join('_1_') + '_1';

  const mappedCode =
    DUPLICATE_INDEX_CODE_MAP[compoundKey] ||
    DUPLICATE_INDEX_CODE_MAP[keys[0]] ||
    ERROR_CODES.CONCURRENT_MODIFICATION;

  return new AppError(409, mappedCode, 'Resource already exists', [
    { field: keys.join(','), code: mappedCode },
  ]);
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: ERROR_CODES.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found`,
      requestId: req.requestId,
    },
  });
}

export function errorHandler(err, req, res, _next) {
  let normalized = err;

  if (err instanceof ZodError) {
    normalized = new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Validation failed',
      err.issues.map((issue) => ({ field: issue.path.join('.'), code: issue.message }))
    );
  } else if (err?.code === 11000) {
    normalized = mapDuplicateKeyError(err);
  } else if (err?.name === 'VersionError') {
    normalized = new AppError(
      409,
      ERROR_CODES.CONCURRENT_MODIFICATION,
      'The record was modified concurrently. Please refresh and try again.'
    );
  } else if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      normalized = new AppError(400, ERROR_CODES.FILE_TOO_LARGE, 'Uploaded file exceeds maximum size');
    } else {
      normalized = new AppError(400, ERROR_CODES.VALIDATION_ERROR, err.message);
    }
  } else if (err?.name === 'TokenExpiredError') {
    normalized = new AppError(401, ERROR_CODES.TOKEN_EXPIRED, 'Access token expired');
  } else if (err?.name === 'JsonWebTokenError') {
    normalized = new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid access token');
  }

  const isOperational = normalized instanceof AppError;
  const statusCode = isOperational ? normalized.statusCode : 500;
  const code = isOperational ? normalized.code : ERROR_CODES.INTERNAL_ERROR;

  if (!isOperational || statusCode >= 500) {
    logger.error(
      {
        err,
        requestId: req.requestId,
        method: req.method,
        url: req.originalUrl,
      },
      'Unhandled server error'
    );
  }

  const responseError = {
    code,
    message: isOperational ? normalized.message : 'An unexpected internal error occurred',
    requestId: req.requestId,
  };

  if (isOperational && normalized.details !== undefined) {
    responseError.details = normalized.details;
  }

  if (env.NODE_ENV === 'development' && !isOperational && err?.stack) {
    responseError.stack = err.stack;
  }

  res.status(statusCode).json({
    success: false,
    error: responseError,
  });
}
