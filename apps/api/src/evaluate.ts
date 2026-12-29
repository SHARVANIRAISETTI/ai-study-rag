import { chunkPages, retrieve } from './retrieval';
import { SAMPLE_NAME, SAMPLE_PAGES } from './sample';

export const BENCHMARK = [
  { question: 'What are the four Coffman conditions for deadlock?', expectedPage: 2 },
  { question: 'What is a page fault?', expectedPage: 2 },
  { question: 'What does ACID stand for?', expectedPage: 3 },
  { question: 'Explain atomicity in transactions.', expectedPage: 3 },
  { question: 'What data structure does breadth-first search use?', expectedPage: 1 },
  { question: 'What is the difference between TCP and UDP?', expectedPage: 4 },
  { question: 'How does Dijkstra handle edge weights?', expectedPage: 5 },
  { question: 'What is the time complexity of binary search?', expectedPage: 5 },
  { question: 'Explain retrieval-augmented generation and evidence.', expectedPage: 6 },
  { question: 'What does mean reciprocal rank measure?', expectedPage: 6 },
  { question: 'What is the capital of Argentina?', expectedPage: null },
  { question: 'Explain photosynthesis in green plants.', expectedPage: null }
] as const;

export function evaluateRetrieval() {
  const chunks = chunkPages('benchmark', SAMPLE_NAME, SAMPLE_PAGES);
  const cases = BENCHMARK.map(c => {
    const result = retrieve(c.question, chunks, 3);
    const rank = c.expectedPage === null ? -1 : result.sources.findIndex(s => s.page === c.expectedPage) + 1;
    const pass = c.expectedPage === null ? !result.answerable : rank > 0;
    return { ...c, predictedPages: result.sources.map(s => s.page), answerable: result.answerable, rank: rank > 0 ? rank : null, pass };
  });
  const positives = cases.filter(c => c.expectedPage !== null);
  const negatives = cases.filter(c => c.expectedPage === null);
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const rounded = (n: number) => Math.round(n * 1000) / 1000;
  return {
    dataset: 'Built-in synthetic CS notes, 12 hand-labelled questions',
    evaluated: cases.length,
    hitAt3: rounded(mean(positives.map(c => c.pass ? 1 : 0))),
    mrr: rounded(mean(positives.map(c => c.rank ? 1 / c.rank : 0))),
    abstentionAccuracy: rounded(mean(negatives.map(c => c.pass ? 1 : 0))),
    cases
  };
}
if (require.main === module) console.log(JSON.stringify(evaluateRetrieval(), null, 2));
