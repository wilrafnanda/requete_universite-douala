import 'dotenv/config';
import mongoose from 'mongoose';
import { execFileSync } from 'child_process';

async function reset() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error('Missing MONGODB_URI in .env.');
    process.exit(1);
  }
  await mongoose.connect(mongoUri);
  console.log('Dropping MongoDB database collections...');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();

  console.log('Re-seeding database...');
  execFileSync('npx', ['tsx', 'scripts/seed.ts'], { stdio: 'inherit' });
}

reset().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
