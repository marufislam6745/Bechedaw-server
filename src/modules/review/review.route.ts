import express from "express";
import { requireAuth } from "../../middleware/auth.ts";
import reviewController from "./review.controller.ts";

export const reviewRouter = express.Router();

// Visibility (admin = all, seller = own products, user = own reviews) is
// derived from the session inside the service.
reviewRouter.get("/", requireAuth, reviewController.listReviews);
reviewRouter.post("/", requireAuth, reviewController.createReview);
reviewRouter.patch("/:id/status", requireAuth, reviewController.updateReviewStatus);
reviewRouter.patch("/:id/reply", requireAuth, reviewController.updateReviewReply);
reviewRouter.delete("/:id", requireAuth, reviewController.deleteReview);
