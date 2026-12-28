import notificationService from "./notification.service.js";
/** GET /notifications — the caller's notifications, newest first. */
const listNotifications = async (req, res, next) => {
    try {
        const notifications = await notificationService.listMyNotifications(req.user);
        res.status(200).json({
            success: true,
            data: notifications,
            message: "Notifications fetched successfully",
        });
    }
    catch (error) {
        next(error);
    }
};
/** PATCH /notifications/:id/read — mark one notification as read. */
const markRead = async (req, res, next) => {
    try {
        const notification = await notificationService.markRead(req.user, req.params.id);
        res.status(200).json({
            success: true,
            data: notification,
            message: "Notification marked as read",
        });
    }
    catch (error) {
        next(error);
    }
};
/** POST /notifications/read-all — clear the whole unread badge. */
const markAllRead = async (req, res, next) => {
    try {
        const updated = await notificationService.markAllRead(req.user);
        res.status(200).json({
            success: true,
            data: { updated },
            message: "All notifications marked as read",
        });
    }
    catch (error) {
        next(error);
    }
};
export default { listNotifications, markRead, markAllRead };
