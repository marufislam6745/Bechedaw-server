import express from "express";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { requireAdmin, requireAuth } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import sellerApplicationController from "./sellerApplication.controller.ts";

export const sellerApplicationRouter = express.Router();

/* --------------------------------------------------------------- uploads */

/** Where NID / document uploads land — served publicly from `/uploads`. */
const uploadsDir = path.resolve(process.cwd(), "uploads", "seller-documents");

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);
const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
]);
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
        fs.mkdirSync(uploadsDir, { recursive: true });
        callback(null, uploadsDir);
    },
    filename: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase() || ".bin";
        const applicant = req.user?.id.replace(/[^0-9a-zA-Z]/g, "") ?? "applicant";
        const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        callback(null, `doc-${applicant}-${unique}${extension}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
    fileFilter: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(extension) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
            callback(
                new HttpError(400, "Document must be a JPG, PNG or WebP image or a PDF"),
            );
            return;
        }
        callback(null, true);
    },
});

/** Wraps multer so size/type failures surface as clean 400s, not 500s. */
const uploadDocument = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
): void => {
    upload.single("document")(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }
        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? "Document must be 5MB or smaller"
                    : error.message;
            next(new HttpError(400, message));
            return;
        }
        next(error);
    });
};

/* --------------------------------------------------------------- routes */

// Applicants submit their own application (multipart: businessName,
// description and the `document` file).
sellerApplicationRouter.post("/", requireAuth, uploadDocument, sellerApplicationController.createApplication);

// The caller's latest application — drives the status card on
// /dashboard/user/become-seller.
sellerApplicationRouter.get("/mine", requireAuth, sellerApplicationController.getMyApplication);

// Admin list with applicant details and uploaded documents.
sellerApplicationRouter.get("/", requireAdmin, sellerApplicationController.listApplications);

// Admin decision: approve (promotes the account to seller) or reject
// (keeps the role and notifies the applicant).
sellerApplicationRouter.patch("/:id/status", requireAdmin, sellerApplicationController.reviewApplication);
