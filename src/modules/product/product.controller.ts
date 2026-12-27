import type { NextFunction, Request, Response } from "express";
import productService from "./product.service.ts";


const feturedProducts=async (req: Request, res: Response, next: NextFunction): Promise<void> =>{
    const product=await productService.feturedProduct()
    res.send(product)
}

const listProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const products = await productService.listProducts();
        res.status(200).json({ success: true, data: products, message: "Products fetched successfully" });
    } catch (error) {
        next(error);
    }
};

const getProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const product = await productService.getProductById(req.params.id);
        res.status(200).json({ success: true, data: product, message: "Product fetched successfully" });
    } catch (error) {
        next(error);
    }
};

const listMyProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const products = await productService.listMyProducts(req.user!);
        res.status(200).json({ success: true, data: products, message: "Products fetched successfully" });
    } catch (error) {
        next(error);
    }
};

const createProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const product = await productService.createProduct(req.user!, req.body);
        res.status(201).json({ success: true, data: product, message: "Product created successfully" });
    } catch (error) {
        next(error);
    }
};

const updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const product = await productService.updateProduct(req.user!, req.params.id, req.body);
        res.status(200).json({ success: true, data: product, message: "Product updated successfully" });
    } catch (error) {
        next(error);
    }
};

const deleteProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        await productService.deleteProduct(req.user!, req.params.id);
        res.status(200).json({ success: true, data: null, message: "Product deleted successfully" });
    } catch (error) {
        next(error);
    }
};




export default {
    feturedProducts,
    listProducts,
    getProduct,
    listMyProducts,
    createProduct,
    updateProduct,
    deleteProduct,
};
