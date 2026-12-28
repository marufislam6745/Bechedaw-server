import express from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import userController from './user.controller.js';
export const userRouter = express.Router();
userRouter.get('/', requireAdmin, userController.getAllUser);
userRouter.patch('/:id/status', requireAdmin, userController.updateUserStatus);
