import express from "express";
import { requireAuth } from "../../middleware/auth.ts";
import paymentController from "./payment.controller.ts";

export const paymentRouter = express.Router();

// The Stripe webhook needs the RAW request body for signature verification,
// so `app.ts` mounts express.raw() for this exact path before express.json()
// ever runs. It is intentionally unauthenticated — Stripe authenticates via
// the Stripe-Signature header instead of a session cookie.
paymentRouter.post("/webhook", paymentController.webhook);

// Everything below follows the existing session-based authorization rules.
paymentRouter.get("/", requireAuth, paymentController.listPayments);
paymentRouter.post("/checkout", requireAuth, paymentController.checkout);
paymentRouter.get("/session/:sessionId", requireAuth, paymentController.sessionStatus);
