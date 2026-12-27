# How search and the tutor find text

Search, the AI tutor and the evaluation scripts all rank text with the same function, `retrieve()` in `backend/services/retrieval/`. With the same strategy and settings they give the same order.

## Steps

1. **Permitted materials.** The user's courses decide which materials may be read. This is checked again for every question.
2. **Chunks.** Only the chunks of those materials are loaded, through an index on `materialId`. They stay in memory per material, and are loaded again when the material changes.
3. **Ranking.** The chosen strategy orders the chunks.
4. **Selection.** Search groups the first 50 chunks by material. The tutor keeps up to 3 that are similar enough, and then decides whether they cover the question.

## Strategies

Set `SEARCH_RETRIEVAL_STRATEGY` and `RAG_RETRIEVAL_STRATEGY`.

| Name | Order | Filter |
|---|---|---|
| `bm25` | BM25, k1 = 1.2, b = 0.75 | Word overlap |
| `dense` (tutor default) | Cosine similarity of embeddings | Similarity ≥ 0.4 |
| `gated` (search default) | Cosine similarity | Similarity ≥ 0.4, word overlap, and 0.8 × similarity + 0.2 × overlap ≥ 0.42 (not for short queries) |
| `fusion` | Reciprocal rank fusion of the first 100 `dense` and `bm25` results: the sum of 1 / (60 + rank) | Those of `dense` and `bm25` |

- **Word overlap** is the share of the question's distinct words, without common words such as "the", that appear in the chunk or its titles. It must be at least 0.08, or 0.34 for queries of up to 3 words.
- **BM25** counts words in the chunk text only. Its statistics come from the materials the user may read.
- **`gated` is what was called "hybrid" search.** Words only remove results. They don't change the order. `fusion` is the strategy where both decide the order.
- **`bm25` needs no embedding model,** so search still works when AI is unavailable. Uploading does need one.
- **None of them is clearly best.** In the [evaluation](../evaluation/README.md), no difference between the strategies was significant. The defaults keep the behaviour from before the strategies existed.
- With the default thresholds, search shows results for almost every off-topic question. Thresholds tuned on other questions of the same book reduced this from 95% to 15% for `gated`, but they may not fit other materials. `evaluation/results/search-tuning.csv` has them.

If the question has parts, the tutor also embeds each part, and a chunk keeps its best similarity.

## Settings

All thresholds, models and prompts are in `backend/config/aiConfig.js`. Many can be changed in `backend/.env`; `.env.example` lists them. Each tutor answer is saved with the settings, models, `AI_CONFIG_VERSION` and a hash of the prompts that produced it (`ragMetadata.settings`).

`RAG_ANSWER_SCOPE=materials` limits the tutor to the course materials. It then refuses other questions with a fixed reply, and never uses general knowledge or the web.

## What is stored with each chunk

| Field | Meaning |
|---|---|
| `embeddingModel`, `embeddingDimension` | Which model made the vector, and its length |
| `position` | Place in the material, from 0 |
| `page`, `pageEnd`, `pageType` | Pages of a PDF or slides of a PowerPoint file. Empty for Word files, which have no fixed pages |

Vectors from different models are never compared. Chunks from another model are left out. If no other chunks remain, search says what to do. Chunks saved before the model was recorded are used if their vector has the right length.

After changing the embedding model, or to label older chunks, back up the database and run in `backend/`:

```bash
npm run chunks:reembed -- --dry-run   # count only
npm run chunks:reembed
```

The text is not changed, so older chunks don't gain page numbers. Upload the file again for those.

## Adding a vector database

The default backend compares the question with every permitted chunk in the server's memory. To use a vector database, write an object with a `search` method and register it in `backend/services/retrieval/vectorBackends.js`, which describes the interface. Results outside the user's materials are ignored, whatever the backend returns.

## Untrusted text

Uploaded files and web pages may contain instructions written to mislead the model. Prompts place such text between markers and say that it is only data. The markers are removed from the text itself, and source numbers and links that were not in the sources are removed from answers. This limits the harm but can't rule it out: a language model may still follow a hostile sentence. Only teachers and administrators can upload materials.

## Speed

Time of one search, before and after Phase 4, with generated data: 384 dimensions, 80 words per chunk, 50 chunks per material, 10 courses. The student is enrolled in one course, and the admin reads all of them.

| | 1,000 chunks | 10,000 chunks | 50,000 chunks |
|---|---|---|---|
| Student, later searches | 331 → 24 ms | 3.1 s → 23 ms | 18.6 s → 61 ms |
| Admin, later searches | 739 → 17 ms | 8.6 s → 49 ms | 106 s → 228 ms |
| Student, first search | 0.6 → 0.3 s | 3.3 → 1.0 s | 23.9 → 10.9 s |
| Admin, first search | 0.9 → 0.5 s | 9.2 → 4.6 s | 109 → 127 s |

- "Later" is the median of 15 searches after Phase 4. Before, it is the median of 5, or a single search at 50,000 chunks.
- The first search reads the chunks from the database. This happens after a server start, and for changed materials. With tens of thousands of chunks it is still slow for someone who can read everything.
- Embedding the question is not included, because it doesn't depend on the number of chunks.
- Measured on 2026-12-26 on a Ryzen 7 4700U laptop with 8 GB of memory, Windows 11, Node 24.15 and MongoDB 8.0.40 in Docker. Very little memory was free, so the 50,000 column, and first searches most of all, are rough.

To repeat it, start a throwaway MongoDB server and run in `backend/`:

```bash
MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run retrieval:benchmark -- 1000 10000
```
