import type { Collection, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type ProductCondition = "new" | "used";
export type ProductStatus = "active" | "inactive";

export interface IProduct {
    _id: ObjectId;
    title: string;
    description: string;
    price: number;
    category: string;
    condition: ProductCondition;
    image: string;
    location: string;
    quantity: number;
    sellerId: string;
    seller: string;
    status: ProductStatus;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProductDTO {
    id: string;
    title: string;
    description: string;
    price: number;
    category: string;
    condition: ProductCondition;
    image: string;
    location: string;
    quantity: number;
    sellerId: string;
    seller: string;
    status: ProductStatus;
    createdAt: string;
    updatedAt: string;
}

 const toIsoDate = (value: Date): string => new Date(value).toISOString();

export const toProductDTO = (product: IProduct): ProductDTO => ({
    id: String(product._id),
    title: product.title,
    description: product.description,
    price: product.price,
    category: product.category,
    condition: product.condition,
    image: product.image,
    location: product.location,
    quantity: product.quantity,
    sellerId: product.sellerId,
    seller: product.seller,
    status: product.status,
    createdAt: toIsoDate(product.createdAt),
    updatedAt: toIsoDate(product.updatedAt),
});

export const productCollection: Collection<IProduct> = db.collection<IProduct>("products");
