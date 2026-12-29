import { retrieve } from './retrieval';
import { generateAnswer, type FetchLike } from './ollama';
import type { Chunk, AskResult } from './types';

export async function answerQuestion(question: string, chunks: Chunk[], request: FetchLike = fetch): Promise<AskResult> {
  const start = Date.now();
  const result = retrieve(question, chunks);
  const common = { sources: result.sources, citedSourceIds: [], model: null };
  if (!result.answerable) return { ...common, mode: 'insufficient', answer: null, elapsedMs: Date.now() - start, notice: 'The notes do not provide enough matching evidence. Try another question or upload a relevant document.' };
  try {
    const response = await generateAnswer(question, result.sources, request);
    if (!response.citedSourceIds.length) return { ...common, mode: 'insufficient', answer: null, elapsedMs: Date.now() - start, notice: 'The language model could not establish an answer from the retrieved passages.' };
    return { mode: 'generated', sources: result.sources, ...response, elapsedMs: Date.now() - start };
  } catch {
    return { ...common, mode: 'retrieval-only', answer: null, elapsedMs: Date.now() - start, notice: 'The local model is unavailable or returned invalid citations. These are retrieved excerpts, not an AI-generated answer.' };
  }
}
