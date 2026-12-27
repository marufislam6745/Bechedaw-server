import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import router from './routes/index.ts';
import cors from 'cors';
import { HttpError } from './utils/http-error.ts';

const app: Express = express();

app.use(cors({ origin: true, credentials: true }))

// Seller application documents (NID / verification files) uploaded through
// POST /api/v1/seller-applications are stored under `uploads/` and served
// from here so admins and applicants can preview them.
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')))

// Stripe verifies webhook payloads against the RAW request body, so this
// path must be read before express.json() parses it away. body-parser
// skips itself for requests whose body was already read (req._body), so the
// later express.json() call is a harmless no-op for this route.
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }))

app.use(express.json());

app.use('/api/v1',router)

app.get('/', (req: Request, res: Response) => {
  res.send('Hello I am  Maruf!');
});

app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, data: null, message: 'Route not found' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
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
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, data: null, message });
});


export default app;
