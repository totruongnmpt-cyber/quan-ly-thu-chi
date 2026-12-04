import 'dotenv/config';
import path from 'node:path';

const root = process.cwd();

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
  dataDir: path.resolve(root, process.env.DATA_DIR ?? './data'),
  isProd: process.env.NODE_ENV === 'production',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 10),
};

export const dbFile = (dataDir = config.dataDir) => path.join(dataDir, 'my-money-cafe.db');
export const attachmentsDir = (dataDir = config.dataDir) => path.join(dataDir, 'attachments');
export const backupsDir = (dataDir = config.dataDir) => path.join(dataDir, 'backups');
