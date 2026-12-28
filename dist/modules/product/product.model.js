import { db } from "../../config/db.js";
const toIsoDate = (value) => new Date(value).toISOString();
export const toProductDTO = (product) => ({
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
export const productCollection = db.collection("products");
