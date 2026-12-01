import {
  DOCUMENT_STATUSES,
  FILE_PURPOSES,
} from '../../config/constants.js';
import { withTransaction } from '../../shared/database/transaction.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { removeStoredFile } from '../../shared/storage/localDisk.storage.js';
import { recordActivity } from '../audit/audit.service.js';
import { notifyPersonCitizen } from '../notifications/notifications.service.js';
import { FileRecord } from '../files/file.model.js';
import { storeUploadedFile } from '../files/files.service.js';
import { autoAssignForPersonInProgressApplicationsInSession } from '../testing/appointments.service.js';
import { DocumentRecord } from './document.model.js';

function formatDocument(doc) {
  const file = doc.fileId && typeof doc.fileId === 'object' ? doc.fileId : null;
  return {
    id: String(doc._id),
    personId: String(doc.personId),
    applicationId: doc.applicationId ? String(doc.applicationId) : null,
    type: doc.type,
    status: doc.status,
    rejectionReason: doc.rejectionReason || null,
    reviewedAt: doc.reviewedAt || null,
    file: file
      ? {
          id: String(file._id),
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
        }
      : { id: String(doc.fileId) },
    createdAt: doc.createdAt,
  };
}

export async function listPersonDocuments(personId, { applicationId = undefined } = {}) {
  const filter = { personId };
  if (applicationId) filter.applicationId = applicationId;

  const items = await DocumentRecord.find(filter)
    .sort({ createdAt: -1 })
    .populate({ path: 'fileId', select: '_id originalName mimeType sizeBytes' })
    .lean();

  return items.map(formatDocument);
}

export async function uploadPersonDocument(
  { personId, applicationId = null, type, verifiedFile, actorUserId, actorAccountType },
  auditMeta
) {
  return withTransaction(async (session) => {
    const fileDoc = await storeUploadedFile(
      verifiedFile,
      {
        purpose: FILE_PURPOSES.DOCUMENT,
        visibility: 'private',
        ownerPersonId: personId,
        uploadedBy: actorUserId,
      },
      session
    );

    const [created] = await DocumentRecord.create(
      [
        {
          personId,
          applicationId,
          type,
          fileId: fileDoc._id,
          status: DOCUMENT_STATUSES.PENDING_REVIEW,
          createdBy: actorUserId,
          updatedBy: actorUserId,
        },
      ],
      { session }
    );

    await recordActivity(
      {
        actorUserId,
        actorAccountType,
        action: 'document.uploaded',
        entityType: 'Document',
        entityId: created._id,
        summary: {
          ar: `رفع مستند (${type})`,
          en: `Uploaded document (${type})`,
        },
        meta: auditMeta,
      },
      session
    );

    const populated = await DocumentRecord.findById(created._id)
      .session(session)
      .populate({ path: 'fileId', select: '_id originalName mimeType sizeBytes' })
      .lean();

    return formatDocument(populated);
  });
}

export async function deleteCitizenPendingDocument(docId, personId, actorUserId, auditMeta) {
  let storageKeyToRemove = null;

  await withTransaction(async (session) => {
    const doc = await DocumentRecord.findOne({ _id: docId, personId }).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Document not found');
    }

    if (doc.status !== DOCUMENT_STATUSES.PENDING_REVIEW) {
      throw new AppError(
        422,
        ERROR_CODES.DOCUMENT_NOT_DELETABLE,
        'Reviewed documents cannot be deleted'
      );
    }

    const fileDoc = await FileRecord.findById(doc.fileId).session(session);
    if (fileDoc) {
      storageKeyToRemove = fileDoc.storageKey;
      await FileRecord.deleteOne({ _id: fileDoc._id }, { session });
    }

    await DocumentRecord.deleteOne({ _id: doc._id }, { session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'citizen',
        action: 'document.deleted',
        entityType: 'Document',
        entityId: doc._id,
        summary: {
          ar: `حذف مستند قيد المراجعة (${doc.type})`,
          en: `Deleted pending document (${doc.type})`,
        },
        meta: auditMeta,
      },
      session
    );
  });

  if (storageKeyToRemove) {
    await removeStoredFile(storageKeyToRemove);
  }
}

export async function reviewDocument(
  docId,
  { decision, reason = null },
  actorUserId,
  auditMeta
) {
  return withTransaction(async (session) => {
    const doc = await DocumentRecord.findById(docId).session(session);
    if (!doc) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Document not found');
    }

    const previousStatus = doc.status;
    doc.status =
      decision === 'accept' ? DOCUMENT_STATUSES.ACCEPTED : DOCUMENT_STATUSES.REJECTED;
    doc.reviewedBy = actorUserId;
    doc.reviewedAt = new Date();
    doc.rejectionReason = decision === 'reject' ? reason : null;
    doc.updatedBy = actorUserId;

    await doc.save({ session });

    await recordActivity(
      {
        actorUserId,
        actorAccountType: 'staff',
        action: decision === 'accept' ? 'document.accepted' : 'document.rejected',
        entityType: 'Document',
        entityId: doc._id,
        summary: {
          ar: decision === 'accept' ? 'اعتماد مستند' : 'رفض مستند',
          en: decision === 'accept' ? 'Accepted document' : 'Rejected document',
        },
        changes: {
          before: { status: previousStatus },
          after: { status: doc.status, rejectionReason: doc.rejectionReason },
        },
        meta: auditMeta,
      },
      session
    );

    if (decision === 'accept') {
      await autoAssignForPersonInProgressApplicationsInSession(
        doc.personId,
        actorUserId,
        auditMeta,
        session
      );
    }

    if (decision === 'reject') {
      await notifyPersonCitizen(
        {
          personId: doc.personId,
          templateKey: 'document.rejected',
          params: {
            documentType: doc.type,
            reason,
          },
          link: '/portal/profile',
        },
        session
      );
    }

    const populated = await DocumentRecord.findById(doc._id)
      .session(session)
      .populate({ path: 'fileId', select: '_id originalName mimeType sizeBytes' })
      .lean();

    return formatDocument(populated);
  });
}
