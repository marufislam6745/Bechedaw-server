import type { NextFunction, Request, Response } from "express";
import reviewService from "./review.service.ts";

const listReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const reviews = await reviewService.listReviews(req.user!);
        res.status(200).json({ success: true, data: reviews, message: "Reviews fetched successfully" });
    } catch (error) {
        next(error);
    }
};

const createReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const review = await reviewService.createReview(req.user!, req.body);
        res.status(201).json({ success: true, data: review, message: "Review submitted successfully" });
    } catch (error) {
        next(error);
    }
};

const updateReviewStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const review = await reviewService.updateReviewStatus(req.user!, req.params.id, req.body?.status);
        res.status(200).json({ success: true, data: review, message: "Review status updated successfully" });
    } catch (error) {
        next(error);
    }
};

const updateReviewReply = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const review = await reviewService.updateReviewReply(req.user!, req.params.id, req.body?.reply);
        res.status(200).json({ success: true, data: review, message: "Reply saved successfully" });
    } catch (error) {
        next(error);
    }
};

const deleteReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        await reviewService.deleteReview(req.user!, req.params.id);
        res.status(200).json({ success: true, data: null, message: "Review deleted successfully" });
    } catch (error) {
        next(error);
    }
};

export default {
    listReviews,
    createReview,
    updateReviewStatus,
    updateReviewReply,
    deleteReview,
};
