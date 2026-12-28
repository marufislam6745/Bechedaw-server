import { ObjectId } from "mongodb";
import { HttpError } from "../../utils/http-error.js";
import { productCollection, toProductDTO, } from "./product.model.js";
const readString = (value, field) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new HttpError(400, `${field} is required`);
    }
    return value.trim();
};
const readCondition = (value) => {
    if (value !== "new" && value !== "used") {
        throw new HttpError(400, "Condition must be new or used");
    }
    return value;
};
const readPrice = (value) => {
    const price = typeof value === "string" ? Number(value) : value;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new HttpError(400, "Price must be a number greater than 0");
    }
    return Math.round(price * 100) / 100;
};
const readQuantity = (value) => {
    const quantity = typeof value === "string" ? Number(value) : value;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 0) {
        throw new HttpError(400, "Quantity must be a whole number of 0 or more");
    }
    return quantity;
};
const readStatus = (value) => {
    if (value !== "active" && value !== "inactive") {
        throw new HttpError(400, "Status must be active or inactive");
    }
    return value;
};
const readProductFields = (body) => {
    if (!body || typeof body !== "object") {
        throw new HttpError(400, "Request body must be an object");
    }
    const data = body;
    return {
        title: readString(data.title, "Title"),
        description: readString(data.description, "Description"),
        price: readPrice(data.price),
        category: readString(data.category, "Category"),
        condition: readCondition(data.condition),
        image: readString(data.image, "Image"),
        location: readString(data.location, "Location"),
        quantity: readQuantity(data.quantity),
    };
};
const findProductById = async (id) => {
    if (typeof id !== "string" || !/^[0-9a-fA-F]{24}$/.test(id)) {
        throw new HttpError(404, "Product not found");
    }
    const product = await productCollection.findOne({ _id: new ObjectId(id) });
    if (!product) {
        throw new HttpError(404, "Product not found");
    }
    return product;
};
const findOwnedProduct = async (id, user) => {
    const product = await findProductById(id);
    if (product.sellerId !== user.id && user.role !== "admin") {
        throw new HttpError(403, "You can only modify your own products");
    }
    return product;
};
const listProducts = async () => {
    const products = await productCollection.find({}).sort({ createdAt: -1 }).toArray();
    return products.map(toProductDTO);
};
const getProductById = async (id) => {
    const product = await findProductById(id);
    return toProductDTO(product);
};
const listMyProducts = async (user) => {
    const products = await productCollection
        .find({ sellerId: user.id })
        .sort({ createdAt: -1 })
        .toArray();
    return products.map(toProductDTO);
};
const createProduct = async (user, body) => {
    const fields = readProductFields(body);
    const now = new Date();
    const product = {
        _id: new ObjectId(),
        ...fields,
        sellerId: user.id,
        seller: user.name || user.email || "Seller",
        status: "active",
        createdAt: now,
        updatedAt: now,
    };
    await productCollection.insertOne(product);
    return toProductDTO(product);
};
const updateProduct = async (user, id, body) => {
    const product = await findOwnedProduct(id, user);
    if (!body || typeof body !== "object") {
        throw new HttpError(400, "Request body must be an object");
    }
    const data = body;
    const updates = {};
    if (data.title !== undefined)
        updates.title = readString(data.title, "Title");
    if (data.description !== undefined)
        updates.description = readString(data.description, "Description");
    if (data.price !== undefined)
        updates.price = readPrice(data.price);
    if (data.category !== undefined)
        updates.category = readString(data.category, "Category");
    if (data.condition !== undefined)
        updates.condition = readCondition(data.condition);
    if (data.image !== undefined)
        updates.image = readString(data.image, "Image");
    if (data.location !== undefined)
        updates.location = readString(data.location, "Location");
    if (data.quantity !== undefined)
        updates.quantity = readQuantity(data.quantity);
    if (data.status !== undefined)
        updates.status = readStatus(data.status);
    if (Object.keys(updates).length === 0) {
        throw new HttpError(400, "No updatable fields provided");
    }
    updates.updatedAt = new Date();
    await productCollection.updateOne({ _id: product._id }, { $set: updates });
    const updated = await productCollection.findOne({ _id: product._id });
    if (!updated) {
        throw new HttpError(404, "Product not found");
    }
    return toProductDTO(updated);
};
const deleteProduct = async (user, id) => {
    const product = await findOwnedProduct(id, user);
    await productCollection.deleteOne({ _id: product._id });
};
const feturedProduct = async () => {
    const products = await productCollection.find({ status: "active" }).sort({ createdAt: -1 }).limit(6).toArray();
    return products.map(toProductDTO);
};
export default {
    listProducts,
    getProductById,
    listMyProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    feturedProduct
};
