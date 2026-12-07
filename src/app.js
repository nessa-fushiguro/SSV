import express from 'express';
import { fileURLToPath } from 'node:url';
import { auth } from './application/use-cases/auth.js';
import { operations } from './application/use-cases/operations.js';
import { routes } from './presentation/routes/index.js';
import { errors } from './presentation/middlewares/auth.js';

export function createApp(repo, { now } = {}) {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '2mb' }));
    app.use('/api', routes(auth(repo), operations(repo, now)));
    app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta inexistente' }));
    app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));
    app.use(errors);
    return app;
}
