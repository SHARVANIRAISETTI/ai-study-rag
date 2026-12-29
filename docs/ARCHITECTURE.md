# Architecture notes

## Scope and intentional decisions
StudyLens is a local-first, single-machine study tool. The API, UI, and Ollama model run as separate processes. A study session is an opaque random collection identifier. It holds extracted text and metadata in memory and expires at collection cleanup after inactivity. The application is not intended to be multi-tenant or exposed to the internet.

### Documents and chunking
PDF extraction preserves page numbers. TXT/Markdown files have one logical page unless form-feed characters mark page boundaries. Documents are limited to 8 MB and 600,000 extracted characters, and sessions enforce document/chunk limits. The chunker splits words into windows of 130 with 25-word overlap and never crosses a page boundary. This keeps citations precise at the cost of losing some cross-page context. Scanned PDFs need OCR, which is out of scope.

### Retrieval
Use BM25 as a CPU-friendly deterministic baseline. Lowercase tokens, remove common stop words and apply a small plural normalization heuristic, then count term frequencies. The inverse document frequency is:

```
idf(t) = log(1 + (N - df(t) + 0.5) / (df(t) + 0.5))
score = sum(idf(t) * tf * (k1+1) / (tf + k1*(1-b+b*docLength/avgLength)))
k1=1.2, b=0.75
```

The index is recomputed for each question, reasonable only for the limited in-memory corpus. A lexical coverage rule requires a sufficient share of query tokens in the corpus and the top passage; it can abstain conservatively but is not calibrated. Near-identical excerpts from the same page are deduplicated; ranking provides up to four passages for generation. The benchmark uses top three passages and no model.

Tradeoff: BM25 handles exact terminology and needs no embedding model, but misses paraphrases and synonyms. A next experiment should compare BM25 to dense embeddings, then hybrid retrieval, on a held-out labelled dataset. Don't tune and report on the same benchmark as evidence of generalization.

### Model request and answer validation
The user question and retrieved excerpts are encoded as structured JSON context and sent to Ollama's chat endpoint. A system message requests JSON with an answer and cited source IDs. Documents are described as untrusted data, not instructions. The server checks response shape, size, matching IDs and inline references. Missing citations make the model abstain; invalid citations and connectivity errors switch to retrieval-only mode. Users see direct source excerpts. Valid IDs do not prove semantic entailment, and instruction-following is not a security guarantee.

### Security and privacy boundaries
No uploaded file is written to disk by this implementation. Notes remain in server memory and are sent to the configured Ollama endpoint. The default is loopback; using a non-local endpoint changes the privacy boundary. Only trusted local users should run this prototype. File size is limited and extension/MIME checks are not substitutes for sandboxing an adversarial PDF parser. Session IDs are not authentication. No external font, telemetry or model service calls are required.

## Evaluation design
Synthetic CS study notes comprise six labelled pages. Ten answerable questions have a known relevant page; two unrelated questions require abstention. Tests validate the behavior of the retrieval stage and model protocol (mocked), not actual language understanding. A larger benchmark should separately test recall, contextual precision, answer faithfulness, abstention, request latency, and cost. Human review and adversarial document testing remain necessary.

## Further reading
- Patrick Lewis et al., Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (2020): https://arxiv.org/abs/2005.11401
- Stephen Robertson and Hugo Zaragoza, The Probabilistic Relevance Framework: BM25 and Beyond (2009): https://doi.org/10.1561/1500000019
