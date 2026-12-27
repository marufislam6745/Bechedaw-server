import { ObjectId } from "mongodb";
import type { SessionUser } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import notificationService from "../notification/notification.service.ts";
import { toUserDTO, usercollection } from "../user/user.model.ts";
import type { UserDTO } from "../user/user.model.ts";
import {
    sellerApplicationCollection,
    toSellerApplicationDTO,
    type ISellerApplication,
    type SellerApplicationDTO,
    type SellerApplicationStatus,
} from "./sellerApplication.model.ts";

/** Upload attached to the application (multer writes it to /uploads). */
export interface ApplicationDocument {
    /** Public URL path, e.g. `/uploads/seller-documents/doc-…jpg`. */
    url: string;
    /** Original file name. */
    name: string;
    /** Size in bytes. */
    size: number;
}

const isValidId = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);

const readString = (value: unknown, field: string, min: number, max: number): string => {
    if (typeof value !== "string" || !value.trim()) {
        throw new HttpError(400, `${field} is required`);
    }
    const trimmed = value.trim();
    if (trimmed.length < min) {
        throw new HttpError(400, `${field} must be at least ${min} characters`);
    }
    if (trimmed.length > max) {
        throw new HttpError(400, `${field} must be ${max} characters or fewer`);
    }
    return trimmed;
};

/**
 * Reads the NID/document from the multipart upload, falling back to an
 * explicit `documentUrl` field so the endpoint also works without multipart.
 */
const readDocument = (file: Express.Multer.File | undefined, body: unknown): ApplicationDocument => {
    if (file) {
        return {
            url: `/uploads/seller-documents/${file.filename}`,
            name: file.originalname.slice(0, 120),
            size: file.size,
        };
    }
    const data = (body ?? {}) as Record<string, unknown>;
    if (typeof data.documentUrl === "string" && /^https?:\/\//.test(data.documentUrl.trim())) {
        return { url: data.documentUrl.trim(), name: "Uploaded document", size: 0 };
    }
    throw new HttpError(400, "NID / document upload is required");
};

/**
 * Applicants must be regular buyers: sellers already run a store and admins
 * moderate the platform, so neither may apply.
 */
const assertCanApply = async (user: SessionUser): Promise<void> => {
    if (user.role === "admin") {
        throw new HttpError(403, "Admin accounts cannot apply to become a seller");
    }
    if (user.role === "seller") {
        throw new HttpError(403, "You are already a seller");
    }
    const account = await usercollection.findOne({ _id: new ObjectId(user.id) });
    if (!account) {
        throw new HttpError(404, "Account not found");
    }
    if (account.role === "seller") {
        throw new HttpError(403, "You are already a seller");
    }
};

/**
 * Submits a new application as `pending`.
 *
 * Duplicate guard: only one application may be pending at a time (a rejected
 * applicant is free to reapply). The partial unique index on
 * `{applicantId}` where `status: "pending"` backs this up against races.
 */
const createApplication = async (
    user: SessionUser,
    body: unknown,
    file: Express.Multer.File | undefined,
): Promise<SellerApplicationDTO> => {
    await assertCanApply(user);

    const businessName = readString(
        (body as Record<string, unknown> | undefined)?.businessName,
        "Business name",
        3,
        120,
    );
    const description = readString(
        (body as Record<string, unknown> | undefined)?.description,
        "Description",
        10,
        2000,
    );
    const document = readDocument(file, body);

    const pending = await sellerApplicationCollection.findOne({
        applicantId: user.id,
        status: "pending",
    });
    if (pending) {
        throw new HttpError(409, "You already have a pending application");
    }
    const approved = await sellerApplicationCollection.findOne({
        applicantId: user.id,
        status: "approved",
    });
    if (approved) {
        throw new HttpError(409, "You already have an approved application");
    }

    const now = new Date();
    const application: ISellerApplication = {
        _id: new ObjectId(),
        applicantId: user.id,
        applicantName: user.name || user.email || "Applicant",
        applicantEmail: user.email,
        businessName,
        description,
        documentUrl: document.url,
        documentName: document.name,
        documentSize: document.size,
        status: "pending",
        createdAt: now,
        updatedAt: now,
    };

    try {
        await sellerApplicationCollection.insertOne(application);
    } catch (error) {
        // Partial unique index race: somebody else filed a pending application
        // between our check and the insert.
        if ((error as { code?: number } | null)?.code === 11000) {
            throw new HttpError(409, "You already have a pending application");
        }
        throw error;
    }

    return toSellerApplicationDTO(application);
};

