import { env } from './env.js';

export const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (Postman/curl/same-origin) with no Origin header
    if (!origin) {
      return callback(null, true);
    }

    if (env.corsOriginsList.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Accept-Language',
    'Idempotency-Key',
    'X-Request-Id',
    'X-Requested-With',
  ],
  exposedHeaders: ['X-Request-Id'],
};
