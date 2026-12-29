import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import { chunkPages } from './retrieval';
import { SAMPLE_NAME, SAMPLE_PAGES } from './sample';
import type { Chunk, DocumentSummary, Page } from './types';

const MAX_COLLECTIONS = 100;
const MAX_DOCUMENTS = 12;
const MAX_CHUNKS = 2500;
const MAX_TEXT_CHARS = 600_000;
const HOURS = 12;
interface Collection { id: string; documents: DocumentSummary[]; chunks: Chunk[]; updatedAt: number; }

export async function parseDocument(name: string, bytes: Buffer): Promise<Page[]> {
  if (bytes.length === 0 || bytes.length > 8 * 1024 * 1024) throw new BadRequestException('Select a non-empty PDF or text file under 8 MB.');
  const ext = name.toLowerCase().split('.').pop();
  let pages: Page[];
  if (ext === 'pdf') {
    if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new BadRequestException('This is not a valid PDF.');
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try {
      const result = await parser.getText();
      pages = result.pages.map(p => ({ page: p.num, text: p.text }));
    } catch {
      throw new BadRequestException('The PDF could not be read. Try a text-based, unencrypted PDF.');
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  } else if (ext === 'txt' || ext === 'md') {
    const decoded = new TextDecoder('utf-8', { fatal: true });
    try { pages = bytes.toString().includes('\f') ? decoded.decode(bytes).split('\f').map((text, i) => ({ page: i + 1, text })) : [{ page: 1, text: decoded.decode(bytes) }]; }
    catch { throw new BadRequestException('Save the text file in UTF-8 encoding.'); }
  } else throw new BadRequestException('Only PDF, TXT, and Markdown files are supported.');
  const total = pages.reduce((sum, p) => sum + p.text.length, 0);
  if (!pages.some(p => p.text.trim().length)) throw new BadRequestException('No text was extracted. Scanned PDFs need OCR before upload.');
  if (total > MAX_TEXT_CHARS) throw new BadRequestException('Extracted text exceeds the 600,000 character limit.');
  return pages;
}

@Injectable()
export class DocumentStore {
  private readonly collections = new Map<string, Collection>();

  create() {
    const cutoff = Date.now() - HOURS * 60 * 60 * 1000;
    for (const [id, c] of this.collections) if (c.updatedAt < cutoff) this.collections.delete(id);
    if (this.collections.size >= MAX_COLLECTIONS) throw new BadRequestException('Too many local study sessions. Restart the server to clear old sessions.');
    const id = randomUUID();
    const collection = { id, documents: [], chunks: [], updatedAt: Date.now() };
    this.collections.set(id, collection);
    return { id, documents: [] };
  }
  get(id: string) {
    const c = this.collections.get(id);
    if (!c) throw new NotFoundException('Study session expired. Create a new session.');
    c.updatedAt = Date.now();
    return c;
  }
  list(id: string) { const c = this.get(id); return { id, documents: c.documents, chunks: c.chunks.length }; }
  add(id: string, name: string, pages: Page[]): DocumentSummary {
    const c = this.get(id);
    if (c.documents.length >= MAX_DOCUMENTS) throw new BadRequestException('A session supports up to 12 documents.');
    const documentId = randomUUID();
    const safeName = name.replace(/[\x00-\x1f]/g, '').split(/[\\/]/).pop()!.slice(0, 160) || 'Untitled';
    const chunks = chunkPages(documentId, safeName, pages);
    if (c.chunks.length + chunks.length > MAX_CHUNKS) throw new BadRequestException('Study session exceeds its retrieval index limit.');
    const summary = { id: documentId, name: safeName, pages: pages.length, chunks: chunks.length };
    c.documents.push(summary);
    c.chunks.push(...chunks);
    return summary;
  }
  sample(id: string) {
    const c = this.get(id);
    const existing = c.documents.find(d => d.name === SAMPLE_NAME);
    return existing ?? this.add(id, SAMPLE_NAME, SAMPLE_PAGES);
  }
  remove(id: string, docId: string) {
    const c = this.get(id);
    if (!c.documents.some(d => d.id === docId)) throw new NotFoundException('Document not found');
    c.documents = c.documents.filter(d => d.id !== docId);
    c.chunks = c.chunks.filter(d => d.documentId !== docId);
    return this.list(id);
  }
}
