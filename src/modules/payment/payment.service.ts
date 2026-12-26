import Stripe from "stripe";
import { ObjectId, type Filter } from "mongodb";
import type { SessionUser } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import { orderCollection } from "../order/order.model.ts";
import { loadProductsForItems, parseCheckoutBody, persistOrders } from "../order/order.service.ts";
import {
    paymentCollection,
    toPaymentDTO,
    type IPayment,
    type PaymentDTO,
    type PaymentStatus,
} from "./payment.model.ts";

/** Base URL the buyer returns to after Stripe (success / cancel pages). */
const clientBaseUrl = (): string =>
    (process.env.CLIENT_URL ?? "http://localhost:3000").replace(/\/+$/, "");

let stripeClient: Stripe | null = null;

/** Lazily constructed so a missing key only fails when checkout is used. */
const getStripe = (): Stripe => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
        throw new HttpError(500, "Stripe is not configured (STRIPE_SECRET_KEY missing)");
    }
    if (!stripeClient) {
        stripeClient = new Stripe(key, { timeout: 15_000 });
    }
    return stripeClient;
};

/* ------------------------------------------------------------------ */
/* Cart encoding — everything the webhook needs travels in the session */
/* ------------------------------------------------------------------ */

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Compact `productId:qty` list — small enough for Stripe metadata (≤500). */
const encodeItems = (items: { productId: string; qty: number }[]): string =>
    items.map((item) => `${item.productId}:${item.qty}`).join(",");

const decodeItems = (value: unknown): { productId: string; qty: number }[] => {
    if (typeof value !== "string" || !value.trim()) {
        throw new HttpError(400, "Checkout session is missing cart information");
    }
    const items = value
        .split(",")
        .filter(Boolean)
        .map((entry) => {
            const [productId, qtyRaw] = entry.split(":");
            const qty = Number(qtyRaw);
            if (!OBJECT_ID.test(productId ?? "") || !Number.isInteger(qty) || qty < 1) {
                throw new HttpError(400, "Checkout session cart information is invalid");
            }
            return { productId, qty };
        });
    if (items.length === 0 || items.length > 50) {
        throw new HttpError(400, "Checkout session cart information is invalid");
    }
    return items;
};

/* ------------------------------------------------------------------ */
/* Checkout session creation (POST /payments/checkout)                 */
/* ------------------------------------------------------------------ */

export type CheckoutSessionResult = { url: string; sessionId: string };

/**
 * Creates (or reuses) the Stripe Checkout Session for a Buy Now order.
 *
 * No order or payment document is written here — records only exist after
 * the signed Stripe webhook confirms the payment succeeded. Stock is
 * validated for quoting but reserved exclusively in the webhook.
 */
const createCheckoutSession = async (
    user: SessionUser,
    body: unknown,
): Promise<CheckoutSessionResult> => {
    const input = parseCheckoutBody(body);
    const products = await loadProductsForItems(input.items);
    const itemsMeta = encodeItems(input.items);
    if (itemsMeta.length > 480) {
        throw new HttpError(400, "Too many items for a single checkout session");
    }

    const stripe = getStripe();

    // Duplicate-payment guard: a double click must not mint a second payable
    // session for the same buyer and cart while the first one is still open.
    try {
        const open = await stripe.checkout.sessions.list({ status: "open", limit: 20 });
        const reusable = open.data.find((session) =>
            session.client_reference_id === user.id &&
            session.metadata?.items === itemsMeta,
        );
        if (reusable?.url) {
            return { url: reusable.url, sessionId: reusable.id };
        }
    } catch {
        // Best-effort guard — if the filter is rejected we simply create a
        // fresh session below; webhook idempotency still protects the writes.
    }

    const base = clientBaseUrl();
    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: user.id,
        line_items: products.map((product, index) => ({
            quantity: input.items[index].qty,
            price_data: {
                currency: "usd",
                unit_amount: Math.round(product.price * 100),
                product_data: {
                    name: product.title,
                    ...(typeof product.image === "string" && /^https?:\/\//.test(product.image)
                        ? { images: [product.image] }
                        : {}),
                },
            },
        })),
        metadata: {
            items: itemsMeta,
            address: input.address,
            deliveryDate: input.deliveryDate,
            contactNumber: input.contactNumber,
            method: input.method,
            buyerName: (user.name || user.email || "Buyer").slice(0, 100),
        },
        success_url: `${base}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/browselisting/${products[0]._id}?payment=cancelled`,
    });

    if (!session.url) {
        throw new HttpError(500, "Stripe did not return a checkout URL");
    }
    return { url: session.url, sessionId: session.id };
};

/* ------------------------------------------------------------------ */
/* Webhook — the only writer of order + payment records                */
/* ------------------------------------------------------------------ */

export type WebhookResult = { handled: boolean; detail: string };

/**
 * Signing secrets to accept — `STRIPE_WEBHOOK_SECRET` may hold several
 * comma-separated test-mode secrets (e.g. `stripe listen` and a Dashboard
 * endpoint side by side) so either source verifies.
 */
