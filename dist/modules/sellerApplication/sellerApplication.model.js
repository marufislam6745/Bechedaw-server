import { db } from "../../config/db.js";
const toIsoDate = (value) => value ? new Date(value).toISOString() : new Date(0).toISOString();
export const toSellerApplicationDTO = (application) => ({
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
export const sellerApplicationCollection = db.collection("sellerApplications");
/** One pending application per applicant — enforced here as well as in the service. */
void sellerApplicationCollection
    .createIndex({ applicantId: 1 }, {
    name: "applicant_one_pending",
    unique: true,
    partialFilterExpression: { status: "pending" },
})
    .catch((error) => console.error("sellerApplications index:", error));
