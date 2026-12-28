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
fs.mkdirSync(backupsDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(backupsDir, `mongo-${stamp}`);

console.log(`Creating MongoDB backup in ${outDir} ...`);
execFileSync('mongodump', [`--uri=${mongoUri}`, `--out=${outDir}`], { stdio: 'inherit' });
console.log('Backup completed successfully.');
