import mongoose from 'mongoose';
import {
  ACCOUNT_TYPES,
  IDENTITY_VERIFICATION_STATUS,
  LANGUAGES,
  THEMES,
} from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const userSchema = new mongoose.Schema({
  personId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Person',
    required: true,
  },
  accountType: {
    type: String,
    enum: Object.values(ACCOUNT_TYPES),
    required: true,
    immutable: true,
  },
  username: {
    type: String,
    trim: true,
    lowercase: true,
    minlength: 4,
    maxlength: 30,
    match: /^[a-z0-9._]+$/,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 120,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  roles: {
    type: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Role',
      },
    ],
    default: [],
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  identityVerification: {
    status: {
      type: String,
      enum: Object.values(IDENTITY_VERIFICATION_STATUS),
      default: IDENTITY_VERIFICATION_STATUS.UNVERIFIED,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    method: {
      type: String,
      default: null,
    },
  },
  emailVerifiedAt: {
    type: Date,
    default: null,
  },
  security: {
    failedLoginCount: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    tokenVersion: { type: Number, default: 1 },
    lastLoginAt: { type: Date, default: null },
    mustChangePassword: { type: Boolean, default: false },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpiresAt: { type: Date, default: null, select: false },
  },
  preferences: {
    language: {
      type: String,
      enum: Object.values(LANGUAGES),
      default: LANGUAGES.AR,
    },
    theme: {
      type: String,
      enum: Object.values(THEMES),
      default: THEMES.LIGHT,
    },
  },
  isArchived: {
    type: Boolean,
    default: false,
  },
});

userSchema.plugin(auditPlugin);

// Each person may have at most one citizen account and one staff account
userSchema.index({ personId: 1, accountType: 1 }, { unique: true });

// Usernames are unique among staff accounts
userSchema.index(
  { username: 1 },
  {
    unique: true,
    partialFilterExpression: { accountType: ACCOUNT_TYPES.STAFF },
  }
);

// Emails are unique among citizen accounts
userSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { accountType: ACCOUNT_TYPES.CITIZEN },
  }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
