import { Router, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { type AuthRequest } from '../middleware/auth.ts';

export const attachmentRouter = Router();

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
]);

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB limit

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
};

/**
 * POST /api/attachments/upload
 * Universal upload endpoint for all HRMS modules (leaves, loans, claims, attendance, documents).
 * Accepts base64 encoded data, validates size and type, saves to disk, and returns the file URL.
 */
attachmentRouter.post('/upload', async (req: AuthRequest, res: Response) => {
  try {
    const { fileName, fileData, fileType, module: rawModule } = req.body;

    if (!fileName || !fileData) {
      return res.status(400).json({ error: 'fileName and fileData are required.' });
    }

    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return res.status(400).json({
        error: `File type "${ext}" is not permitted. Allowed extensions: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
      });
    }

    // Sanitize module folder name
    const sanitizedModule = (rawModule || 'general')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .toLowerCase();

    // Ensure upload directory exists
    const uploadsBaseDir = path.resolve(process.cwd(), 'uploads');
    const targetDir = path.resolve(uploadsBaseDir, sanitizedModule);

    // Guard against directory traversal
    if (!targetDir.startsWith(uploadsBaseDir)) {
      return res.status(400).json({ error: 'Invalid module path' });
    }

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Clean base64 header if present
    const base64Data = fileData.replace(/^data:([A-Za-z-+/0-9]+);base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    // Size validation
    if (buffer.length > MAX_FILE_SIZE) {
      return res.status(400).json({
        error: `File size exceeds the 20MB maximum limit. File size: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB`,
      });
    }

    // Generate safe, collision-resistant file name
    const safeBaseName = path
      .basename(fileName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .substring(0, 60);
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const storedFileName = `${Date.now()}_${randomSuffix}_${safeBaseName}${ext}`;
    const destinationPath = path.resolve(targetDir, storedFileName);

    fs.writeFileSync(destinationPath, buffer);

    const relativeUrl = `/api/attachments/file/${sanitizedModule}/${storedFileName}`;
    const resolvedMime = fileType || MIME_TYPES[ext] || 'application/octet-stream';

    res.status(201).json({
      success: true,
      fileUrl: relativeUrl,
      fileName: storedFileName,
      originalName: fileName,
      fileSize: buffer.length,
      fileType: resolvedMime,
      uploadedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('[attachmentRoutes] Upload error:', error);
    res.status(500).json({ error: error.message || 'Failed to upload attachment' });
  }
});

/**
 * GET /api/attachments/file/:module/:fileName
 * Secure attachment retrieval and streaming.
 */
attachmentRouter.get('/file/:module/:fileName', async (req: AuthRequest, res: Response) => {
  try {
    const { module: rawModule, fileName } = req.params;

    const sanitizedModule = (rawModule || 'general').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const sanitizedFileName = path.basename(fileName);

    const uploadsBaseDir = path.resolve(process.cwd(), 'uploads');
    const moduleDir = path.resolve(uploadsBaseDir, sanitizedModule);
    const filePath = path.resolve(moduleDir, sanitizedFileName);

    // Path traversal check
    if (!filePath.startsWith(moduleDir)) {
      return res.status(403).json({ error: 'Access denied: Invalid file path.' });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file not found on server.' });
    }

    const ext = path.extname(sanitizedFileName).toLowerCase();
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${sanitizedFileName}"`);
    res.sendFile(filePath);
  } catch (error: any) {
    console.error('[attachmentRoutes] File retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve attachment file.' });
  }
});

/**
 * DELETE /api/attachments/file/:module/:fileName
 * Deletes an uploaded attachment.
 */
attachmentRouter.delete('/file/:module/:fileName', async (req: AuthRequest, res: Response) => {
  try {
    const { module: rawModule, fileName } = req.params;

    const sanitizedModule = (rawModule || 'general').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const sanitizedFileName = path.basename(fileName);

    const uploadsBaseDir = path.resolve(process.cwd(), 'uploads');
    const moduleDir = path.resolve(uploadsBaseDir, sanitizedModule);
    const filePath = path.resolve(moduleDir, sanitizedFileName);

    if (!filePath.startsWith(moduleDir)) {
      return res.status(403).json({ error: 'Access denied: Invalid file path.' });
    }

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({ success: true, message: 'Attachment deleted successfully' });
  } catch (error: any) {
    console.error('[attachmentRoutes] File deletion error:', error);
    res.status(500).json({ error: 'Failed to delete attachment file.' });
  }
});
