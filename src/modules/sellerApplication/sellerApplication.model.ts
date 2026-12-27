import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/**
 * Review states of a "Become a Seller" application.
 *
 * Applications start `pending`, are moved to `approved` (which promotes the
 * applicant's account to the `seller` role) or `rejected` (role untouched)
 * by an admin. A rejected applicant may submit a brand new application.
 */
export type SellerApplicationStatus = "pending" | "approved" | "rejected";

/** Raw document stored in the MongoDB `sellerApplications` collection. */
export interface ISellerApplication {
    _id: ObjectId;
    /** `user` document id of the applicant at submission time. */
    applicantId: string;
    /** Snapshot of the applicant so the admin list survives name changes. */
    applicantName: string;
    applicantEmail: string;
    businessName: string;
    description: string;
    /** Public URL of the uploaded NID/document, served from `/uploads`. */
    documentUrl: string;
    /** Original file name chosen by the applicant. */
    documentName: string;
    /** Uploaded file size in bytes. */
    documentSize: number;
    status: SellerApplicationStatus;
    /** Optional admin note, stored with the decision (shown to the applicant). */
    note?: string;
    reviewedAt?: Date;
    reviewedById?: string;
    reviewedByName?: string;
    createdAt: Date;
    updatedAt: Date;
}

/** Serialised shape returned by the seller application API. */
export interface SellerApplicationDTO {
    id: string;
    applicantId: string;
    applicantName: string;
    applicantEmail: string;
    businessName: string;
    description: string;
    documentUrl: string;
    documentName: string;
    documentSize: number;
    status: SellerApplicationStatus;
    note: string | null;
    reviewedAt: string | null;
    reviewedByName: string | null;
    createdAt: string;
    updatedAt: string;
}

const toIsoDate = (value: Date | string | undefined): string =>
    value ? new Date(value).toISOString() : new Date(0).toISOString();

export const toSellerApplicationDTO = (application: ISellerApplication): SellerApplicationDTO => ({
    id: String(application._id),
    applicantId: application.applicantId,
    applicantName: application.applicantName,
    applicantEmail: application.applicantEmail,
    businessName: application.businessName,
    description: application.description,
    documentUrl: application.documentUrl,
    documentName: application.documentName,
    documentSize: application.documentSize,
    status: application.status,
    note: application.note ?? null,
    reviewedAt: application.reviewedAt ? toIsoDate(application.reviewedAt) : null,
    reviewedByName: application.reviewedByName ?? null,
    createdAt: toIsoDate(application.createdAt),
    updatedAt: toIsoDate(application.updatedAt),
});

export const sellerApplicationCollection: Collection<ISellerApplication> =
    db.collection<ISellerApplication>("sellerApplications");

/** One pending application per applicant — enforced here as well as in the service. */
void sellerApplicationCollection
    .createIndex(
        { applicantId: 1 },
        {
            name: "applicant_one_pending",
            unique: true,
            partialFilterExpression: { status: "pending" },
        },
    )
    .catch((error) => console.error("sellerApplications index:", error));
