import orderService from "./order.service.js";
const listOrders = async (req, res, next) => {
    try {
        const orders = await orderService.listOrders(req.user);
        res.status(200).json({ success: true, data: orders, message: "Orders fetched successfully" });
    }
    catch (error) {
        next(error);
    }
};
const createOrder = async (req, res, next) => {
    try {
        const orders = await orderService.createOrder(req.user, req.body);
        res.status(201).json({ success: true, data: orders, message: "Order placed successfully" });
    }
    catch (error) {
        next(error);
    }
};
const updateOrderStatus = async (req, res, next) => {
    try {
        const order = await orderService.updateOrderStatus(req.user, req.params.id, req.body?.status);
        res.status(200).json({ success: true, data: order, message: "Order status updated successfully" });
    }
    catch (error) {
        next(error);
    }
};
export default {
    listOrders,
    createOrder,
    updateOrderStatus,
};
