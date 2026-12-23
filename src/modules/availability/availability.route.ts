import express, { type Request, type Response } from 'express';
import availabilityController from './availability.controller.ts';

export const availabilityRouter = express.Router();

availabilityRouter.get('/', (req: Request, res: Response) => {
  res.send('events is comeing');
});

availabilityRouter.get('/users',availabilityController.getAllavailability)