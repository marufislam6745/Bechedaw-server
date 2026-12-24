import { db } from "../../config/db.ts";

export interface IOrder {
    _id: string;
    buyerId: string;
    sellerId: string;
    listingId: string;
    amount: number;
    status: | "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "refunded";
    paymentStatus: | "unpaid" | "paid" | "failed" | "refunded";
    shippingAddress: string;
    createdAt: Date;
    updatedAt: Date;
}

const orderCollection = db.collection<IOrder>("orders")