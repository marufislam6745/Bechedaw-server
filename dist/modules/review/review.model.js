import { db } from "../../config/db.js";
const toIsoDate = (value) => new Date(value).toISOString();
export const toReviewDTO = (review) => ({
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
export const reviewCollection = db.collection("reviews");
