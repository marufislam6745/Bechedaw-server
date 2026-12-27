import { ObjectId } from "mongodb";
import type { SessionUser } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import { toUserDTO, usercollection, type AccountStatus, type IUser, type UserDTO } from "./user.model.ts";

const isValidId = (id: unknown): id is string =>
    typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);

const readStatus = (value: unknown): AccountStatus => {
    if (value !== "active" && value !== "suspended") {
        throw new HttpError(400, "Status must be active or suspended");
    }
    return value;
};

const loadAllUser = async (): Promise<UserDTO[]> => {
    const users = await usercollection.find({}).sort({ createdAt: -1 }).toArray();
    return users.map(toUserDTO);
};

/**
 * Sets the single `status` field of an account: admins suspend/reactivate
 * accounts and activate `pending` sellers from here (guarded by
 * `requireAdmin` on the route). Nobody may suspend their own account, so
 * the platform always keeps an active admin. Both the Next.js route guards
 * and the `requireSeller` API middleware read `status` per request, so a
 * `pending` → `active` change unlocks the Seller Dashboard on the seller's
 * very next request.
 */
const updateUserStatus = async (
    admin: SessionUser,
    id: unknown,
    statusValue: unknown
): Promise<UserDTO> => {
    const status = readStatus(statusValue);

    if (!isValidId(id)) {
        throw new HttpError(404, "User not found");
    }
    if (id === admin.id && status === "suspended") {
        throw new HttpError(400, "You cannot suspend your own account");
    }

    const user = await usercollection.findOne({ _id: new ObjectId(id) });
    if (!user) {
        throw new HttpError(404, "User not found");
    }

    const updates: Partial<Pick<IUser, "status" | "updatedAt">> = {
        status,
        updatedAt: new Date(),
    };
    await usercollection.updateOne({ _id: user._id }, { $set: updates });

    const updated = await usercollection.findOne({ _id: user._id });
    if (!updated) {
        throw new HttpError(404, "User not found");
    }
    return toUserDTO(updated);
};

export default {
    loadAllUser,
    updateUserStatus,
};
