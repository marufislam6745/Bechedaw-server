import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/** Fulfilment states shared with the dashboard UI (see `mock-data.ts`). */
export type OrderStatus = "pending" | "processing" | "shipped" | "delivered" | "cancelled";

/** Payment states shared with the dashboard UI (see `mock-data.ts`). */
export type PaymentStatus = "completed" | "pending" | "failed" | "refunded";

export interface IOrder {
    _id: ObjectId;
    /** Human friendly reference shown in the UI, e.g. `ORD-1042`. */
    orderId: string;
    productId: string;
    productName: string;
    emoji: string;
    qty: number;
    /** Line total (price × qty) at the time the order was placed. */
    amount: number;
    buyerId: string;
    buyer: string;
    sellerId: string;
    seller: string;
    status: OrderStatus;
    payment: PaymentStatus;
    method: string;
    address: string;
    /** Requested delivery date (`YYYY-MM-DD`), empty when not collected. */
    deliveryDate: string;
    /** Buyer contact number for delivery updates, empty when not collected. */
    contactNumber: string;
    /**
     * Stripe Checkout session that paid for this order. Only stamped on
     * webhook-confirmed orders; lets the webhook recover an interrupted
     * write instead of creating the order (and reserving stock) twice.
     */
    stripeSessionId?: string;
    createdAt: Date;
    updatedAt: Date;
}

/** Shape consumed by the frontend `Order` type (see `mock-data.ts`). */
export interface OrderDTO {
    id: string;
    productId: string;
    productName: string;
    emoji: string;
    qty: number;
    total: number;
    date: string;
    status: OrderStatus;
    buyerId: string;
    buyer: string;
    sellerId: string;
    seller: string;
    payment: PaymentStatus;
    method: string;
    address: string;
    deliveryDate: string;
    contactNumber: string;
}

export const toOrderDTO = (order: IOrder): OrderDTO => ({
    id: order.orderId,
    productId: order.productId,
    productName: order.productName,
    emoji: order.emoji,
    qty: order.qty,
    total: order.amount,
    date: order.createdAt.toISOString(),
    status: order.status,
    buyerId: order.buyerId,
    buyer: order.buyer,
    sellerId: order.sellerId,
    seller: order.seller,
    payment: order.payment,
    method: order.method,
    address: order.address,
    deliveryDate: order.deliveryDate,
    contactNumber: order.contactNumber,
});

export const orderCollection: Collection<IOrder> = db.collection<IOrder>("orders");
