import express from "express";
import { requireAuth } from "../../middleware/auth.ts";
import notificationController from "./notification.controller.ts";

export const notificationRouter = express.Router();

// Personal feed for the bell menu in the dashboard top bar.
notificationRouter.get("/", requireAuth, notificationController.listNotifications);
notificationRouter.patch("/:id/read", requireAuth, notificationController.markRead);
notificationRouter.post("/read-all", requireAuth, notificationController.markAllRead);
