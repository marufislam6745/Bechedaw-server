import express from "express";
import { requireAuth, requireSeller } from "../../middleware/auth.ts";
import productController from "./product.controller.ts";

export const productRouter = express.Router();

productRouter.get("/", productController.listProducts);
productRouter.get("/feture",productController.feturedProducts)
productRouter.get("/mine", requireAuth, productController.listMyProducts);
productRouter.get("/:id",requireAuth, productController.getProduct);
productRouter.post("/", requireSeller, productController.createProduct);
productRouter.patch("/:id", requireAuth, productController.updateProduct);
productRouter.delete("/:id", requireAuth, productController.deleteProduct);
