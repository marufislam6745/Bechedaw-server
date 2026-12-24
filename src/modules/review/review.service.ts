import { ObjectId, type Filter } from "mongodb";
import type { SessionUser } from "../../middleware/auth.ts";
import { HttpError } from "../../utils/http-error.ts";
import { productCollection } from "../product/product.model.ts";
import { usercollection } from "../user/user.model.ts";
import {
    reviewCollection,
    toReviewDTO,
    type IReview,
    type ReviewDTO,
    type ReviewStatus,
    type ReviewTargetType,
} from "./review.model.ts";

const isObjectId = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);

const readRating = (value: unknown): number => {
    const rating = typeof value === "string" ? Number(value) : value;
    if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new HttpError(400, "Rating must be a whole number between 1 and 5");
    }
    return rating;
};

const readComment = (value: unknown): string => {
    if (typeof value !== "string" || !value.trim()) {
        throw new HttpError(400, "Comment is required");
    }
    const comment = value.trim();
    if (comment.length < 3) {
        throw new HttpError(400, "Comment must be at least 3 characters long");
    }
    if (comment.length > 1000) {
        throw new HttpError(400, "Comment must be 1000 characters or fewer");
    }
    return comment;
};

const readReply = (value: unknown): string => {
    if (value === undefined || value === null || value === "") return "";
    if (typeof value !== "string") {
        throw new HttpError(400, "Reply must be a string");
    }
    const reply = value.trim();
    if (reply.length > 1000) {
        throw new HttpError(400, "Reply must be 1000 characters or fewer");
    }
    return reply;
};

const readTargetType = (value: unknown): ReviewTargetType => {
    if (value === undefined || value === null || value === "") return "product";
    if (value !== "product" && value !== "seller") {
        throw new HttpError(400, "Target must be product or seller");
    }
    return value;
};

const readStatus = (value: unknown): ReviewStatus => {
    if (value !== "published" && value !== "pending" && value !== "flagged") {
        throw new HttpError(400, "Status must be published, pending or flagged");
    }
    return value;
};

const findReviewById = async (id: unknown): Promise<IReview> => {
    if (!isObjectId(id)) {
        throw new HttpError(404, "Review not found");
    }
    const review = await reviewCollection.findOne({ _id: new ObjectId(id) });
    if (!review) {
        throw new HttpError(404, "Review not found");
    }
    return review;
};

/** A review may be moderated by an admin or by the seller who owns the product. */
const assertModerator = (user: SessionUser, review: IReview): void => {
    if (user.role === "admin" || review.sellerId === user.id) return;
    throw new HttpError(403, "You can only moderate reviews on your own products");
};

/**
 * Visibility is derived from the session on the server:
 *  - admins see every review on the platform,
 *  - sellers see reviews left on their own products plus the reviews they
 *    wrote themselves,
 *  - buyers only see the reviews they wrote.
 */
const visibilityFilter = (user: SessionUser): Filter<IReview> => {
    if (user.role === "admin") return {};
    if (user.role === "seller") {
        return { $or: [{ sellerId: user.id }, { authorId: user.id }] };
    }
    return { authorId: user.id };
};

const listReviews = async (user: SessionUser): Promise<ReviewDTO[]> => {
    const reviews = await reviewCollection
        .find(visibilityFilter(user))
        .sort({ createdAt: -1 })
        .toArray();
    return reviews.map(toReviewDTO);
};

const createReview = async (user: SessionUser, body: unknown): Promise<ReviewDTO> => {
    if (!body || typeof body !== "object") {
        throw new HttpError(400, "Request body must be an object");
    }
    const data = body as Record<string, unknown>;

    if (!isObjectId(data.productId)) {
        throw new HttpError(404, "Product not found");
    }
    const product = await productCollection.findOne({ _id: new ObjectId(data.productId) });
    if (!product) {
        throw new HttpError(404, "Product not found");
    }

    const rating = readRating(data.rating);
    const comment = readComment(data.comment);
    const targetType = readTargetType(data.targetType);

    const existing = await reviewCollection.findOne({
        authorId: user.id,
        productId: String(product._id),
        targetType,
    });
    if (existing) {
        throw new HttpError(409, "You have already reviewed this product");
    }

    // Real signal: whether the reviewer's email address is verified.
    const author = isObjectId(user.id)
        ? await usercollection.findOne({ _id: new ObjectId(user.id) })
        : null;

    // Older seed products were written without seller fields, so fall back to
    // safe strings instead of persisting `undefined` relationships.
    const sellerId = typeof product.sellerId === "string" ? product.sellerId : "";
    const seller =
        typeof product.seller === "string" && product.seller.trim()
            ? product.seller
            : "Unknown seller";
    const productName = targetType === "seller" ? seller : product.title;

    const now = new Date();
    const review: IReview = {
        _id: new ObjectId(),
        productId: String(product._id),
        productName,
        sellerId,
        seller,
        authorId: user.id,
        author: user.name || user.email || "Bechedaw user",
        rating,
        comment,
        status: "published",
        verified: author?.emailVerified === true,
        targetType,
        createdAt: now,
        updatedAt: now,
    };

    await reviewCollection.insertOne(review);
    return toReviewDTO(review);
};

const updateReviewStatus = async (
    user: SessionUser,
    id: unknown,
    statusValue: unknown
): Promise<ReviewDTO> => {
    const status = readStatus(statusValue);
    const review = await findReviewById(id);
    assertModerator(user, review);

    await reviewCollection.updateOne(
        { _id: review._id },
        { $set: { status, updatedAt: new Date() } },
    );

    const updated = await reviewCollection.findOne({ _id: review._id });
    if (!updated) {
        throw new HttpError(404, "Review not found");
    }
    return toReviewDTO(updated);
};

const updateReviewReply = async (
    user: SessionUser,
    id: unknown,
    replyValue: unknown
): Promise<ReviewDTO> => {
    const reply = readReply(replyValue);
    const review = await findReviewById(id);
    assertModerator(user, review);

    await reviewCollection.updateOne(
        { _id: review._id },
        { $set: { reply, updatedAt: new Date() } },
    );

    const updated = await reviewCollection.findOne({ _id: review._id });
    if (!updated) {
        throw new HttpError(404, "Review not found");
    }
    return toReviewDTO(updated);
};

const deleteReview = async (user: SessionUser, id: unknown): Promise<void> => {
    const review = await findReviewById(id);

    const isAuthor = review.authorId === user.id;
    const isOwner = review.sellerId === user.id;
    if (!isAuthor && !isOwner && user.role !== "admin") {
        throw new HttpError(403, "You can only delete your own reviews");
    }

    await reviewCollection.deleteOne({ _id: review._id });
};

export default {
    listReviews,
    createReview,
    updateReviewStatus,
    updateReviewReply,
    deleteReview,
};
