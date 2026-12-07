import { connect } from './persistence/config/mongodb.js';
import { repo } from './persistence/repositories/index.js';
import { auth } from './application/use-cases/auth.js';
import { createApp } from './app.js';
await connect(process.env.MONGODB_URI);
await auth(repo).seed(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

const port = Number(process.env.PORT || 3000);
createApp(repo).listen(port, '127.0.0.1', () => console.log(`SSV: http://localhost:${port}`));
