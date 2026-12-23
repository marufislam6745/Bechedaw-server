import express from 'express';
import { requireAdmin } from '../../middleware/auth.ts';
import userController from './user.controller.ts';

export const userRouter =express.Router()

userRouter.get('/', requireAdmin, userController.getAllUser)
userRouter.patch('/:id/status', requireAdmin, userController.updateUserStatus)
