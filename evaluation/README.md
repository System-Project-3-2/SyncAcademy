# Evaluation

Recommendations are measured on their own, with simulated students: see [recommendation/README.md](recommendation/README.md). It is complete and needs no labels.

The rest of this page is about search, the AI tutor and quiz generation, measured with the application's own code. No database is used.

**Status:** the corpus, questions, scripts and model outputs are here. The relevance and quality labels are not, because only people may give them. Until then `results/` holds only the tables that need no labels.

## Reproduce the tables

Node.js 20.19 or newer is enough. Ollama is not needed, because the embeddings and the models' answers are stored.

```bash
npm --prefix backend ci
npm --prefix evaluation run report
```

This writes each table to `results/` as CSV and LaTeX, and lists the tables that still wait for labels.

## What is measured

| Part   | Material                                                                                  | Compared                                                                                                                          | Reported                                                                   |
| ------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Search | 60 answerable and 30 off-topic questions; a third is for tuning, the rest is the test set | `bm25`, `dense`, `gated`, `fusion`, with two embedding models, default and tuned settings                                         | Precision@5, Recall@10, nDCG@10, MRR, off-topic questions that get results |
| Tutor  | 24 answerable and 12 off-topic test questions                                             | Materials only; the same without the relevance gate; the same with self-evaluation; materials and general knowledge; no retrieval | Refusals, grounded answers, correct answers                                |
| Quiz   | 40 passages, one question from each; the model gave 32 usable ones                        | Before and after the word-overlap filter                                                                                          | Correct key, one correct option, clear, supported                          |
| Speed  | 90 searches, 12 answers, 12 quiz questions                                                |                                                                                                                                   | Median and 95th percentile                                                 |

- **Corpus:** _Open Data Structures_ (Java edition) by Pat Morin, [CC BY 2.5 Canada](https://creativecommons.org/licenses/by/2.5/ca/). `corpus/corpus.json` has the source, checksum and pages used.
- **Questions:** Claude drafted them. A question that turns out to have no relevant passage, or an off-topic one that the book answers, is left out of the scores and named in the table.
- **Passages to label:** the first ten of every strategy, embedding model and setting that can be reported. Relevant passages that nothing found are unknown, so recall is relative to this pool.
- **Statistics:** 95% bootstrap intervals over questions, a paired randomisation test against `gated` with Holm's correction, Wilson intervals for shares, and Cohen's kappa for agreement. Random steps have a fixed seed.
- **Tuning** uses the development questions only: the mean of nDCG@10 for answerable questions and, for off-topic ones, 1 if nothing is shown.
- **Self-evaluation** is not a separate run. Answers of the materials-only tutor that it rejects count as refused.
- **The tutor's web search is off**, because its results change from day to day.

## Label

Two people label **on their own**. Do not compare or discuss before both are done with a part.

1. Open `labelling/index.html` in a browser. It works without a server or internet.
2. Choose the part, and whether you are annotator a or b. The order is different for each person.
3. Answer each question. Number keys choose an answer and Enter goes on. Labels stay in that browser, so use the same one each time. To go on elsewhere, choose the same part and person there and open your saved file.
4. Press **Save CSV** now and then, and at the end. Put the file, for example `search-a.csv`, into `labels/`. If the browser added a number to the name, the highest number is the newest copy: use that one and remove the number.
5. When both files are complete, sit together. Choose **both, resolving differences**, open both files of the part at once, agree on each difference, and save. That file, for example `search-final.csv`, goes into `labels/` too.
6. Run the report command above. It says what is missing.

Search has 1,387 passages. At 10 to 15 seconds each that is 4 to 6 hours per person. The tutor and quiz parts are much smaller, but each answer takes longer to check.

How to grade a passage:

| Grade                | Use it when                                                                        |
| -------------------- | ---------------------------------------------------------------------------------- |
| No help              | A student could not use it to answer the question, even if it is on the same topic |
| Helps                | It gives a part of the answer                                                      |
| Answers the question | A student could answer from this passage alone                                     |

**Known limits:** the tutor's answers are shown without the name of the set-up, but their wording can give it away. Answers are judged against the same passages in every set-up, also when the tutor saw none.

## Make new outputs

Needs Ollama with `hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16`, `all-minilm` and `llama3.2:3b`, and `OLLAMA_MODEL=llama3.2:3b`. Run these inside `evaluation/`.

| Command                                 | Does                                                  | When                                                 |
| --------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `npm run embed`                         | Embeds passages and questions                         | After changing the corpus, questions or passage size |
| `npm run run:tutor`, `npm run run:quiz` | Adds missing answers and quiz questions to `outputs/` | After deleting an output file                        |
| `npm run speed`                         | Measures times                                        | With other programs closed                           |
| `npm run tasks`                         | Rebuilds what the labelling page shows                | After any of the above                               |

New outputs need new labels. Do not change questions or outputs once labelling has started.
