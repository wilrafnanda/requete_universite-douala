import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import mongoose from 'mongoose';
import { DomainError } from '../shared/domain/index.ts';

export type StorageDriverName = 'local' | 'gridfs';

export interface StoredFile {
  storedPath: string;
  driver: StorageDriverName;
}

export interface StorageDriver {
  save(buffer: Buffer, originalName: string, mimeType: string): Promise<StoredFile>;
  readStream(storedPath: string): Promise<NodeJS.ReadableStream>;
  remove(storedPath: string): Promise<void>;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

function getLocalBaseDir(): string {
  const configured = process.env.STORAGE_LOCAL_DIR || './storage';
  return path.resolve(process.cwd(), configured);
}

class LocalStorageDriver implements StorageDriver {
  private ensureBaseDir(): string {
    const baseDir = getLocalBaseDir();
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    return baseDir;
  }

  private resolveSafePath(fileName: string): string {
    const baseDir = this.ensureBaseDir();
    const cleaned = path.basename(fileName);
    const resolved = path.resolve(baseDir, cleaned);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new DomainError(400, 'INVALID_PATH', 'Chemin de fichier invalide.');
    }
    return resolved;
  }

  async save(buffer: Buffer, _originalName: string, mimeType: string): Promise<StoredFile> {
    const ext = MIME_EXTENSIONS[mimeType] ?? '.bin';
    const storedName = `${crypto.randomUUID()}${ext}`;
    const fullPath = this.resolveSafePath(storedName);
    await fs.promises.writeFile(fullPath, buffer);
    return { storedPath: storedName, driver: 'local' };
  }

  async readStream(storedPath: string): Promise<NodeJS.ReadableStream> {
    const fullPath = this.resolveSafePath(storedPath);
    if (!fs.existsSync(fullPath)) {
      throw new DomainError(404, 'FILE_NOT_FOUND', 'Pièce jointe introuvable sur le serveur.');
    }
    return fs.createReadStream(fullPath);
  }

  async remove(storedPath: string): Promise<void> {
    const fullPath = this.resolveSafePath(storedPath);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  }
}

class GridFsStorageDriver implements StorageDriver {
  private getBucket(): mongoose.mongo.GridFSBucket {
    const db = mongoose.connection.db;
    if (!db) {
      throw new DomainError(503, 'DB_NOT_CONNECTED', 'Base MongoDB non connectée pour GridFS.');
    }
    return new mongoose.mongo.GridFSBucket(db, { bucketName: 'request_attachments_files' });
  }

  async save(buffer: Buffer, originalName: string, mimeType: string): Promise<StoredFile> {
    const bucket = this.getBucket();
    const ext = MIME_EXTENSIONS[mimeType] ?? '.bin';
    const fileId = `${crypto.randomUUID()}${ext}`;
    await new Promise<void>((resolve, reject) => {
      const upload = bucket.openUploadStream(fileId, {
        metadata: { originalName, mimeType },
      });
      upload.on('error', reject);
      upload.on('finish', () => resolve());
      Readable.from(buffer).pipe(upload);
    });
    return { storedPath: fileId, driver: 'gridfs' };
  }

  async readStream(storedPath: string): Promise<NodeJS.ReadableStream> {
    const bucket = this.getBucket();
    const files = await bucket.find({ filename: storedPath }).toArray();
    if (!files.length) {
      throw new DomainError(404, 'FILE_NOT_FOUND', 'Pièce jointe introuvable dans GridFS.');
    }
    return bucket.openDownloadStreamByName(storedPath);
  }

  async remove(storedPath: string): Promise<void> {
    const bucket = this.getBucket();
    const files = await bucket.find({ filename: storedPath }).toArray();
    for (const file of files) {
      await bucket.delete(file._id);
    }
  }
}

export function getStorageDriver(override?: StorageDriverName): StorageDriver {
  const mode = (override ?? process.env.STORAGE_DRIVER ?? 'local').toLowerCase();
  if (mode === 'gridfs') return new GridFsStorageDriver();
  return new LocalStorageDriver();
}
