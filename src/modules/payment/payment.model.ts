import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/**
 * Payment states for records written by the Stripe webhook.
 * `paid` is the only success state — failed or cancelled checkouts never
 * produce a document at all (see `payment.service.ts`).
 */
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

/**
 * One document per settled order line in the MongoDB `payments` collection.
 * `stripeSessionId` is the idempotency key: the webhook refuses to write a
 * second payment pair for a session it already recorded.
 */
export interface IPayment {
    _id: ObjectId;
    /** `ORD-####` reference of the order this payment settled. */
    orderId: string;
    productId: string;
    productTitle: string;
    buyerId: string;
    buyer: string;
    sellerId: string;
    seller: string;
    /** Stripe payment intent (`pi_…`) shown as the transaction id. */
    transactionId: string;
    /** Stripe Checkout session (`cs_…`) — dedupe key for webhook retries. */
    stripeSessionId: string;
    /** Major units (USD), matching `Order.total`. */
    amount: number;
    currency: string;
    /** Payment method label, e.g. `Card`, `VISA`, `MASTERCARD`. */
    method: string;
    status: PaymentStatus;
    /** Raw Stripe context kept for debugging and audits. */
    gatewayResponse?: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
}

/** Shape consumed by the frontend `Payment` type (see `mock-data.ts`). */
export interface PaymentDTO {
    id: string;
    orderId: string;
    productId: string;
    productTitle: string;
    buyerId: string;
    buyer: string;
    sellerId: string;
    seller: string;
    transactionId: string;
    amount: number;
    currency: string;
    method: string;
    status: PaymentStatus;
    date: string;
}

export const toPaymentDTO = (payment: IPayment): PaymentDTO => ({
    id: String(payment._id),
    orderId: payment.orderId,
    productId: payment.productId,
    productTitle: payment.productTitle,
    buyerId: payment.buyerId,
    buyer: payment.buyer,
    sellerId: payment.sellerId,
    seller: payment.seller,
    transactionId: payment.transactionId,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method,
    status: payment.status,
    date: payment.createdAt.toISOString(),
});

export const paymentCollection: Collection<IPayment> = db.collection<IPayment>("payments");

/**
 * One payment row per (session, order) pair — the race-proof duplicate guard
 * behind the webhook's logical idempotency check. The collection is empty in
 * existing databases, so building it is safe; failures are logged only and
 * the service still relies on its `findOne` check.
 */
void paymentCollection
    .createIndex({ stripeSessionId: 1, orderId: 1 }, { unique: true })
    .catch((error) => console.error("payments unique index:", error));
