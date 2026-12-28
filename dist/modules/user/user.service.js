import { ObjectId } from "mongodb";
import { HttpError } from "../../utils/http-error.js";
import { toUserDTO, usercollection } from "./user.model.js";
const isValidId = (id) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
const readStatus = (value) => {
    if (value !== "active" && value !== "suspended") {
        throw new HttpError(400, "Status must be active or suspended");
    }
    return value;
};
const loadAllUser = async () => {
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
const updateUserStatus = async (admin, id, statusValue) => {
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
    const updates = {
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
