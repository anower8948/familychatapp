import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import config from '../config';

// Whitelist of file extensions users may upload.
const ALLOWED_EXTENSIONS = new Set([
  // images
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.svg', '.bmp',
  // video
  '.mp4', '.webm', '.mov', '.m4v', '.mkv', '.avi',
  // audio / voice
  '.mp3', '.m4a', '.wav', '.ogg', '.oga', '.aac', '.flac', '.opus', '.weba',
  // documents
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.rtf', '.md',
  // archives
  '.zip', '.rar', '.7z', '.tar', '.gz',
]);

// Extensions that could execute on the server or in the browser are never allowed,
// even if someone edits the list above carelessly.
const FORBIDDEN_EXTENSIONS = new Set(['.js', '.mjs', '.html', '.htm', '.php', '.sh', '.exe', '.bat']);

fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    // Random name prevents collisions and path tricks; keep the real
    // extension so browsers can preview media directly.
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, name);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: config.maxFileSizeMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`File type "${ext || 'unknown'}" is not allowed`));
      return;
    }
    cb(null, true);
  },
});

/** Classify an upload into a message type based on its MIME type. */
export function fileCategory(mime: string): 'image' | 'video' | 'audio' | 'file' {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'file';
}
