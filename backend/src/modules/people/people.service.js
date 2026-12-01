import {
  ACCOUNT_TYPES,
  FILE_PURPOSES,
  IDENTITY_VERIFICATION_STATUS,
  PERMISSIONS,
} from '../../config/constants.js';
import { getNextSequence } from '../../shared/database/counters.model.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { invalidateAuthCache } from '../../shared/middleware/authenticate.js';
import { removeStoredFile } from '../../shared/storage/localDisk.storage.js';
import { normalizeSearchName } from '../../shared/utils/arabicNormalize.js';
import { parseCalendarDateUtc } from '../../shared/utils/cairoClock.js';
import { isFourPartNameLatin } from '../../shared/validators/commonSchemas.js';
import { parseEgyptianNationalId } from '../../shared/validators/egyptianNationalId.js';
import { recordActivity } from '../audit/audit.service.js';
import { listPersonDocuments } from '../documents/documents.service.js';
import { FileRecord } from '../files/file.model.js';
import { storeUploadedFile } from '../files/files.service.js';
import { Country } from '../reference/country.model.js';
import { User } from '../users/user.model.js';
import { Person } from './person.model.js';

export function buildFullName(name) {
  if (!name) return '';
  return [name.first, name.second, name.third, name.last].filter(Boolean).join(' ');
}

export function maskNationalId(nationalId) {
  if (!nationalId || nationalId.length !== 14) return nationalId;
  return `${nationalId.slice(0, 7)}*****${nationalId.slice(12)}`;
}

export function maskPhone(phone) {
  if (!phone || phone.length < 7) return phone;
  return `${phone.slice(0, 6)}****${phone.slice(-3)}`;
}

export function formatPersonResponse(person, includeSensitive = false) {
  if (!person) return null;
  const nationality =
    person.nationalityCountryId && typeof person.nationalityCountryId === 'object'
      ? {
          id: String(person.nationalityCountryId._id),
          code: person.nationalityCountryId.code,
          name: person.nationalityCountryId.name,
        }
      : null;

  return {
    id: String(person._id),
    personNumber: person.personNumber,
    nationalId: includeSensitive ? person.nationalId : maskNationalId(person.nationalId),
    name: person.name,
    nameEn: person.nameEn || null,
    fullName: buildFullName(person.name),
    dateOfBirth: person.dateOfBirth ? new Date(person.dateOfBirth).toISOString().slice(0, 10) : null,
    gender: person.gender,
    address: person.address,
    phone: includeSensitive ? person.phone : maskPhone(person.phone),
    email: person.email || null,
    nationalityCountryId: nationality
      ? nationality.id
      : person.nationalityCountryId
      ? String(person.nationalityCountryId)
      : null,
    nationality,
    photoFileId: person.photoFileId ? String(person.photoFileId) : null,
    isArchived: Boolean(person.isArchived),
    createdAt: person.createdAt || null,
  };
}

export function assertNationalIdMatchesIdentity({ nationalId, dateOfBirth, gender }) {
  const parsed = parseEgyptianNationalId(nationalId);
  if (!parsed.valid) {
    throw new AppError(422, ERROR_CODES.NATIONAL_ID_INVALID, 'Invalid Egyptian National ID', [
      { field: 'nationalId', code: parsed.reasonCode },
    ]);
  }

  if (dateOfBirth !== parsed.dateOfBirth) {
    throw new AppError(
      422,
      ERROR_CODES.NATIONAL_ID_INVALID,
      'Date of birth does not match the Egyptian National ID',
      [{ field: 'dateOfBirth', code: 'DOB_MISMATCH_NID' }]
    );
  }

  if (gender !== parsed.gender) {
    throw new AppError(
      422,
      ERROR_CODES.NATIONAL_ID_INVALID,
      'Gender does not match the Egyptian National ID',
      [{ field: 'gender', code: 'GENDER_MISMATCH_NID' }]
    );
  }

  return parsed;
}

async function resolveNationalityCountryId(countryId, session = null) {
  if (countryId) {
    const exists = await Country.findById(countryId).session(session).lean();
    if (!exists) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid nationality country');
    }
    return exists._id;
  }

  const egypt = await Country.findOne({ code: 'EG' }).session(session).lean();
  if (!egypt) {
    throw new AppError(500, ERROR_CODES.INTERNAL_ERROR, 'Default Egypt country record missing');
  }
  return egypt._id;
}

export async function createPerson(input, actorUserId = null, session = null) {
  const parsedNid = assertNationalIdMatchesIdentity({
    nationalId: input.nationalId,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
  });

  const existing = await Person.findOne({ nationalId: parsedNid.normalized }).session(session).lean();
  if (existing) {
    throw new AppError(409, ERROR_CODES.NATIONAL_ID_EXISTS, 'National ID already registered');
  }

  const nationalityCountryId = await resolveNationalityCountryId(
    input.nationalityCountryId,
    session
  );
  const personNumber = await getNextSequence('person', session, 1001);

  const nameEn = input.nameEn || (isFourPartNameLatin(input.name) ? { ...input.name } : undefined);
  const fullNameCombined = [buildFullName(input.name), nameEn ? buildFullName(nameEn) : '']
    .filter(Boolean)
    .join(' ');

  const [created] = await Person.create(
    [
      {
        personNumber,
        nationalId: parsedNid.normalized,
        name: input.name,
        nameEn,
        searchName: normalizeSearchName(fullNameCombined),
        dateOfBirth: parseCalendarDateUtc(input.dateOfBirth),
        gender: input.gender,
        address: input.address,
        phone: input.phone,
        email: input.email || undefined,
        nationalityCountryId,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      },
    ],
    { session }
  );

  return created;
}