const webhookSecrets = (): string[] =>
    (process.env.STRIPE_WEBHOOK_SECRET ?? "")
        .split(",")
        .map((secret) => secret.trim())
        .filter((secret) => secret.length > 0);

/**
 * Verifies the `Stripe-Signature` against the raw body and applies the
 * payment events. The frontend success redirect is never trusted: records
 * are written exclusively from here (or from the success-page status
 * check, which verifies with the Stripe API the same way), and only for
 * sessions the Stripe API itself reports as paid.
 */
const handleWebhook = async (
    rawBody: Buffer,
    signature: string | undefined,
): Promise<WebhookResult> => {
    const secrets = webhookSecrets();
    if (secrets.length === 0) {
        throw new HttpError(500, "STRIPE_WEBHOOK_SECRET is not configured");
    }
    if (!signature) {
        throw new HttpError(400, "Missing Stripe-Signature header");
    }

    let event: Stripe.Event | null = null;
    for (const secret of secrets) {
        try {
            event = getStripe().webhooks.constructEvent(rawBody, signature, secret);
            break;
        } catch {
            // Try the next configured secret.
        }
    }
    if (!event) {
        throw new HttpError(400, "Invalid Stripe webhook signature");
    }

    switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
            const payload = event.data.object as Stripe.Checkout.Session;
            // Defence in depth (Stripe fulfillment docs): re-fetch the
            // session from the API and require Stripe's own current
            // `payment_status === "paid"` before any database record exists.
            const session = await getStripe().checkout.sessions.retrieve(payload.id);
            if (session.payment_status !== "paid") {
                // Signature is genuine but money has not settled yet — wait
                // for the paid event instead of recording anything.
                return { handled: false, detail: "Session not paid — nothing recorded" };
            }
            try {
                await recordPaidSession(session);
            } catch (error) {
                // A session created outside this app carries no cart
                // metadata. Acknowledging it avoids endless Stripe retries;
                // genuine failures still surface as 5xx and get retried.
                if (error instanceof HttpError && error.status === 400) {
                    console.error(`[stripe] webhook session ${session.id} refused: ${error.message}`);
                    return { handled: false, detail: `Session not handled — ${error.message}` };
                }
                throw error;
            }
            return { handled: true, detail: "Order and payment recorded" };
        }
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired":
            // Failed or abandoned checkouts must leave no trace: records are
            // only ever created on the success path, so there is nothing to
            // clean up here.
            return { handled: false, detail: `${event.type} — no records created` };
        default:
            return { handled: false, detail: `Ignored event ${event.type}` };
    }
};

/** Extracts the card brand (visa, mastercard, …) when Stripe exposes it. */
const readMethodLabel = (session: Stripe.Checkout.Session, fallback: string): string => {
    const details = (
        session as unknown as { payment_details?: { card?: { brand?: string | null } | null } | null }
    ).payment_details;
    const brand = details?.card?.brand;
    return typeof brand === "string" && brand ? brand.toUpperCase() : fallback;
};

/**
 * Writes the payment pair for a session Stripe confirmed as paid.
 *
 * Idempotency strategy (webhooks arrive at least once):
 *  1. skip entirely when a payment for this session already exists,
 *  2. reuse orders stamped with this session if a previous attempt crashed
 *     between the order and payment writes (no double stock reservation),
 *  3. the unique (stripeSessionId, orderId) index drops any racing insert.
 */
const recordPaidSession = async (session: Stripe.Checkout.Session): Promise<void> => {
    const sessionId = session.id;
    const meta = session.metadata ?? {};

    const existing = await paymentCollection.findOne({ stripeSessionId: sessionId });
    if (existing) return;

    const buyerId = session.client_reference_id ?? "";
    if (!OBJECT_ID.test(buyerId)) {
        throw new HttpError(400, "Checkout session is missing buyer information");
    }

    const items = decodeItems(meta.items);
    const address = (meta.address || "Address on file").slice(0, 500);
    const method = readMethodLabel(session, (meta.method || "Card").slice(0, 50));
    const deliveryDate = meta.deliveryDate || "";
    const contactNumber = meta.contactNumber || "";
    const buyerName = (meta.buyerName || "Buyer").slice(0, 100);

    // Reuse orders from an interrupted earlier attempt; otherwise create them
    // now — this is where stock is reserved (payment already succeeded).
    let orders = await orderCollection.find({ stripeSessionId: sessionId }).toArray();
    if (orders.length === 0) {
        await persistOrders(
            { id: buyerId, name: buyerName },
            items,
            {
                address,
                method,
                deliveryDate,
                contactNumber,
                stripeSessionId: sessionId,
                payment: "completed",
            },
        );
        orders = await orderCollection.find({ stripeSessionId: sessionId }).toArray();
    }
    if (orders.length === 0) {
        throw new HttpError(500, "Payment confirmed but the orders could not be recorded");
    }

    const transactionId =
        typeof session.payment_intent === "string" ? session.payment_intent : sessionId;
    const currency = typeof session.currency === "string" ? session.currency : "usd";
    const now = new Date();

    for (const order of orders) {
        try {
            await paymentCollection.insertOne({
                _id: new ObjectId(),
                orderId: order.orderId,
                productId: order.productId,
                productTitle: order.productName,
                buyerId: order.buyerId,
                buyer: order.buyer,
                sellerId: order.sellerId,
                seller: order.seller,
                transactionId,
                stripeSessionId: sessionId,
                amount: order.amount,
                currency,
                method,
                status: "paid",
                gatewayResponse: {
                    stripePaymentStatus: session.payment_status,
                    stripeSessionStatus: session.status,
                },
                createdAt: now,
                updatedAt: now,
            });
        } catch (error) {
            // A concurrent duplicate delivery already wrote this row.
            const duplicate = (error as { code?: number } | null)?.code === 11000;
            if (!duplicate) throw error;
        }
    }
};

