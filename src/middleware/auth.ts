import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.ts";
import { HttpError } from "../utils/http-error.ts";

const SESSION_COOKIE_NAME = "better-auth.session_token";

/**
 * The single account lifecycle field on the `user` document: `active` and
 * `suspended` gate every dashboard, `pending` additionally blocks sellers
 * from the Seller Dashboard until an admin activates them.
 */
export type AccountStatus = "active" | "suspended" | "pending";

export interface SessionUser {
    id: string;
    email: string;
    name: string;
    role: string;
    /** Lifecycle state stored on the `user` document (defaults to active). */
    status: AccountStatus;
}

declare global {
    namespace Express {
        interface Request {
            user?: SessionUser;
        }
    }
}

/**
 * Reads the better-auth session cookie value (raw, still percent-encoded).
 */
const readSessionCookie = (req: Request): string | null => {
    const header = req.headers.cookie;
    if (!header) return null;

    for (const pair of header.split(";")) {
        const separator = pair.indexOf("=");
        if (separator === -1) continue;
        const key = pair.slice(0, separator).trim();
        if (key !== SESSION_COOKIE_NAME) continue;
        return pair.slice(separator + 1).trim();
    }
    return null;
};

/**
 * better-auth signs cookies as encodeURIComponent(token + "." + base64(HMAC-SHA256(token, secret))).
 * Verifies the signature in constant time and returns the raw session token.
 */
const readSignedToken = (rawCookie: string): string | null => {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret) {
        throw new HttpError(500, "BETTER_AUTH_SECRET is not configured");
    }

    let decoded: string;
    try {
        decoded = decodeURIComponent(rawCookie);
    } catch {
        return null;
    }

    const separator = decoded.lastIndexOf(".");
    if (separator <= 0) return null;

    const token = decoded.slice(0, separator);
    const signature = decoded.slice(separator + 1);
    if (signature.length !== 44 || !signature.endsWith("=")) return null;

    const expected = createHmac("sha256", secret).update(token).digest("base64");
    const actualBuffer = Buffer.from(signature, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");
    if (actualBuffer.length !== expectedBuffer.length) return null;
    if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null;

    return token;
};

const toObjectId = (value: unknown): ObjectId | null => {
    if (value instanceof ObjectId) return value;
    if (typeof value === "string" && ObjectId.isValid(value)) return new ObjectId(value);
    return null;
};

/**
 * Resolves the signed-in better-auth user from the request cookie by
 * verifying the session token against MongoDB (same Assignment_10 database).
 */
export const resolveSessionUser = async (req: Request): Promise<SessionUser | null> => {
    const rawCookie = readSessionCookie(req);
    if (!rawCookie) return null;

    const token = readSignedToken(rawCookie);
    if (!token) return null;

    const session = await db.collection("session").findOne({
        token,
        expiresAt: { $gt: new Date() },
    });
    if (!session) return null;

    const userId = toObjectId(session.userId);
    if (!userId) return null;

    const user = await db.collection("user").findOne({ _id: userId });
    if (!user) return null;

    return {
        id: String(user._id),
        email: typeof user.email === "string" ? user.email : "",
        name: typeof user.name === "string" ? user.name : "",
        role: typeof user.role === "string" && user.role ? user.role : "customer",
        status:
            user.status === "suspended"
                ? "suspended"
                : user.status === "pending"
                  ? "pending"
                  : "active",
    };
};

/** Suspended accounts lose access to every protected API immediately. */
const rejectIfSuspended = (user: SessionUser, res: Response): boolean => {
    if (user.status !== "suspended") return false;
    res.status(403).json({
        success: false,
        data: null,
        message: "This account is suspended. Contact the administrator to restore access.",
    });
    return true;
};

export const requireAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const user = await resolveSessionUser(req);
        if (!user) {
            res.status(401).json({ success: false, data: null, message: "Authentication required" });
            return;
        }
        if (rejectIfSuspended(user, res)) return;
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};

export const requireSeller = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const user = await resolveSessionUser(req);
        if (!user) {
            res.status(401).json({ success: false, data: null, message: "Authentication required" });
            return;
        }
        if (rejectIfSuspended(user, res)) return;
        if (user.role !== "seller" && user.role !== "admin") {
            res.status(403).json({ success: false, data: null, message: "Seller access required" });
            return;
        }
        // Registered sellers wait in `pending` until an admin activates them
        // before they may use any seller-only feature (product publishing, ...).
        if (user.role === "seller" && user.status === "pending") {
            res.status(403).json({
                success: false,
                data: null,
                message: "Your seller account is pending activation — an admin must set your status to active.",
            });
            return;
        }
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};

export const requireAdmin = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const user = await resolveSessionUser(req);
        if (!user) {
            res.status(401).json({ success: false, data: null, message: "Authentication required" });
            return;
        }
        if (rejectIfSuspended(user, res)) return;
        if (user.role !== "admin") {
            res.status(403).json({ success: false, data: null, message: "Admin access required" });
            return;
        }
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};