export async function lookupPersonByNationalId(nationalId, permissionsSet = new Set()) {
  const parsed = parseEgyptianNationalId(nationalId);
  if (!parsed.valid) {
    throw new AppError(422, ERROR_CODES.NATIONAL_ID_INVALID, 'Invalid Egyptian National ID', [
      { field: 'nationalId', code: parsed.reasonCode },
    ]);
  }

  const person = await Person.findOne({ nationalId: parsed.normalized, isArchived: false })
    .populate({ path: 'nationalityCountryId', select: '_id code name' })
    .lean();
  if (!person) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
  }

  const canViewSensitive = permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);
  return formatPersonResponse(person, canViewSensitive);
}

export async function getPersonDetails(personId, permissionsSet = new Set(), forceSensitive = false) {
  const person = await Person.findById(personId)
    .populate({ path: 'nationalityCountryId', select: '_id code name' })
    .lean();

  if (!person || person.isArchived) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
  }

  const includeSensitive =
    forceSensitive || permissionsSet.has(PERMISSIONS.PEOPLE_VIEW_SENSITIVE);

  const [accounts, documents] = await Promise.all([
    User.find({ personId: person._id, isArchived: false })
      .select('_id accountType username email isActive identityVerification')
      .lean(),
    listPersonDocuments(person._id),
  ]);

  const citizenAccount = accounts.find((a) => a.accountType === ACCOUNT_TYPES.CITIZEN) || null;
  const staffAccount = accounts.find((a) => a.accountType === ACCOUNT_TYPES.STAFF) || null;

  return {
    ...formatPersonResponse(person, includeSensitive),
    accounts: {
      citizen: citizenAccount
        ? {
            id: String(citizenAccount._id),
            email: citizenAccount.email,
            isActive: citizenAccount.isActive,
            identityVerification: citizenAccount.identityVerification,
          }
        : null,
      staff: staffAccount
        ? {
            id: String(staffAccount._id),
            username: staffAccount.username,
            isActive: staffAccount.isActive,
          }
        : null,
    },
    documents,
  };
}

export async function updatePersonContact(
  personId,
  input,
  actorUserId,
  actorAccountType,
  auditMeta,
  includeSensitive = true
) {
  return withTransaction(async (session) => {
    const person = await Person.findById(personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
    }

    const before = {
      phone: person.phone,
      email: person.email,
      address: person.address,
      nameEn: person.nameEn,
    };

    if (input.phone !== undefined) person.phone = input.phone;
    if (input.email !== undefined) person.email = input.email || undefined;
    if (input.address !== undefined) person.address = input.address;
    if (input.nameEn !== undefined) {
      person.nameEn = input.nameEn;
      const combined = [buildFullName(person.name), buildFullName(input.nameEn)]
        .filter(Boolean)
        .join(' ');
      person.searchName = normalizeSearchName(combined);
    }
    if (input.nationalityCountryId !== undefined) {
      person.nationalityCountryId = await resolveNationalityCountryId(
        input.nationalityCountryId,
        session
      );
    }

    person.updatedBy = actorUserId;
    await person.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType,
        action: 'person.contact_updated',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `تحديث بيانات التواصل للشخص #${person.personNumber}`,
          en: `Updated contact details for Person #${person.personNumber}`,
        },
        changes: {
          before,
          after: {
            phone: person.phone,
            email: person.email,
            address: person.address,
            nameEn: person.nameEn,
          },
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await Person.findById(person._id)
      .session(session)
      .populate({ path: 'nationalityCountryId', select: '_id code name' })
      .lean();

    return formatPersonResponse(populated, includeSensitive);
  });
}

