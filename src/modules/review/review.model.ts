import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type ReviewStatus = "published" | "pending" | "flagged";
export type ReviewTargetType = "product" | "seller";

/**
 * Review document as stored in the `reviews` collection.
 *
 * The user, product and seller relationships are all denormalised so every
 * dashboard can filter without extra joins: `authorId` (who wrote it),
 * `productId` + `productName` (what it is about) and `sellerId` + `seller`
 * (the store that owns the reviewed product).
 */
export interface IReview {
    _id: ObjectId;
    productId: string;
    productName: string;
    sellerId: string;
    seller: string;
    authorId: string;
    author: string;
    rating: number;
    comment: string;
    status: ReviewStatus;
    reply?: string;
    verified: boolean;
    targetType: ReviewTargetType;
    createdAt: Date;
    updatedAt: Date;
}

/** Serialised shape returned by the review API (mirrors the client `Review` type). */
export interface ReviewDTO {
    id: string;
    productId: string;
    productName: string;
    sellerId: string;
    seller: string;
    author: string;
    authorId: string;
    rating: number;
    date: string;
    comment: string;
    status: ReviewStatus;
    reply?: string;
    verified: boolean;
    targetType: ReviewTargetType;
    createdAt: string;
    updatedAt: string;
}

const toIsoDate = (value: Date | string): string => new Date(value).toISOString();

export const toReviewDTO = (review: IReview): ReviewDTO => ({
    id: String(review._id),
    productId: review.productId,
    productName: review.productName || "Product",
    sellerId: review.sellerId || "",
    seller: review.seller || "Unknown seller",
    author: review.author || "Bechedaw user",
    authorId: review.authorId,
    rating: review.rating,
    date: toIsoDate(review.createdAt),
    comment: review.comment,
    status: review.status,
    reply: review.reply,
    verified: review.verified,
    targetType: review.targetType,
    createdAt: toIsoDate(review.createdAt),
    updatedAt: toIsoDate(review.updatedAt),
});

export const reviewCollection: Collection<IReview> = db.collection<IReview>("reviews");
