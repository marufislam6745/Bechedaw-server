import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/** What a notification is about — kept open so new events can reuse the feed. */
export type NotificationType = "seller_application" | "account" | "order" | "system";

/** Raw document stored in the MongoDB `notifications` collection. */
export interface INotification {
    _id: ObjectId;
    /** `user` document id of the recipient. */
    userId: string;
    title: string;
    message: string;
    type: NotificationType;
    /** Optional in-app destination, e.g. `/dashboard/user/become-seller`. */
    link?: string;
    read: boolean;
    createdAt: Date;
    updatedAt: Date;
}

/** Serialised shape returned by the notifications API. */
export interface NotificationDTO {
    id: string;
    userId: string;
    title: string;
    message: string;
    type: NotificationType;
    link: string | null;
    read: boolean;
    createdAt: string;
}

const toIsoDate = (value: Date | string): string => new Date(value).toISOString();

export const toNotificationDTO = (notification: INotification): NotificationDTO => ({
    id: String(notification._id),
    userId: notification.userId,
    title: notification.title,
    message: notification.message,
    type: notification.type,
    link: notification.link ?? null,
    read: notification.read === true,
    createdAt: toIsoDate(notification.createdAt),
});

export const notificationCollection: Collection<INotification> =
    db.collection<INotification>("notifications");
