import mongoose from 'mongoose';
import { models } from '../models/index.js';

export async function connect(uri) {
    if (!uri)
        throw Error('MONGODB_URI requerida');
    await mongoose.connect(uri);
    await Promise.all(Object.values(models).map(m => m.init()));
}

export const disconnect = () => mongoose.disconnect();
