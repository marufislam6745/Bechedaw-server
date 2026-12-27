import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/**
 * Single lifecycle field stored on the `user` document as `status`:
 * - `pending`   — registered with the seller role, awaiting admin activation
 *                 (blocked from seller features until then)
 * - `active`    — normal, fully enabled account
 * - `suspended` — locked out everywhere until an admin reactivates it
 */
export type AccountStatus = "active" | "suspended" | "pending";
export type UserRole = "user" | "seller" | "admin";

/** Raw `user` document as stored by better-auth (plus the admin status field). */
export interface IUser {
    _id: ObjectId;
    name: string;
    email: string;
    emailVerified?: boolean;
    createdAt: Date;
    updatedAt: Date;
    role?: string;
    /**
     * The one and only account state. `pending` is written automatically
     * when an account registers with the seller role; admins flip it to
     * `active` from the All Sellers dashboard.
     */
    status?: AccountStatus;
}

/** Serialised shape returned by the user API. */
export interface UserDTO {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    status: AccountStatus;
    emailVerified: boolean;
    createdAt: string;
    updatedAt: string;
}

const toIsoDate = (value: Date | string | undefined): string =>
    value ? new Date(value).toISOString() : new Date(0).toISOString();

const toRole = (role: unknown): UserRole =>
    role === "seller" || role === "admin" ? role : "user";

export const toUserDTO = (user: IUser): UserDTO => ({
    id: String(user._id),
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
    role: toRole(user.role),
    status:
        user.status === "suspended"
            ? "suspended"
            : user.status === "pending"
              ? "pending"
              : "active",
    emailVerified: user.emailVerified === true,
    createdAt: toIsoDate(user.createdAt),
    updatedAt: toIsoDate(user.updatedAt),
});

export const usercollection: Collection<IUser> = db.collection<IUser>("user");
