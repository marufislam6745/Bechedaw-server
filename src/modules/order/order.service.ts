import { ObjectId, type Filter } from "mongodb";
import type { SessionUser } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import { db } from "../../config/db.ts";
import { productCollection, type IProduct } from "../product/product.model.ts";
import { paymentCollection } from "../payment/payment.model.ts";
import {
    orderCollection,
    toOrderDTO,
    type IOrder,
    type OrderDTO,
    type OrderStatus,
    type PaymentStatus,
} from "./order.model.ts";

/** The demo orders ended at ORD-1041, so generated numbers start at 1042. */
const ORDER_SEQUENCE_OFFSET = 1041;

interface OrderItemInput {
    productId: string;
    qty: number;
}

/** Buyer identity used when writing orders (session user or webhook metadata). */
export interface OrderBuyer {
    id: string;
    name?: string;
    email?: string;
}

export type { OrderItemInput };

const isObjectId = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);

const readStatus = (value: unknown): OrderStatus => {
    if (
        value !== "pending" &&
        value !== "processing" &&
        value !== "shipped" &&
        value !== "delivered" &&
        value !== "cancelled"
    ) {
        throw new HttpError(400, "Status must be pending, processing, shipped, delivered or cancelled");
    }
    return value;
};

const readItems = (value: unknown): OrderItemInput[] => {
    if (!Array.isArray(value) || value.length === 0) {
        throw new HttpError(400, "At least one item is required to place an order");
    }
    if (value.length > 50) {
        throw new HttpError(400, "An order can contain at most 50 items");
    }

    return value.map((entry) => {
        if (!entry || typeof entry !== "object") {
            throw new HttpError(400, "Each order item must be an object");
        }
        const data = entry as Record<string, unknown>;
        if (!isObjectId(data.productId)) {
            throw new HttpError(400, "Each order item needs a valid product");
        }
        const qty = typeof data.qty === "string" ? Number(data.qty) : data.qty;
        if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1) {
            throw new HttpError(400, "Item quantity must be a whole number of 1 or more");
        }
        return { productId: data.productId, qty };
    });
};

const readOptionalString = (value: unknown, field: string, fallback: string): string => {
    if (value === undefined || value === null || value === "") return fallback;
    if (typeof value !== "string" || !value.trim()) {
        throw new HttpError(400, `${field} must be a string`);
    }
    return value.trim().slice(0, 500);
};

/** `YYYY-MM-DD` requested delivery date (optional — checkout flows differ). */
const readDeliveryDate = (value: unknown): string => {
    if (value === undefined || value === null || value === "") return "";
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        throw new HttpError(400, "Delivery date must be formatted as YYYY-MM-DD");
    }
    const [year, month, day] = value.trim().split("-").map(Number);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day
    ) {
        throw new HttpError(400, "Delivery date is not a valid calendar date");
    }
    return value.trim();
};

/** Buyer contact number for delivery updates (7–20 digits, `+ - ( )` allowed). */
const readContactNumber = (value: unknown): string => {
    if (value === undefined || value === null || value === "") return "";
    if (typeof value !== "string" || !/^[+0-9()\-\s]{7,20}$/.test(value.trim())) {
        throw new HttpError(
            400,
            "Contact number must be 7 to 20 digits (you may use +, -, spaces and parentheses)",
        );
    }
    const digits = value.trim().replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
        throw new HttpError(400, "Contact number must contain 7 to 15 digits");
    }
    return value.trim();
};

/**
 * Allocates the next human friendly order number (`ORD-1042`, `ORD-1043`, …)
 * from a `counters` collection so concurrent checkouts never collide.
 */
const nextOrderNumber = async (): Promise<string> => {
    const counters = db.collection<{ _id: string; seq: number }>("counters");

    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const counter = await counters.findOneAndUpdate(
                { _id: "order" },
                { $inc: { seq: 1 } },
                { upsert: true, returnDocument: "after" },
            );
            const seq = typeof counter?.seq === "number" ? counter.seq : 1;
            return `ORD-${ORDER_SEQUENCE_OFFSET + seq}`;
        } catch (error) {
            // Two upserts raced on the missing counter document — retry once.
            if (attempt === 1) throw error;
        }
    }

    throw new HttpError(500, "Could not allocate an order number");
};

