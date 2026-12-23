import { Router } from "express";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { productRouter } from "../modules/product/product.route.ts";
import { userRouter } from "../modules/user/user.route.ts";


const router = Router()

router.use('/availability', availabilityRouter)
router.use('/products', productRouter)
router.use('/users', userRouter)

export default router