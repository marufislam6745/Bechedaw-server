import { db } from "../../config/db.js";
export const toPaymentDTO = (payment) => ({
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
export const paymentCollection = db.collection("payments");
/**
 * One payment row per (session, order) pair — the race-proof duplicate guard
 * behind the webhook's logical idempotency check. The collection is empty in
 * existing databases, so building it is safe; failures are logged only and
 * the service still relies on its `findOne` check.
 */
void paymentCollection
    .createIndex({ stripeSessionId: 1, orderId: 1 }, { unique: true })
    .catch((error) => console.error("payments unique index:", error));
