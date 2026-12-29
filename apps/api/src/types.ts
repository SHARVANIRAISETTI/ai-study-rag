export interface Page {
  page: number;
  text: string;
}
export interface Chunk {
  id: string;
  documentId: string;
  documentName: string;
  page: number;
  text: string;
}
export interface DocumentSummary {
  id: string;
  name: string;
  pages: number;
  chunks: number;
}
export interface Source {
  id: string;
  documentId: string;
  documentName: string;
  page: number;
  text: string;
  score: number;
}
export type AskMode = 'generated' | 'retrieval-only' | 'insufficient';
export interface AskResult {
  mode: AskMode;
  answer: string | null;
  sources: Source[];
  citedSourceIds: string[];
  model: string | null;
  elapsedMs: number;
  notice?: string;
}
