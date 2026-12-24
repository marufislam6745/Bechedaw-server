import express from "express";
import { requireAuth } from "../../middleware/auth.ts";
import orderController from "./order.controller.ts";

export const orderRouter = express.Router();

// Visibility and permissions are derived from the session inside the service:
// admins read every order (read-only), sellers see and fulfil the orders for
// their own products, buyers see and cancel their own orders.
orderRouter.get("/", requireAuth, orderController.listOrders);
orderRouter.post("/", requireAuth, orderController.createOrder);
orderRouter.patch("/:id/status", requireAuth, orderController.updateOrderStatus);
