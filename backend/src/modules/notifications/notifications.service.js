import { ACCOUNT_TYPES } from '../../config/constants.js';
import { AppError } from '../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../shared/errors/errorCodes.js';
import { getNow } from '../../shared/utils/cairoClock.js';
import { User } from '../users/user.model.js';
import { Notification } from './notification.model.js';

export function formatNotificationResponse(doc) {
  return {
    id: String(doc._id),
    templateKey: doc.templateKey,
    params: doc.params || {},
    link: doc.link || null,
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt || null,
    createdAt: doc.createdAt,
  };
}

/**
 * Creates a template-based in-app notification for a specific user (optionally within a transaction).
 */
export async function notifyUser(
  { recipientUserId, templateKey, params = {}, link = null },
  session = null
) {
  if (!recipientUserId || !templateKey) return null;

  const doc = {
    recipientUserId,
    templateKey,
    params,
    link,
    isRead: false,
    readAt: null,
    createdAt: getNow(),
  };

  if (session) {
    const [created] = await Notification.create([doc], { session });
    return created;
  }

  return Notification.create(doc);
}

/**
 * Resolves the citizen portal account for a Person and creates a notification if active.
 * Walk-in citizens without a portal user account are safely skipped.
 */
export async function notifyPersonCitizen(
  { personId, templateKey, params = {}, link = null },
  session = null
) {
  if (!personId || !templateKey) return null;

  const query = User.findOne({
    personId,
    accountType: ACCOUNT_TYPES.CITIZEN,
    isActive: true,
    isArchived: false,
  })
    .select('_id')
    .lean();

  if (session) query.session(session);

  const citizenUser = await query;
  if (!citizenUser) return null;

  return notifyUser(
    {
      recipientUserId: citizenUser._id,
      templateKey,
      params,
      link,
    },
    session
  );
}

export async function listUserNotifications(userId, { page = 1, limit = 20, unreadOnly = false }) {
  const filter = { recipientUserId: userId };
  if (unreadOnly) {
    filter.isRead = false;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
  ]);

  return {
    items: items.map(formatNotificationResponse),
    total,
  };
}

export async function getUnreadNotificationCount(userId) {
  const count = await Notification.countDocuments({
    recipientUserId: userId,
    isRead: false,
  });
  return { unreadCount: count };
}

export async function markNotificationRead(userId, notificationId) {
  const now = getNow();
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientUserId: userId },
    { $set: { isRead: true, readAt: now } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Notification not found');
  }

  return formatNotificationResponse(updated);
}

export async function markAllNotificationsRead(userId) {
  const now = getNow();
  const result = await Notification.updateMany(
    { recipientUserId: userId, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );

  return { updatedCount: result.modifiedCount || 0 };
}
