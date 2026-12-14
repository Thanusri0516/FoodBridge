import 'dotenv/config';
import { connectMongo, disconnectMongo, seedSampleData } from './db/mongo.js';
import { startExpirySweeper, sweepExpiredListings } from './domain/expiry.js';
import { createApp } from './server/app.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

async function main() {
  await connectMongo();
  await seedSampleData();
  await sweepExpiredListings();

  const { app, broadcastEvent } = createApp();

  const sweeper = startExpirySweeper({
    cronExpression: '*/15 * * * * *',
    onExpired(result) {
      broadcastEvent('expired', result);
    },
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`FoodBridge MERN server running at http://${HOST}:${PORT}`);
  });

  async function shutdown() {
    sweeper.stop();
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start FoodBridge:', err);
  process.exit(1);
});
