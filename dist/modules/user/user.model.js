import { db } from "../../config/db.js";
const toIsoDate = (value) => value ? new Date(value).toISOString() : new Date(0).toISOString();
const toRole = (role) => role === "seller" || role === "admin" ? role : "user";
export const toUserDTO = (user) => ({
    id: String(user._id),
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
    role: toRole(user.role),
    status: user.status === "suspended"
        ? "suspended"
        : user.status === "pending"
            ? "pending"
            : "active",
    emailVerified: user.emailVerified === true,
    createdAt: toIsoDate(user.createdAt),
    updatedAt: toIsoDate(user.updatedAt),
});
export const usercollection = db.collection("user");
