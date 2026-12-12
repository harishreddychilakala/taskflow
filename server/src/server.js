const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');

let server;

async function startServer() {
  try {
    await connectDB(env.MONGO_URI);
    console.log('[MongoDB] Connected successfully');

    server = app.listen(env.PORT, () => {
      console.log(`[TaskFlow API] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (error) {
    console.error('[Startup Error] Failed to start server:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n[Shutdown] Received ${signal}. Closing server...`);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
