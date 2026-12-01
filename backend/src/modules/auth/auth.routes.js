import express from 'express';
import { authenticate } from '../../shared/middleware/authenticate.js';
import {
  loginLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registerLimiter,
} from '../../shared/middleware/rateLimiter.js';
import { validate } from '../../shared/middleware/validate.js';
import {
  handleChangePassword,
  handleCitizenLogin,
  handleCitizenRegister,
  handleForgotPassword,
  handleGetMe,
  handleLogout,
  handleLogoutAll,
  handleRefresh,
  handleResetPassword,
  handleStaffLogin,
  handleUpdatePreferences,
} from './auth.controller.js';
import {
  changePasswordSchema,
  citizenLoginSchema,
  citizenRegisterSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  staffLoginSchema,
  updatePreferencesSchema,
} from './auth.validators.js';

const router = express.Router();

router.post(
  '/citizen/register',
  registerLimiter,
  validate({ body: citizenRegisterSchema }),
  handleCitizenRegister
);

router.post(
  '/citizen/login',
  loginLimiter,
  validate({ body: citizenLoginSchema }),
  handleCitizenLogin
);

router.post(
  '/staff/login',
  loginLimiter,
  validate({ body: staffLoginSchema }),
  handleStaffLogin
);

router.post('/refresh', refreshLimiter, handleRefresh);
router.post('/logout', handleLogout);
router.post('/logout-all', authenticate(), handleLogoutAll);
router.get('/me', authenticate(), handleGetMe);
router.patch(
  '/me/preferences',
  authenticate(),
  validate({ body: updatePreferencesSchema }),
  handleUpdatePreferences
);
router.post(
  '/password/change',
  authenticate(),
  validate({ body: changePasswordSchema }),
  handleChangePassword
);
router.post(
  '/password/forgot',
  passwordResetLimiter,
  validate({ body: forgotPasswordSchema }),
  handleForgotPassword
);
router.post(
  '/password/reset',
  passwordResetLimiter,
  validate({ body: resetPasswordSchema }),
  handleResetPassword
);

export const authRoutes = router;
