import { Router } from "express";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { notificationRouter } from "../modules/notification/notification.route.ts";
import { orderRouter } from "../modules/order/order.route.ts";
import { paymentRouter } from "../modules/payment/payment.route.ts";
import { productRouter } from "../modules/product/product.route.ts";
import { reviewRouter } from "../modules/review/review.route.ts";
import { sellerApplicationRouter } from "../modules/sellerApplication/sellerApplication.route.ts";
import { userRouter } from "../modules/user/user.route.ts";


const router = Router()

router.use('/availability', availabilityRouter)
router.use('/notifications', notificationRouter)
router.use('/orders', orderRouter)
router.use('/payments', paymentRouter)
router.use('/products', productRouter)
router.use('/reviews', reviewRouter)
router.use('/seller-applications', sellerApplicationRouter)
router.use('/users', userRouter)

export default router