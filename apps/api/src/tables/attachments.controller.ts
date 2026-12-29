import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ATTACHMENT_MAX_BYTES, FieldSummary, cleanCells, type Attachment } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';

// Lesson 44b: files in Attachment cells. airtable.com uploads to its own file store; ours keeps them on the API's
// disk: uploads/<table id>/<attachment id>. UPLOAD_DIR can move it. On Railway the disk is wiped at each deploy,
// so files there need a volume or a bucket (S3) later (ours, noted for the deploy lesson).
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
const TOO_BIG = `This file is bigger than ${ATTACHMENT_MAX_BYTES / 1024 / 1024} MB.`;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/; // ids that can't walk out of the folder ("../" etc.)
// Types the browser may show inside the page; anything else downloads. An uploaded .html or .svg shown on OUR site
// could run its scripts with the user's cookie, so those are never shown inline.
const INLINE_TYPES = /^(image\/(png|jpeg|gif|webp|avif|bmp)|video\/(mp4|webm|ogg)|audio\/[\w.+-]+|application\/pdf|text\/plain)$/;

class UploadError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

@Controller()
export class AttachmentsController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // POST /api/records/:id/attachments?fieldId=... : one file into one Attachment cell (added after the files it
  // already has). Like the CSV upload (lesson 33c) a plain Nest route: the body is the raw file, streamed to disk.
  // The cell is updated in ONE statement that appends to whatever the cell holds at that moment, so two uploads at
  // once both stay (read the list, add one, write it back would lose one).
  @Post('records/:id/attachments')
  async upload(@Param('id') id: string, @Query('fieldId') fieldId: string, @Req() req: Request, @Res() res: Response) {
    const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
    if (!user) return res.status(401).json({ message: 'Not logged in' });
    if (Number(req.headers['content-length'] ?? 0) > ATTACHMENT_MAX_BYTES) {
      return res.status(413).json({ message: TOO_BIG });
    }
    const record = await this.prisma.record.findFirst({
      where: { id, table: { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: user.id } } } },
      select: { id: true, tableId: true, createdAt: true, table: { select: { fields: true } } },
    });
    if (!record) return res.status(404).json({ message: 'Record not found' });
    const fields = record.table.fields.flatMap((f) => {
      const parsed = FieldSummary.safeParse({ ...f, options: f.options });
      return parsed.success ? [parsed.data] : [];
    });
    const field = fields.find((f) => f.id === fieldId);
    if (!field || field.type !== 'multipleAttachments') return res.status(404).json({ message: 'Field not found' });

    const attachmentId = randomUUID();
    const folder = join(UPLOAD_DIR, record.tableId);
    const path = join(folder, attachmentId);
    const filename = readFileName(req.headers['x-file-name']);
    const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().slice(0, 255) || 'application/octet-stream';
    try {
      await mkdir(folder, { recursive: true });
      await pipeline(req, byteLimit(ATTACHMENT_MAX_BYTES), createWriteStream(path));
      const { size } = await stat(path);
      const attachment: Attachment = {
        id: attachmentId,
        url: `/api/attachments/${record.tableId}/${attachmentId}/${encodeURIComponent(filename)}`,
        filename,
        size,
        type,
      };
      // CASE: a cell that isn't a list yet (empty, or junk) starts a new one
      const [row] = await this.prisma.$queryRaw<{ cells: Prisma.JsonValue }[]>`
        UPDATE "Record"
        SET cells = cells || jsonb_build_object(${field.id}::text,
              CASE WHEN jsonb_typeof(cells -> ${field.id}::text) = 'array' THEN cells -> ${field.id}::text ELSE '[]'::jsonb END
              || jsonb_build_array(${JSON.stringify(attachment)}::jsonb)),
            "updatedAt" = now()
        WHERE id = ${record.id}
        RETURNING cells`;
      const cells = row.cells !== null && typeof row.cells === 'object' && !Array.isArray(row.cells) ? row.cells : {};
      return res.status(201).json({
        id: record.id,
        cells: cleanCells(fields, cells),
        createdAt: record.createdAt.toISOString(),
      });
    } catch (error) {
      await rm(path, { force: true });
      if (req.readableAborted) return; // the user stopped the upload: nobody waits for an answer
      if (error instanceof UploadError) return res.status(error.status).json({ message: error.message });
      throw error;
    }
  }

  // GET /api/attachments/:tableId/:id/:name : the file, for the owner of its table only. The name in the URL is just
  // for the browser (the saved file is found by id). nosniff + a sandbox CSP: the browser must take the type we send
  // and never run a file as a page.
  @Get('attachments/:tableId/:id/:name')
  async file(@Param('tableId') tableId: string, @Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
    if (!user) return res.status(401).json({ message: 'Not logged in' });
    if (!SAFE_ID.test(tableId) || !SAFE_ID.test(id)) return res.status(404).json({ message: 'File not found' });
    const table = await this.prisma.table.findFirst({
      where: { id: tableId, base: { workspace: { ownerId: user.id } } },
      select: { id: true },
    });
    if (!table) return res.status(404).json({ message: 'File not found' });

    // The type saved with the cell isn't at hand here (that would mean a scan of every record): the browser told
    // us at upload and the cell keeps it; for serving we use the ?type= the web adds, checked against INLINE_TYPES.
    const asked = typeof req.query.type === 'string' ? req.query.type : '';
    const inline = INLINE_TYPES.test(asked);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Content-Type', inline ? asked : 'application/octet-stream');
    res.setHeader('Content-Disposition', inline ? 'inline' : 'attachment');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); // a file id never changes content
    res.sendFile(join(UPLOAD_DIR, tableId, id), (error) => {
      if (error && !res.headersSent) res.status(404).json({ message: 'File not found' });
    });
  }
}

function byteLimit(max: number) {
  let total = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      total += chunk.length;
      if (total > max) done(new UploadError(413, TOO_BIG));
      else done(null, chunk);
    },
  });
}

// The name the browser sent (encodeURIComponent'ed in X-File-Name): only the name, never a path
function readFileName(header: unknown) {
  let name = typeof header === 'string' ? header : '';
  try {
    name = decodeURIComponent(name);
  } catch {
    name = '';
  }
  return name.replace(/[\\/]/g, '').trim().slice(0, 255) || 'file';
}
