import mongoose from 'mongoose';
import { EGYPTIAN_GOVERNORATES, GENDERS } from '../../config/constants.js';
import { auditPlugin } from '../../shared/database/auditPlugin.js';

const personSchema = new mongoose.Schema({
  personNumber: {
    type: Number,
    required: true,
  },
  nationalId: {
    type: String,
    required: true,
    trim: true,
    match: /^\d{14}$/,
  },
  name: {
    first: { type: String, required: true, trim: true, maxlength: 50 },
    second: { type: String, required: true, trim: true, maxlength: 50 },
    third: { type: String, required: true, trim: true, maxlength: 50 },
    last: { type: String, required: true, trim: true, maxlength: 50 },
  },
  nameEn: {
    first: { type: String, trim: true, maxlength: 50 },
    second: { type: String, trim: true, maxlength: 50 },
    third: { type: String, trim: true, maxlength: 50 },
    last: { type: String, trim: true, maxlength: 50 },
  },
  // Derived normalized full name for Arabic & English search
  searchName: {
    type: String,
    required: true,
    trim: true,
  },
  dateOfBirth: {
    type: Date,
    required: true,
  },
  gender: {
    type: String,
    enum: Object.values(GENDERS),
    required: true,
  },
  address: {
    governorateCode: {
      type: String,
      required: true,
      enum: Object.keys(EGYPTIAN_GOVERNORATES),
    },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    line: { type: String, required: true, trim: true, maxlength: 300 },
  },
  phone: {
    type: String,
    required: true,
    trim: true,
    match: /^\+201[0125]\d{8}$/,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 120,
  },
  nationalityCountryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Country',
    required: true,
  },
  photoFileId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'File',
    default: null,
  },
  isArchived: {
    type: Boolean,
    default: false,
  },
});

personSchema.plugin(auditPlugin);

personSchema.index({ nationalId: 1 }, { unique: true });
personSchema.index({ personNumber: 1 }, { unique: true });
personSchema.index({ phone: 1 });
personSchema.index({ searchName: 1 });
personSchema.index({ email: 1 }, { sparse: true });

export const Person = mongoose.models.Person || mongoose.model('Person', personSchema);
