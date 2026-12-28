import express from 'express';
import availabilityController from './availability.controller.js';
export const availabilityRouter = express.Router();
availabilityRouter.get('/', (req, res) => {
    res.send('events is comeing');
});
availabilityRouter.get('/users', availabilityController.getAllavailability);
