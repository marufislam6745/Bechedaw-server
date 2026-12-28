import { db } from "../../config/db.js";
export const toOrderDTO = (order) => ({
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
export const orderCollection = db.collection("orders");
