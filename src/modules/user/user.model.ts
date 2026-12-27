import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type AccountStatus = "active" | "suspended";
export type UserRole = "user" | "seller" | "admin";
/** Set by the admin seller-application approval flow (only ever `approved`). */
export type SellerStatus = "pending" | "approved" | "rejected";

/** Raw `user` document as stored by better-auth (plus the admin status field). */
export interface IUser {
    _id: ObjectId;
    name: string;
    email: string;
    emailVerified?: boolean;
    createdAt: Date;
    updatedAt: Date;
    role?: string;
    status?: AccountStatus;
    /** Written when a seller application is approved (role becomes `seller`). */
    sellerStatus?: SellerStatus;
}

/** Serialised shape returned by the user API. */
export interface UserDTO {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    status: AccountStatus;
    sellerStatus: SellerStatus | null;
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
    status: user.status === "suspended" ? "suspended" : "active",
    sellerStatus: user.sellerStatus ?? null,
    emailVerified: user.emailVerified === true,
    createdAt: toIsoDate(user.createdAt),
    updatedAt: toIsoDate(user.updatedAt),
});

export const usercollection: Collection<IUser> = db.collection<IUser>("user");
