import type { Chunk, Page, Source } from './types';

const stopWords = new Set('a an the i me my of on in at with as by for from and or but to is are am be been being was were do does did can could would should may might will shall what when why where which who whom how it its they them their you your we our this that these those about into much many explain describe tell please give define difference between'.split(' '));
const clean = (s: string) => s.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9-]*/g) ?? [])
    .map(t => t.replace(/^-+|-+$/g, ''))
    .filter(t => t.length > 1 && !stopWords.has(t))
    .map(t => t.length > 5 && t.endsWith('ies') ? t.slice(0, -3) + 'y' : t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t);
}

export function chunkPages(documentId: string, documentName: string, pages: Page[], size = 130, overlap = 25): Chunk[] {
  if (size <= 0 || overlap < 0 || overlap >= size) throw new Error('Invalid chunk configuration');
  const chunks: Chunk[] = [];
  for (const page of pages) {
    const words = clean(page.text).split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += size - overlap) {
      const slice = words.slice(i, i + size);
      if (!slice.length) break;
      chunks.push({ id: documentId + ':' + page.page + ':' + i, documentId, documentName, page: page.page, text: slice.join(' ') });
      if (i + size >= words.length) break;
    }
  }
  return chunks;
}

/** BM25 ranking with corpus-specific IDF, length normalization, and query coverage.
 * Retrieval abstains if most of the question's substantive terms have no matching evidence.
 * This is a lexical confidence heuristic, not calibrated answer correctness.
 */
export function retrieve(query: string, chunks: Chunk[], topK = 4): { sources: Source[]; answerable: boolean; coverage: number } {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !chunks.length) return { sources: [], answerable: false, coverage: 0 };
  const indexed = chunks.map(chunk => {
    const tokens = tokenize(chunk.text);
    const counts = new Map<string, number>();
    tokens.forEach(t => counts.set(t, (counts.get(t) ?? 0) + 1));
    return { chunk, counts, length: tokens.length };
  });
  const avgLength = indexed.reduce((sum, doc) => sum + doc.length, 0) / indexed.length || 1;
  const idf = new Map(terms.map(t => {
    const df = indexed.filter(d => d.counts.has(t)).length;
    return [t, Math.log(1 + (indexed.length - df + 0.5) / (df + 0.5))];
  }));
  const corpusCoverage = terms.filter(t => indexed.some(doc => doc.counts.has(t))).length / terms.length;
  const ranked = indexed.map(doc => {
    let score = 0, matches = 0;
    for (const t of terms) {
      const tf = doc.counts.get(t) ?? 0;
      if (tf === 0) continue;
      matches++;
      score += idf.get(t)! * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * doc.length / avgLength));
    }
    return { chunk: doc.chunk, score, coverage: matches / terms.length };
  }).filter(d => d.score > 0).sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
  const best = ranked[0];
  const answerable = !!best && (terms.length <= 2 ? best.coverage >= 0.5 && corpusCoverage >= 0.5 : best.coverage >= 0.35 && corpusCoverage >= 0.5);
  if (!answerable) return { sources: [], answerable: false, coverage: corpusCoverage };
  // Avoid returning near-duplicate passages from the same page when other evidence exists.
  const selected: typeof ranked = [];
  for (const item of ranked) {
    if (selected.length === topK) break;
    if (item.score < best.score * 0.18) continue;
    if (selected.some(s => s.chunk.documentId === item.chunk.documentId && s.chunk.page === item.chunk.page && similarity(s.chunk.text, item.chunk.text) > 0.65)) continue;
    selected.push(item);
  }
  return {
    sources: selected.map((r, i) => ({ id: 'S' + (i + 1), documentId: r.chunk.documentId, documentName: r.chunk.documentName, page: r.chunk.page, text: r.chunk.text, score: Math.round(r.score * 1000) / 1000 })),
    answerable: true, coverage: corpusCoverage
  };
}
function similarity(a: string, b: string) {
  const aa = new Set(tokenize(a)), bb = new Set(tokenize(b));
  const common = [...aa].filter(x => bb.has(x)).length;
  return common / (new Set([...aa, ...bb]).size || 1);
}
