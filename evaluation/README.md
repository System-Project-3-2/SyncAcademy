# Evaluation

Recommendations are measured on their own, with simulated students: see [recommendation/README.md](recommendation/README.md). It is complete and needs no labels.

The rest of this page is about search, the AI tutor and quiz generation, measured with the application's own code. No database is used.

**Status:** complete. The corpus, questions, scripts, model outputs, labels and result tables are here.

## Reproduce the tables

Node.js 20.19 or newer is enough. Ollama is not needed, because the embeddings and the models' answers are stored.

```bash
npm --prefix backend ci
npm --prefix evaluation run report
```

This writes each table to `results/` as CSV and LaTeX. If labels are missing, it says which.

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

**Equal labels can be wrong too.** To correct them, sit together and choose **both, looking again at equal labels**. Open both files, as in step 5. For search, it shows the passages that both graded "No help" or "Helps". Change only what you both find wrong, and save. The file has only the changes: put it into `labels/` as, for example, `search-corrected.csv`. The files of the two people stay as they are, and so does the agreement. The report command says how many labels were corrected.

For search, passages that both graded "Answers the question" are not shown again. **Correct in both directions,** and not only upwards: otherwise the scores rise for no good reason. **Report how many corrections there were,** and look at the passages of every question, not only at those of one strategy. No such file exists for the present results.

Search has 1,387 passages. At 10 to 15 seconds each that is 4 to 6 hours per person. The tutor and quiz parts are much smaller, but each answer takes longer to check.

How to grade a passage:

| Grade                | Use it when                                                                        |
| -------------------- | ---------------------------------------------------------------------------------- |
| No help              | A student could not use it to answer the question, even if it is on the same topic |
| Helps                | It gives a part of the answer                                                      |
| Answers the question | A student could answer from this passage alone                                     |

**Known limits:** the tutor's answers are shown without the name of the set-up, but their wording can give it away. Answers are judged against the same passages in every set-up, also when the tutor saw none.

## How these labels were made

Two of the authors labelled in **two rounds**, because the rules were not clear to them in the first one.

1. Each labelled everything alone. Agreement was low.
2. After clarifying the rules, each went through their own labels alone and changed those that seemed wrong. For search both did this. For the tutor and quiz only annotator b did. Before this round they had seen how often their labels differed, and for some questions in which direction.
3. They resolved the remaining differences together.

| Part   | Question           | Kappa, round 1 | Kappa, round 2 |
| ------ | ------------------ | -------------- | -------------- |
| Search | Grade              | 0.25           | 0.74           |
| Tutor  | Answered           | 0.84           | 0.84           |
| Tutor  | Grounded           | 0.39           | 0.53           |
| Tutor  | Correct            | 0.00           | 0.30           |
| Quiz   | Correct key        | 0.56           | 0.62           |
| Quiz   | One correct option | 0.35           | 0.67           |
| Quiz   | Clear              | 0.24           | 0.87           |
| Quiz   | Supported          | 0.62           | 0.69           |

`results/agreement.csv` has round 2. The files of round 1 were not kept, so its values can't be calculated again. **Report both rounds** wherever agreement is reported.

What to keep in mind when reading the results:

- About three quarters of the search passages are graded "Helps", so Precision@5 is high for every strategy. Read it together with the check below.
- Some passages that both graded alike may still be wrong. Only differences were discussed.
- Agreement on whether the tutor's answers are correct is low.

## Check of the search grades by an AI model

**These grades are not labels, and no other table uses them.** They show how far the search results depend on grades that both people gave but that may be wrong.

Claude Opus 5.6 went through the 1,231 pairs of a question and a passage that both graded "No help" or "Helps" (629 different passages), and applied the rules above. It would change 770 grades, and was sure about 650:

| Change                                         | Sure | Not sure |
| ---------------------------------------------- | ---- | -------- |
| "Helps" to "No help"                           | 554  | 89       |
| "No help" or "Helps" to "Answers the question" | 87   | 18       |
| "No help" to "Helps"                           | 9    | 13       |

`labels/search-ai-check.csv` has every change with a reason, and `results/search-ai-check.csv` the scores. With bge-small and default settings:

| Strategy | P@5, two annotators | P@5, AI where sure | nDCG@10, two annotators | nDCG@10, AI where sure |
| -------- | ------------------- | ------------------ | ----------------------- | ---------------------- |
| `bm25`   | 0.835               | 0.595              | 0.760                   | 0.547                  |
| `dense`  | 0.870               | 0.695              | 0.799                   | 0.686                  |
| `gated`  | 0.865               | 0.695              | 0.794                   | 0.681                  |
| `fusion` | 0.860               | 0.675              | 0.781                   | 0.639                  |

- **The scores depend on the grades.** Report P@5 and nDCG@10 with both, not only the higher ones.
- **What holds:** `gated`, `dense` and `fusion` do not differ clearly, with either model.
- **What does not:** with the AI's changes, `bm25` has a lower nDCG@10 than `gated` with bge-small (p = 0.004 after Holm's correction, 0.009 with all 770 changes). With the annotators' grades, and with MiniLM, there is no clear difference.

**Limits of this check:** the model saw the grades of the two people, and Claude also drafted the questions, so the check is not independent. It did not look at passages on which the two people first differed, or that both graded "Answers the question". One of the annotators reports agreeing with most of the first 50 changes. These cover only the first few questions, and the exact number is not recorded.

## Make new outputs

Needs Ollama with `hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16`, `all-minilm` and `llama3.2:3b`, and `OLLAMA_MODEL=llama3.2:3b`. Run these inside `evaluation/`.

| Command                                 | Does                                                  | When                                                 |
| --------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| `npm run embed`                         | Embeds passages and questions                         | After changing the corpus, questions or passage size |
| `npm run run:tutor`, `npm run run:quiz` | Adds missing answers and quiz questions to `outputs/` | After deleting an output file                        |
| `npm run speed`                         | Measures times                                        | With other programs closed                           |
| `npm run tasks`                         | Rebuilds what the labelling page shows                | After any of the above                               |

New outputs need new labels. Do not change questions or outputs once labelling has started.