/**
 * Visibility is derived from the session on the server:
 *  - admins see every order placed on the platform (read-only),
 *  - sellers see the orders for their own products plus the orders they
 *    placed themselves as a buyer,
 *  - buyers only see the orders they placed.
 */
const visibilityFilter = (user: SessionUser): Filter<IOrder> => {
    if (user.role === "admin") return {};
    if (user.role === "seller") {
        return { $or: [{ sellerId: user.id }, { buyerId: user.id }] };
    }
    return { buyerId: user.id };
};

const listOrders = async (user: SessionUser): Promise<OrderDTO[]> => {
    const orders = await orderCollection
        .find(visibilityFilter(user))
        .sort({ createdAt: -1 })
        .toArray();
    return orders.map(toOrderDTO);
};

const findOrderById = async (id: unknown): Promise<IOrder> => {
    if (typeof id !== "string" || !id.trim()) {
        throw new HttpError(404, "Order not found");
    }
    const order = await orderCollection.findOne({ orderId: id.trim() });
    if (!order) {
        throw new HttpError(404, "Order not found");
    }
    return order;
};

/**
 * Parses and validates the shared request body of `POST /api/v1/orders` and
 * the Stripe checkout endpoint (same rules, same error messages).
 */
export interface CheckoutInput {
    items: OrderItemInput[];
    address: string;
    method: string;
    deliveryDate: string;
    contactNumber: string;
}

export const parseCheckoutBody = (body: unknown): CheckoutInput => {
    if (!body || typeof body !== "object") {
        throw new HttpError(400, "Request body must be an object");
    }
    const data = body as Record<string, unknown>;

    return {
        items: readItems(data.items),
        address: readOptionalString(data.address, "Shipping address", "Address on file"),
        method: readOptionalString(data.method, "Payment method", "Card"),
        deliveryDate: readDeliveryDate(data.deliveryDate),
        contactNumber: readContactNumber(data.contactNumber),
    };
};

/**
 * Phase 1 — validate every product before mutating anything. Shared by the
 * direct order API and by the Stripe checkout builder (which must quote the
 * exact products and prices it will charge for).
 */
export const loadProductsForItems = async (items: OrderItemInput[]): Promise<IProduct[]> => {
    const products: IProduct[] = [];
    for (const item of items) {
        const product = await productCollection.findOne({ _id: new ObjectId(item.productId) });
        if (!product) {
            throw new HttpError(404, "A product in your cart no longer exists");
        }
        if (product.status !== "active") {
            throw new HttpError(400, `${product.title} is no longer available`);
        }
        if (product.quantity < item.qty) {
            throw new HttpError(400, `Not enough stock for ${product.title}`);
        }
        products.push(product);
    }
    return products;
};

export interface PersistOrderOptions {
    address: string;
    method: string;
    deliveryDate: string;
    contactNumber: string;
    /** Stripe Checkout session that paid for these orders, when applicable. */
    stripeSessionId?: string;
    /** Orders settled by a completed Stripe payment start as paid. */
    payment?: PaymentStatus;
}

/**
 * Persists a checkout: one order document per line item in the MongoDB
 * `orders` collection. Stock is validated up front and then reserved
 * atomically so two buyers can never oversell the same listing.
 *
 * Used by the direct order API and by the Stripe webhook (after the payment
 * succeeded) — both share the same validation, stock and rollback rules.
 */
