import express from "express";
import { requireAuth } from "../../middleware/auth.js";
import reviewController from "./review.controller.js";
export const reviewRouter = express.Router();
// Visibility (admin = all, seller = own products, user = own reviews) is
// derived from the session inside the service.
reviewRouter.get("/", requireAuth, reviewController.listReviews);
reviewRouter.post("/", requireAuth, reviewController.createReview);
reviewRouter.patch("/:id/status", requireAuth, reviewController.updateReviewStatus);
reviewRouter.patch("/:id/reply", requireAuth, reviewController.updateReviewReply);
reviewRouter.delete("/:id", requireAuth, reviewController.deleteReview);
