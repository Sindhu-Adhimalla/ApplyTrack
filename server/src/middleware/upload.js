import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { AppError } from './errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RESUME_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/resumes');

export const MAX_RESUME_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per-file limit
export const DEFAULT_USER_STORAGE_QUOTA_BYTES = 25 * 1024 * 1024; // 25 MB default per-user quota

export function getUserStorageQuotaBytes() {
  const raw = Number(process.env.RESUME_STORAGE_QUOTA_BYTES);
  if (Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  return DEFAULT_USER_STORAGE_QUOTA_BYTES;
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.txt']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

function ensureUploadDir() {
  fs.mkdirSync(RESUME_UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    ensureUploadDir();
    cb(null, RESUME_UPLOAD_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype))) {
    return cb(new AppError('Only PDF, DOC, DOCX, or TXT resume files are allowed.', 400));
  }
  return cb(null, true);
}

export const uploadResumeFile = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_RESUME_FILE_SIZE,
  },
}).single('file');

function startsWithBytes(buffer, bytes, offset = 0) {
  if (buffer.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[offset + i] !== bytes[i]) return false;
  }
  return true;
}

function isPdfBuffer(buffer) {
  // Allow optional UTF-8 BOM or leading ASCII whitespace before %PDF-
  let start = 0;
  if (startsWithBytes(buffer, [0xef, 0xbb, 0xbf])) {
    start = 3;
  }
  while (start < Math.min(buffer.length, 64) && [0x20, 0x09, 0x0a, 0x0d].includes(buffer[start])) {
    start += 1;
  }
  return buffer.subarray(start, start + 5).toString('ascii') === '%PDF-';
}

function isDocBuffer(buffer) {
  const oleMagic = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (startsWithBytes(buffer, oleMagic)) {
    return true;
  }
  return buffer.subarray(0, 5).toString('ascii') === '{\\rtf';
}

function isDocxBuffer(buffer) {
  const zipLocalMagic = [0x50, 0x4b, 0x03, 0x04];
  if (!startsWithBytes(buffer, zipLocalMagic)) {
    return false;
  }
  // OOXML .docx archives contain [Content_Types].xml and word/ entries
  return buffer.includes('[Content_Types].xml') && buffer.includes('word/');
}

function isPlainTextBuffer(buffer) {
  if (buffer.includes(0x00)) {
    return false;
  }

  // Reject disguised binary formats even if UTF-8 decodable at header
  const disallowedPrefixes = [
    [0x4d, 0x5a], // PE/EXE "MZ"
    [0x7f, 0x45, 0x4c, 0x46], // ELF
    [0x89, 0x50, 0x4e, 0x47], // PNG
    [0xff, 0xd8, 0xff], // JPEG
    [0x47, 0x49, 0x46, 0x38], // GIF8
    [0x50, 0x4b, 0x03, 0x04], // ZIP
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], // OLE2
  ];
  for (const sig of disallowedPrefixes) {
    if (startsWithBytes(buffer, sig)) return false;
  }
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return false;
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    // Reject excessive non-printable ASCII control characters (except \t, \n, \r)
    for (let i = 0; i < decoded.length; i += 1) {
      const code = decoded.charCodeAt(i);
      if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Inspect actual uploaded file bytes to verify it matches an allowed resume format.
 * @param {string} storedFileName
 * @param {string} originalName
 */
export async function validateUploadedResumeContent(storedFileName, originalName) {
  const fullPath = path.join(RESUME_UPLOAD_DIR, path.basename(storedFileName));
  const buffer = await fsPromises.readFile(fullPath);

  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded resume file cannot be empty.', 400);
  }

  const ext = path.extname(originalName || storedFileName).toLowerCase();
  let valid = false;

  if (ext === '.pdf') {
    valid = isPdfBuffer(buffer);
  } else if (ext === '.doc') {
    valid = isDocBuffer(buffer);
  } else if (ext === '.docx') {
    valid = isDocxBuffer(buffer);
  } else if (ext === '.txt') {
    valid = isPlainTextBuffer(buffer);
  }

  if (!valid) {
    throw new AppError(
      `File content does not match a valid ${ext.slice(1).toUpperCase()} resume file.`,
      400
    );
  }
}