export const persistOrders = async (
    buyer: OrderBuyer,
    items: OrderItemInput[],
    options: PersistOrderOptions,
): Promise<OrderDTO[]> => {
    const products = await loadProductsForItems(items);

    const now = new Date();
    const payment = options.payment ?? "pending";
    const created: OrderDTO[] = [];
    const inserted: ObjectId[] = [];
    const reserved: { productId: ObjectId; qty: number }[] = [];

    /** Undo a failed checkout: drop the orders already written and give the stock back. */
    const rollback = async (): Promise<void> => {
        if (inserted.length > 0) {
            await orderCollection.deleteMany({ _id: { $in: inserted } });
        }
        await Promise.all(
            reserved.map((entry) =>
                productCollection.updateOne({ _id: entry.productId }, { $inc: { quantity: entry.qty } }),
            ),
        );
    };

    try {
        for (let index = 0; index < items.length; index += 1) {
            const item = items[index];
            const product = products[index];

            // Atomic reserve: only decrements while enough stock remains.
            const reservedNow = await productCollection.updateOne(
                { _id: product._id, quantity: { $gte: item.qty } },
                { $inc: { quantity: -item.qty }, $set: { updatedAt: now } },
            );
            if (reservedNow.matchedCount === 0) {
                throw new HttpError(400, `Not enough stock for ${product.title}`);
            }
            reserved.push({ productId: product._id, qty: item.qty });

            const order: IOrder = {
                _id: new ObjectId(),
                orderId: await nextOrderNumber(),
                productId: String(product._id),
                productName: product.title,
                emoji: "📦",
                qty: item.qty,
                amount: Math.round(product.price * item.qty * 100) / 100,
                buyerId: buyer.id,
                buyer: buyer.name || buyer.email || "Buyer",
                sellerId: typeof product.sellerId === "string" ? product.sellerId : "",
                seller:
                    typeof product.seller === "string" && product.seller.trim()
                        ? product.seller
                        : "Marketplace seller",
                status: "pending",
                payment,
                method: options.method,
                address: options.address,
                deliveryDate: options.deliveryDate,
                contactNumber: options.contactNumber,
                ...(options.stripeSessionId ? { stripeSessionId: options.stripeSessionId } : {}),
                createdAt: now,
                updatedAt: now,
            };

            await orderCollection.insertOne(order);
            inserted.push(order._id);
            created.push(toOrderDTO(order));
        }
    } catch (error) {
        // Never leave a half-written checkout behind (orders + stock revert).
        await rollback();
        throw error;
    }

    return created;
};

/**
 * Persists a direct checkout placed from a signed-in session.
 */
const createOrder = async (user: SessionUser, body: unknown): Promise<OrderDTO[]> => {
    const input = parseCheckoutBody(body);
    return persistOrders(user, input.items, input);
};

/**
 * Fulfilment transitions. Admins are read-only (rejected below), sellers may
 * advance or cancel their own orders, buyers may only cancel their own while
 * the order has not shipped yet.
 */
const SELLER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
    pending: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
};

const updateOrderStatus = async (
    user: SessionUser,
    id: unknown,
    statusValue: unknown
): Promise<OrderDTO> => {
    const status = readStatus(statusValue);
    const order = await findOrderById(id);

    if (user.role === "admin") {
        throw new HttpError(403, "Admins have read-only access to orders");
    }

    const isSeller = order.sellerId === user.id;
    const isBuyer = order.buyerId === user.id;

    if (isSeller) {
        if (!SELLER_TRANSITIONS[order.status].includes(status)) {
            throw new HttpError(400, `An order cannot move from ${order.status} to ${status}`);
        }
    } else if (isBuyer) {
        if (status !== "cancelled") {
            throw new HttpError(403, "Buyers can only cancel their own orders");
        }
        if (order.status !== "pending" && order.status !== "processing") {
            throw new HttpError(400, "Only pending or processing orders can be cancelled");
        }
    } else {
        throw new HttpError(403, "You can only update orders for your own products");
    }

    const payment: PaymentStatus =
        status === "cancelled" ? "refunded" : status === "delivered" ? "completed" : order.payment;

    await orderCollection.updateOne(
        { _id: order._id },
        { $set: { status, payment, updatedAt: new Date() } },
    );

    // Keep the Payment collection in sync with the order: both a buyer
    // cancellation and a seller refund end with status "cancelled", so every
    // payment record for this order must now read "refunded" in My Payments,
    // Seller Transactions and the admin transaction list. Orders without a
    // payment record (direct, unpaid checkouts) simply match nothing.
    if (status === "cancelled") {
        await paymentCollection.updateMany(
            { orderId: order.orderId },
            { $set: { status: "refunded", updatedAt: new Date() } },
        );
    }

    const updated = await orderCollection.findOne({ _id: order._id });
    if (!updated) {
        throw new HttpError(404, "Order not found");
    }
    return toOrderDTO(updated);
};

export default {
    listOrders,
    createOrder,
    updateOrderStatus,
};
