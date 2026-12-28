import { ObjectId } from "mongodb";
import { HttpError } from "../../utils/http-error.js";
import { notificationCollection, toNotificationDTO, } from "./notification.model.js";
/**
 * Writes a notification for `input.userId`. Used by other modules (e.g. the
 * seller application review) so every user-facing event lands in one feed.
 * Best effort: a failed insert never breaks the flow that triggered it.
 */
export const notify = async (input) => {
    const now = new Date();
    const notification = {
        _id: new ObjectId(),
        userId: input.userId,
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 500),
        type: input.type,
        ...(input.link ? { link: input.link } : {}),
        read: false,
        createdAt: now,
        updatedAt: now,
    };
    try {
        await notificationCollection.insertOne(notification);
    }
    catch (error) {
        console.error("notification insert failed:", error);
    }
};
/** Newest first, capped so the bell menu stays fast. */
const listMyNotifications = async (user) => {
    const filter = { userId: user.id };
    const notifications = await notificationCollection
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray();
    return notifications.map(toNotificationDTO);
};
const markRead = async (user, id) => {
    if (typeof id !== "string" || !/^[0-9a-fA-F]{24}$/.test(id)) {
        throw new HttpError(404, "Notification not found");
    }
    const notification = await notificationCollection.findOne({
        _id: new ObjectId(id),
        userId: user.id,
    });
    if (!notification) {
        throw new HttpError(404, "Notification not found");
    }
    if (!notification.read) {
        await notificationCollection.updateOne({ _id: notification._id }, { $set: { read: true, updatedAt: new Date() } });
    }
    const updated = await notificationCollection.findOne({ _id: notification._id });
    if (!updated) {
        throw new HttpError(404, "Notification not found");
    }
    return toNotificationDTO(updated);
};
/** Marks every unread notification of the caller as read. */
const markAllRead = async (user) => {
    const result = await notificationCollection.updateMany({ userId: user.id, read: false }, { $set: { read: true, updatedAt: new Date() } });
    return result.modifiedCount;
};
export default { notify, listMyNotifications, markRead, markAllRead };
