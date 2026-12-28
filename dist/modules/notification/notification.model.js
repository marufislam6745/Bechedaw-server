import { db } from "../../config/db.js";
const toIsoDate = (value) => new Date(value).toISOString();
export const toNotificationDTO = (notification) => ({
    id: String(notification._id),
    userId: notification.userId,
    title: notification.title,
    message: notification.message,
    type: notification.type,
    link: notification.link ?? null,
    read: notification.read === true,
    createdAt: toIsoDate(notification.createdAt),
});
export const notificationCollection = db.collection("notifications");
