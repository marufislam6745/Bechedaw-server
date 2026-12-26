import type { NextFunction, Request, Response } from "express";
import paymentService from "./payment.service.ts";

/** Creates the Stripe Checkout Session the Order Now button redirects to. */
const checkout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const session = await paymentService.createCheckoutSession(req.user!, req.body);
        res.status(201).json({ success: true, data: session, message: "Checkout session created" });
    } catch (error) {
        next(error);
    }
};

/**
 * Stripe webhook. The raw body arrives pre-parsed by `express.raw()` (see
 * `app.ts`) so the signature can be verified — this endpoint is the only
 * place that persists order + payment records.
 */
const webhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const header = req.headers["stripe-signature"];
        const signature = Array.isArray(header) ? header[0] : header;
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
        const result = await paymentService.handleWebhook(rawBody, signature);
        res.status(200).json({ success: true, data: result, message: "Webhook processed" });
    } catch (error) {
        next(error);
    }
};

/** Role-scoped payment list (admin = all, seller = own sales, buyer = own). */
const listPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const payments = await paymentService.listPayments(req.user!);
        res.status(200).json({ success: true, data: payments, message: "Payments fetched successfully" });
    } catch (error) {
        next(error);
    }
};

/** Read-only status check for the success page (never writes records). */
const sessionStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const status = await paymentService.getSessionStatus(req.user!, req.params.sessionId);
        res.status(200).json({ success: true, data: status, message: "Session status fetched" });
    } catch (error) {
        next(error);
    }
};

export default {
    checkout,
    webhook,
    listPayments,
    sessionStatus,
};