/* ------------------------------------------------------------------ */
/* Read APIs (role scoped on the server from the session)              */
/* ------------------------------------------------------------------ */

/**
 *  - admins see every payment transaction on the platform (any status),
 *  - sellers see the successful payments for their own products,
 *  - buyers only see the successful payments they made.
 *
 * "Successful" includes `refunded`: once an order cancellation flips the
 * payment to `refunded` it must stay visible (the dashboards' Refunded
 * filter and refund totals read from these lists).
 */
const visibilityFilter = (user: SessionUser): Filter<IPayment> => {
    const succeeded: PaymentStatus[] = ["paid", "refunded"];
    if (user.role === "admin") return {};
    if (user.role === "seller") return { sellerId: user.id, status: { $in: succeeded } };
    return { buyerId: user.id, status: { $in: succeeded } };
};

const listPayments = async (user: SessionUser): Promise<PaymentDTO[]> => {
    const payments = await paymentCollection
        .find(visibilityFilter(user))
        .sort({ createdAt: -1 })
        .toArray();
    return payments.map(toPaymentDTO);
};

export type PaymentSessionStatus = {
    status: "paid" | "processing";
    orderIds: string[];
    amount: number;
    currency: string;
    transactionId: string;
    payments: PaymentDTO[];
};

/** Retries a Checkout Session from Stripe, mapping "no such session" to 404. */
const retrieveSession = async (sessionId: string): Promise<Stripe.Checkout.Session> => {
    try {
        return await getStripe().checkout.sessions.retrieve(sessionId);
    } catch (error) {
        if ((error as { code?: string }).code === "resource_missing") {
            throw new HttpError(404, "Checkout session not found");
        }
        throw error;
    }
};

/**
 * Read-only helper for the success page: the browser never creates
 * records itself. When the webhook has not written them yet, the server
 * checks the Checkout Session straight against Stripe — the same
 * `fulfill_checkout` pattern from Stripe's fulfillment docs (retrieve the
 * session by ID, require `payment_status === "paid"`, stay idempotent) —
 * so a slow or unconfigured webhook can never leave the page hanging.
 */
const getSessionStatus = async (
    user: SessionUser,
    sessionId: unknown,
): Promise<PaymentSessionStatus> => {
    if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]{6,}$/.test(sessionId)) {
        throw new HttpError(400, "Invalid checkout session id");
    }

    const readMine = async (): Promise<IPayment[]> => {
        const payments = await paymentCollection.find({ stripeSessionId: sessionId }).toArray();
        if (payments.length === 0) return [];
        const mine = payments.filter(
            (payment) => user.role === "admin" || payment.buyerId === user.id,
        );
        if (mine.length === 0) {
            throw new HttpError(403, "This payment belongs to another account");
        }
        return mine;
    };

    let mine = await readMine();

    if (mine.length === 0) {
        // Nothing recorded yet: ask Stripe directly whether this session
        // was actually paid. Only the session's own buyer (or an admin)
        // may see it or trigger its fulfilment.
        const session = await retrieveSession(sessionId);
        const owner = session.client_reference_id ?? "";
        if (user.role !== "admin" && owner !== user.id) {
            throw new HttpError(403, "This payment belongs to another account");
        }
        if (session.payment_status !== "paid") {
            return {
                status: "processing",
                orderIds: [],
                amount: 0,
                currency: typeof session.currency === "string" ? session.currency : "usd",
                transactionId: "",
                payments: [],
            };
        }
        // Stripe confirms the money arrived — fulfil now, idempotently.
        await recordPaidSession(session);
        mine = await readMine();
        if (mine.length === 0) {
            throw new HttpError(500, "Payment confirmed but the records could not be read");
        }
    }

    return {
        status: "paid",
        orderIds: mine.map((payment) => payment.orderId),
        amount: mine[0]?.amount ?? 0,
        currency: mine[0]?.currency ?? "usd",
        transactionId: mine[0]?.transactionId ?? "",
        payments: mine.map(toPaymentDTO),
    };
};

export default {
    createCheckoutSession,
    handleWebhook,
    listPayments,
    getSessionStatus,
};
