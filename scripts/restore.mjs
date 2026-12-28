import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const mongoUri = process.env.MONGODB_URI?.trim();
if (!mongoUri) {
  console.error('Missing MONGODB_URI in .env.');
  process.exit(1);
}

const backupsDir = path.resolve(process.cwd(), 'backups');
let targetDir = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : '';

if (!targetDir) {
  if (!fs.existsSync(backupsDir)) {
    console.error('No ./backups directory found. Run npm run db:backup first.');
    process.exit(1);
  }
  const entries = fs
    .readdirSync(backupsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .reverse();
  if (!entries.length) {
    console.error('No backups found in ./backups.');
    process.exit(1);
  }
  targetDir = path.join(backupsDir, entries[0]);
}

console.log(`Restoring MongoDB backup from ${targetDir} ...`);
execFileSync('mongorestore', [`--uri=${mongoUri}`, '--drop', targetDir], { stdio: 'inherit' });
console.log('Restore completed successfully.');
