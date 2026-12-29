import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkPages, retrieve } from './retrieval';
import { SAMPLE_NAME, SAMPLE_PAGES } from './sample';
import { answerQuestion } from './rag';
import { evaluateRetrieval } from './evaluate';

const chunks = chunkPages('fixture', SAMPLE_NAME, SAMPLE_PAGES);
test('chunking preserves page references and overlapping tokens', () => {
  const result = chunkPages('a', 'notes', [{ page: 7, text: 'a b c d e f g h i j' }], 5, 2);
  assert.equal(result.length, 3);
  assert.equal(result[1].text, 'd e f g h');
  assert.equal(result[2].page, 7);
  assert.equal(new Set(result.map(x => x.id)).size, result.length);
});
test('retrieval ranks deadlock evidence first', () => {
  const result = retrieve('What are the Coffman conditions for deadlock?', chunks);
  assert.equal(result.answerable, true);
  assert.equal(result.sources[0].page, 2);
});
test('unrelated question abstains without calling Ollama', async () => {
  const mock = async () => { throw new Error('Should not be called'); };
  const result = await answerQuestion('What is photosynthesis in plants?', chunks, mock);
  assert.equal(result.mode, 'insufficient');
  assert.equal(result.sources.length, 0);
});
test('real API request uses structured context and maps valid model citations', async () => {
  let payload: any;
  const mock = async (_url: any, init?: RequestInit) => {
    payload = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ message: { content: JSON.stringify({ answer: 'ACID refers to the four transaction guarantees [S1].', citedSourceIds: ['S1'] }) } }));
  };
  const result = await answerQuestion('What does ACID stand for?', chunks, mock);
  assert.equal(result.mode, 'generated');
  assert.deepEqual(result.citedSourceIds, ['S1']);
  assert.equal(result.sources[0].page, 3);
  assert.equal(payload.stream, false);
  assert.equal(payload.format, 'json');
  assert.ok(payload.messages[0].content.includes('untrusted'));
});
test('model outages return explicitly labelled excerpts', async () => {
  const mock = async () => { throw new Error('connection refused'); };
  const result = await answerQuestion('What is TCP?', chunks, mock);
  assert.equal(result.mode, 'retrieval-only');
  assert.equal(result.answer, null);
  assert.ok(result.sources.length);
});
test('invented source IDs cannot become AI-generated answer', async () => {
  const mock = async () => new Response(JSON.stringify({ message: { content: JSON.stringify({ answer: 'Fake [S99]', citedSourceIds: ['S99'] }) } }));
  const result = await answerQuestion('What is TCP?', chunks, mock);
  assert.equal(result.mode, 'retrieval-only');
  assert.equal(result.answer, null);
});
test('model can abstain even when retrieval finds passages', async () => {
  const mock = async () => new Response(JSON.stringify({ message: { content: JSON.stringify({ answer: 'Insufficient evidence.', citedSourceIds: [] }) } }));
  const result = await answerQuestion('What is TCP?', chunks, mock);
  assert.equal(result.mode, 'insufficient');
  assert.ok(result.sources.length);
});
test('hand-labelled retrieval benchmark meets minimum target', () => {
  const score = evaluateRetrieval();
  assert.ok(score.hitAt3 >= 0.8, JSON.stringify(score));
  assert.equal(score.abstentionAccuracy, 1);
});
