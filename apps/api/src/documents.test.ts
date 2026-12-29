import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DocumentStore, parseDocument } from './documents';

test('UTF-8 text ingestion, page splitting and source removal', async () => {
  const pages = await parseDocument('notes.txt', Buffer.from('Stack follows LIFO.\fQueue follows FIFO.'));
  assert.equal(pages.length, 2);
  assert.equal(pages[1].page, 2);
  const store = new DocumentStore();
  const session = store.create();
  const other = store.create();
  const doc = store.add(session.id, 'notes.txt', pages);
  assert.equal(store.list(session.id).chunks, 2);
  assert.equal(store.list(other.id).documents.length, 0);
  store.remove(session.id, doc.id);
  assert.equal(store.list(session.id).chunks, 0);
});
test('unsupported and fake PDF files are rejected', async () => {
  await assert.rejects(parseDocument('file.xlsx', Buffer.from('hello')));
  await assert.rejects(parseDocument('file.pdf', Buffer.from('not a pdf')));
});
test('sample is idempotent within one collection', () => {
  const store = new DocumentStore();
  const session = store.create();
  assert.equal(store.sample(session.id).id, store.sample(session.id).id);
  assert.equal(store.list(session.id).documents.length, 1);
});
