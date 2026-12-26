import { db } from "../../config/db.ts";

export interface IPayment {
    _id?: string;
    orderId: string;
    productId: string;
    productTitle: string;
    transactionId: string;
    amount: number;
    method: "cash_on_delivery" | "bkash" | "nagad" | "card";
    status: "pending" | "paid" | "failed" | "refunded";
    gatewayResponse?: Record<string, unknown>;
    createdAt?: Date;
}

export const paymentCollection = db.collection<IPayment>('payments')