import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connect } from '../src/persistence/config/mongodb.js';
import { models } from '../src/persistence/models/index.js';

export async function connectTestDatabase(uri = process.env.TEST_MONGODB_URI) {
    assert.ok(uri, 'TEST_MONGODB_URI requerida');
    // Usa el mismo parser que Mongoose, sin conectarse ni crear índices aún.
    const { dbName } = new mongoose.mongo.MongoClient(uri).options;
    assert.equal(dbName, 'ssv_test', 'Use una base exclusiva llamada ssv_test');
    await connect(uri);
    assert.equal(mongoose.connection.name, 'ssv_test');
}

export const clearTestDatabase = () => {
    assert.equal(mongoose.connection.name, 'ssv_test');
    return Promise.all(Object.values(models).map(m => m.deleteMany({})));
};
