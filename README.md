# StudyLens — Local AI Study Assistant

A document-grounded study assistant that combines a **React + TypeScript** interface with a **NestJS** API and a locally hosted **Ollama** language model. Ask questions about PDF, TXT or Markdown notes, inspect page-level evidence, and compare retrieval results against a small reproducible benchmark.

The project is a learning prototype, not a production research system. It runs locally and requires no hosted model API key. No cloud AI calls, accounts, or database service are required.

## Features

- PDF text extraction with page provenance, UTF-8 TXT and Markdown ingestion
- Overlapping chunks and BM25 retrieval (term frequency, corpus IDF and document-length normalization)
- Local LLM calls with a structured context payload and constrained citation identifiers
- Evidence-only mode when Ollama is unavailable or returns invalid citations
- Abstention when lexical evidence is insufficient
- 12-question retrieval benchmark and source-inspection UI
- Session-scoped in-memory documents; remove sources or start a new session

## Run locally

Requirements: Node.js 22+ and npm, plus [Ollama](https://ollama.com/) for generated answers.

```bash
git clone <your-repo-url>
cd ai-study-rag
npm ci
ollama pull llama3.2:3b
ollama serve       # only if the Ollama service isn't already running
```

In a separate terminal:

```bash
npm run dev
```

Open **http://127.0.0.1:5173**. Click **Try sample notes** or upload a document, then ask a question. If Ollama is not installed, the UI clearly labels retrieved passages instead of presenting simulated answers as generated text.

Model configuration is optional. Default: `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `OLLAMA_MODEL=llama3.2:3b`. To override on macOS/Linux: `OLLAMA_MODEL=qwen2.5:3b npm run dev` (pull the model first). On PowerShell: `$env:OLLAMA_MODEL = "qwen2.5:3b"; npm run dev`. Environment configuration is read from exported variables (see `.env.example`).

The API binds to localhost on port 3000. The Vite dev and preview servers proxy `/api` to that port. Do not expose the unauthenticated development API publicly.

For a production build on your own machine:

```bash
npm run build
npm run start
# In another terminal:
npm run preview -w @study/web
```

Open **http://127.0.0.1:4173**.

## System design

```mermaid
flowchart LR
  UI[React study workspace] -->|Upload notes| API[NestJS API]
  API --> Parser[PDF or text extraction]
  Parser --> Chunk[Overlapping chunks with page IDs]
  Chunk --> Store[Session index]
  UI -->|Question| API
  API --> Rank[BM25 retrieval and coverage gate]
  Store --> Rank
  Rank -->|Relevant passages| Prompt[Structured context prompt]
  Prompt --> Ollama[Local Ollama model]
  Ollama --> Validate[Validate citation IDs]
  Validate --> UI
  Rank -->|Insufficient evidence| UI
```

See [architecture decisions](docs/ARCHITECTURE.md) for retrieval scoring, tradeoffs, trust boundaries and limitations.

### API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Check local model status |
| POST | `/api/collections` | Create study session |
| GET | `/api/collections/:id` | List documents and chunk counts |
| POST | `/api/collections/:id/documents` | Upload one document as multipart field `file` |
| POST | `/api/collections/:id/sample` | Load six sample notes pages |
| DELETE | `/api/collections/:id/documents/:docId` | Remove source and indexed passages |
| POST | `/api/collections/:id/ask` | Send JSON `{"question":"..."}` |
| GET | `/api/evaluate` | Run the labelled sample retrieval benchmark |

Responses distinguish `generated`, `retrieval-only`, and `insufficient`. Every retrieved source includes document name, page number, excerpt, and BM25 score. A retrieved passage is not necessarily proof of an answer.

## Test and evaluate

```bash
npm test
npm run evaluate
npm run build
```

The tests exercise chunking, source provenance, session isolation, model outage behavior, JSON schema/citation validation, abstention, and sample retrieval performance. The model interface tests use a mock HTTP response; they do **not** claim live-LLM answer quality. Run Ollama on your machine and verify actual answers against the notes.

On the bundled synthetic benchmark, 10 answerable and 2 unrelated questions are scored by page label:
- Hit@3: fraction of answerable queries with their labelled page in top three passages.
- MRR: mean reciprocal rank of the first labelled page.
- Abstention accuracy: fraction of unrelated questions rejected.

Results for this small dataset are not generalized performance. The project does not measure semantic faithfulness, response quality, or prompt-injection elimination.

## Repository map

```
apps/api/src/       NestJS routes, PDF extraction, retrieval, Ollama client, tests and evaluation
apps/web/src/       React interface and responsive styles
docs/               Architecture and design tradeoffs
.github/workflows/  Continuous integration
```

## Interview walkthrough

1. Explain how BM25 differs from embedding-based semantic retrieval.
2. Trace a question from chunk indexing to retrieval, prompt assembly, model output, and citation validation.
3. Show the behavior when Ollama is offline or a source does not support the question.
4. Explain why the benchmark is tiny and why real generation requires a separate evaluation set.
5. Discuss next steps: hybrid embeddings, persistent data, authentication and controlled evaluation of answer faithfulness.

This is a learning project built with AI-assisted development. Review and run the implementation yourself before presenting it as your work.
