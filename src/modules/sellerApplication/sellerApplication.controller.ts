import type { NextFunction, Request, Response } from "express";
import sellerApplicationService from "./sellerApplication.service.ts";

/** POST /seller-applications — multipart form with a `document` file. */
const createApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const application = await sellerApplicationService.createApplication(
            req.user!,
            req.body,
            req.file,
        );
        res.status(201).json({
            success: true,
            data: application,
            message: "Application submitted — we will review it shortly",
        });
    } catch (error) {
        next(error);
    }
};

/** GET /seller-applications/mine — the caller's latest application (or null). */
const getMyApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const application = await sellerApplicationService.getMyApplication(req.user!);
        res.status(200).json({
            success: true,
            data: application,
            message: application ? "Application fetched successfully" : "No application yet",
        });
    } catch (error) {
        next(error);
    }
};

/** GET /seller-applications — every application, newest first (admins). */
const listApplications = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const applications = await sellerApplicationService.listApplications();
        res.status(200).json({
            success: true,
            data: applications,
            message: "Applications fetched successfully",
        });
    } catch (error) {
        next(error);
    }
};

/** PATCH /seller-applications/:id/status — approve or reject (admins). */
const reviewApplication = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const result = await sellerApplicationService.reviewApplication(
            req.user!,
            req.params.id,
            req.body,
        );
        res.status(200).json({
            success: true,
            data: result,
            message:
                result.application.status === "approved"
                    ? "Application approved — the applicant is now a seller"
                    : "Application rejected — the applicant has been notified",
        });
    } catch (error) {
        next(error);
    }
};

export default {
    createApplication,
    getMyApplication,
    listApplications,
    reviewApplication,
};