export async function updatePersonIdentity(personId, input, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const person = await Person.findById(personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
    }

    const nextNid = input.nationalId ?? person.nationalId;
    const nextDob =
      input.dateOfBirth ?? new Date(person.dateOfBirth).toISOString().slice(0, 10);
    const nextGender = input.gender ?? person.gender;

    const parsed = assertNationalIdMatchesIdentity({
      nationalId: nextNid,
      dateOfBirth: nextDob,
      gender: nextGender,
    });

    if (parsed.normalized !== person.nationalId) {
      const collision = await Person.findOne({
        _id: { $ne: person._id },
        nationalId: parsed.normalized,
      })
        .session(session)
        .lean();
      if (collision) {
        throw new AppError(409, ERROR_CODES.NATIONAL_ID_EXISTS, 'National ID already registered');
      }
    }

    const before = {
      nationalId: person.nationalId,
      name: person.name,
      dateOfBirth: new Date(person.dateOfBirth).toISOString().slice(0, 10),
      gender: person.gender,
    };

    person.nationalId = parsed.normalized;
    if (input.name) {
      person.name = input.name;
      if (isFourPartNameLatin(input.name)) {
        person.nameEn = { ...input.name };
      }
      const combined = [
        buildFullName(person.name),
        person.nameEn ? buildFullName(person.nameEn) : '',
      ]
        .filter(Boolean)
        .join(' ');
      person.searchName = normalizeSearchName(combined);
    }
    person.dateOfBirth = parseCalendarDateUtc(nextDob);
    person.gender = nextGender;
    person.updatedBy = actorUserId;

    await person.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'person.identity_updated',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `تعديل بيانات الهوية الرسمية للشخص #${person.personNumber}`,
          en: `Updated civil identity details for Person #${person.personNumber}`,
        },
        changes: {
          reason: input.reason,
          before,
          after: {
            nationalId: person.nationalId,
            name: person.name,
            dateOfBirth: nextDob,
            gender: person.gender,
          },
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await Person.findById(person._id)
      .session(session)
      .populate({ path: 'nationalityCountryId', select: '_id code name' })
      .lean();

    return formatPersonResponse(populated, true);
  });
}

export async function verifyPersonIdentity(personId, { notes = '' }, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const person = await Person.findById(personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
    }

    const citizenUser = await User.findOne({
      personId: person._id,
      accountType: ACCOUNT_TYPES.CITIZEN,
      isArchived: false,
    }).session(session);

    if (!citizenUser) {
      throw new AppError(
        404,
        ERROR_CODES.NOT_FOUND,
        'No citizen account exists for this person to verify'
      );
    }

    citizenUser.identityVerification = {
      status: IDENTITY_VERIFICATION_STATUS.VERIFIED,
      verifiedBy: actorUserId,
      verifiedAt: new Date(),
      method: 'counter_document_check',
    };
    citizenUser.updatedBy = actorUserId;
    await citizenUser.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'person.identity_verified',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `توثيق الهوية الشخصية بالوحدة للشخص #${person.personNumber}`,
          en: `Verified physical identity at counter for Person #${person.personNumber}`,
        },
        changes: { notes },
        meta: auditMeta,
      },
      session
    );

    invalidateAuthCache(citizenUser._id);
    return citizenUser.identityVerification;
  });
}

export async function updatePersonPhoto(
  personId,
  verifiedFile,
  actorUserId,
  actorAccountType,
  auditMeta
) {
  let oldStorageKeyToRemove = null;

  const result = await withTransaction(async (session) => {
    const person = await Person.findById(personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
    }

    const oldFileId = person.photoFileId;

    const newFile = await storeUploadedFile(
      verifiedFile,
      {
        purpose: FILE_PURPOSES.PERSON_PHOTO,
        visibility: 'private',
        ownerPersonId: person._id,
        uploadedBy: actorUserId,
      },
      session
    );

    person.photoFileId = newFile._id;
    person.updatedBy = actorUserId;
    await person.save({ session });

    if (oldFileId) {
      const oldFileDoc = await FileRecord.findById(oldFileId).session(session);
      if (oldFileDoc) {
        oldStorageKeyToRemove = oldFileDoc.storageKey;
        await FileRecord.deleteOne({ _id: oldFileDoc._id }, { session });
      }
    }

    await recordActivity(
      {
        actorUserId,
        actorAccountType,
        action: 'person.photo_updated',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `تحديث الصورة الشخصية للشخص #${person.personNumber}`,
          en: `Updated personal photo for Person #${person.personNumber}`,
        },
        meta: auditMeta,
      },
      session
    );

    return { photoFileId: String(newFile._id) };
  });

  if (oldStorageKeyToRemove) {
    await removeStoredFile(oldStorageKeyToRemove);
  }

  return result;
}

export async function archivePerson(personId, actorUserId, auditMeta) {
  return withTransaction(async (session) => {
    const person = await Person.findById(personId).session(session);
    if (!person || person.isArchived) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Person not found');
    }

    const activeStaffUsers = await User.find({
      personId: person._id,
      isArchived: false,
    }).session(session);

    for (const u of activeStaffUsers) {
      if (String(u._id) === String(actorUserId)) {
        throw new AppError(
          422,
          ERROR_CODES.CANNOT_MODIFY_SELF,
          'Cannot archive a person linked to your own active account'
        );
      }
      u.isArchived = true;
      u.isActive = false;
      u.security.tokenVersion += 1;
      u.updatedBy = actorUserId;
      await u.save({ session });
      invalidateAuthCache(u._id);
    }

    person.isArchived = true;
    person.updatedBy = actorUserId;
    await person.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: 'person.archived',
        entityType: 'Person',
        entityId: person._id,
        summary: {
          ar: `أرشفة سجل الشخص #${person.personNumber}`,
          en: `Archived Person #${person.personNumber}`,
        },
        meta: auditMeta,
      },
      session
    );

    return { archived: true };
  });
}