/** The caller's latest application (pending, approved or rejected), or null. */
const getMyApplication = async (user: SessionUser): Promise<SellerApplicationDTO | null> => {
    const application = await sellerApplicationCollection
        .findOne({ applicantId: user.id }, { sort: { createdAt: -1 } });
    return application ? toSellerApplicationDTO(application) : null;
};

/** Every application on the platform, newest first (admins only). */
const listApplications = async (): Promise<SellerApplicationDTO[]> => {
    const applications = await sellerApplicationCollection
        .find({})
        .sort({ createdAt: -1 })
        .toArray();
    return applications.map(toSellerApplicationDTO);
};

/** Reads the optional admin note attached to a decision. */
const readNote = (body: unknown): string | undefined => {
    const data = (body ?? {}) as Record<string, unknown>;
    if (data.note === undefined || data.note === null || data.note === "") return undefined;
    if (typeof data.note !== "string") {
        throw new HttpError(400, "Note must be a string");
    }
    const note = data.note.trim();
    if (note.length > 500) {
        throw new HttpError(400, "Note must be 500 characters or fewer");
    }
    return note || undefined;
};

const readDecision = (value: unknown): SellerApplicationStatus => {
    if (value !== "approved" && value !== "rejected") {
        throw new HttpError(400, "Status must be approved or rejected");
    }
    return value;
};

/**
 * Admin review of a pending application.
 *
 * - `approved`: the application is stored as approved AND the applicant's
 *   account is promoted from `user` to `seller` with `sellerStatus: approved`
 *   (the session picks the new role up on the next request).
 * - `rejected`: the applicant's role is left untouched and a rejection
 *   notification is written to their notification feed.
 *
 * Returns the updated application together with the applicant's user record
 * so the admin UI can refresh its account list without a second round trip.
 */
const reviewApplication = async (
    admin: SessionUser,
    id: unknown,
    body: unknown,
): Promise<{ application: SellerApplicationDTO; user: UserDTO | null }> => {
    if (!isValidId(id)) {
        throw new HttpError(404, "Application not found");
    }
    const status = readDecision((body as Record<string, unknown> | undefined)?.status);
    const note = readNote(body);

    const application = await sellerApplicationCollection.findOne({ _id: new ObjectId(id) });
    if (!application) {
        throw new HttpError(404, "Application not found");
    }
    if (application.status !== "pending") {
        throw new HttpError(400, "Only pending applications can be reviewed");
    }

    const applicant = await usercollection.findOne({
        _id: new ObjectId(application.applicantId),
    });
    if (!applicant) {
        throw new HttpError(404, "Applicant account no longer exists");
    }

    const now = new Date();
    const decision = {
        status,
        ...(note ? { note } : {}),
        reviewedAt: now,
        reviewedById: admin.id,
        reviewedByName: admin.name || admin.email || "Admin",
        updatedAt: now,
    };

    if (status === "approved") {
        // Two collections, one decision: promote the account first so a
        // failure here never leaves an approved application without a seller.
        await usercollection.updateOne(
            { _id: applicant._id },
            {
                $set: {
                    role: "seller",
                    sellerStatus: "approved",
                    updatedAt: now,
                },
            },
        );
        await sellerApplicationCollection.updateOne(
            { _id: application._id },
            { $set: decision },
        );
        await notificationService.notify({
            userId: applicant._id.toString(),
            title: "Seller application approved 🎉",
            message: `Your application for “${application.businessName}” was approved. Your account is now a seller — welcome aboard!`,
            type: "seller_application",
            link: "/dashboard/seller",
        });
    } else {
        // Rejection: role stays exactly as it was; only the application and
        // the applicant's notification feed change.
        await sellerApplicationCollection.updateOne(
            { _id: application._id },
            { $set: decision },
        );
        await notificationService.notify({
            userId: applicant._id.toString(),
            title: "Seller application rejected",
            message: note
                ? `Your application for “${application.businessName}” was rejected: ${note} You can fix the details and apply again.`
                : `Your application for “${application.businessName}” was rejected. You can update your details and apply again.`,
            type: "seller_application",
            link: "/dashboard/user/become-seller",
        });
    }

    const updated = await sellerApplicationCollection.findOne({ _id: application._id });
    if (!updated) {
        throw new HttpError(404, "Application not found");
    }
    const refreshedApplicant = await usercollection.findOne({ _id: applicant._id });

    return {
        application: toSellerApplicationDTO(updated),
        user: refreshedApplicant ? toUserDTO(refreshedApplicant) : null,
    };
};

export default {
    createApplication,
    getMyApplication,
    listApplications,
    reviewApplication,
};
