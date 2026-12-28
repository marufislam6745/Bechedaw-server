import express from 'express';
import path from 'node:path';
import router from './routes/index.js';
import cors from 'cors';
import { HttpError } from './utils/http-error.js';
const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());
app.use('/api/v1', router);
app.get('/', (req, res) => {
    res.send('Hello I am  Maruf!');
});
app.use((req, res) => {
    res.status(404).json({ success: false, data: null, message: 'Route not found' });
});
app.use((err, req, res, next) => {
    if (res.headersSent) {
        next(err);
        return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ success: false, data: null, message: 'Invalid JSON payload' });
        return;
    }
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof HttpError ? err.message : 'Something went wrong';
    if (status >= 500)
        console.error(err);
    res.status(status).json({ success: false, data: null, message });
});
export default app;
