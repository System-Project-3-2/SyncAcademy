# SyncAcademy: SoftwareX Submission Plan

**Goal:** make SyncAcademy ready for submission to SoftwareX as an Original Software Publication, with the best realistic chance of acceptance.

**Owners:** Jony, Niloy. **Implementer:** Claude, one phase at a time, on request.

**Baseline:** `origin/main` at `07b06d7` (2026-12-25). Facts below were checked against that commit unless marked otherwise.

No plan can guarantee acceptance, and a request for revisions is a normal outcome. This plan removes the reasons for rejection that we can control.

---

## 1. How to use this plan

Say to Claude: **"Implement Phase N from docs/SOFTWAREX_PLAN.md"**.

### Rules for Claude in every phase

1. Read this whole file first. Check that the phase's dependencies are `Done` in the status table. If not, say so before starting.
2. Run `git fetch` and compare with `origin/main`. If the local copy is behind, tell the owner and ask before pulling. Re-check this plan's facts against the current code, because the teammate may already have fixed something.
3. Work on the branch named in the phase, created from the latest `main`.
4. Do every task in the phase. If a task turns out to be wrong or impossible, explain why and record it under "Decision log". Never skip one silently.
5. Never connect tests or scripts to the real database, Cloudinary, or email. Use a throwaway database and mocks.
6. **Never invent data, labels, scores or citations.** If a result needs a person or a model that is not available, stop and ask.
7. Run every acceptance check and report real output, including failures.
8. Update the status table and decision log in this file.
9. Commit, push, pull, or open a pull request **only when the owner asks**. Never force-push. Never commit `.env`.
10. Ask before any large download (models, Docker images, PyTorch, MongoDB binaries).

### Git workflow

- One branch and one pull request per phase. The other teammate reviews it before merging.
- Pull the latest `main` before starting a phase and again before opening the pull request.
- When two phases run in parallel, stay inside the "Main files" listed for your phase. Tell the other person before touching theirs.

---

## 2. Status

| Phase | Title | Owner | Depends on | Status |
|---|---|---|---|---|
| 0 | Decisions and prerequisites | Both | none | In progress (0.1 and 0.2 done; the rest needs people) |
| 1 | Security and access control | **Jony** | 0 (0.1 only) | Done |
| 2 | Installation and portability | **Niloy** | 0 (0.1, 0.2) | Done |
| 3 | Automated tests and CI | **Jony** | 1, 2 | Done |
| 4 | Search and AI tutor core | **Niloy** | 1, 2 | Done |
| 5 | Learning analytics and data generator | **Jony** | 3 | Done |
| 6 | Search, tutor and quiz evaluation | **Niloy** | 4 | Labelled and reported; a few follow-ups are open (section 9) |
| 7 | Recommendation evaluation | **Jony** | 5 | Done |
| 8 | Knowledge-tracing research pipeline | **Jony** (was Niloy) | 5 | Done, without the optional public dataset (8.6) |
| 9 | Documentation | **Jony** | 4, 5, 6, 7, 8 | Done, except what needs people (moved to Phase 11) |
| 10 | Classroom pilot (recommended) | Both | 4, 5 | Skipped |
| 11 | Release v1.0.0 | **Niloy** | 9 | In progress. Only the demo video (11.9) is open before the tag |
| 12 | Paper | **Jony** | 6, 7, 8, 11 | In progress. A full draft is in `paper/`; the open tasks need people |
| 13 | Submission and revision | Both | 12 | Not started |

### Ollama work belongs to Niloy

Ollama is installed on Niloy's PC, so **every task that needs a running Ollama model is Niloy's**, whichever phase it appears in. Jony's phases must be completable without Ollama, using the fakes from 3.1 or the Hugging Face embedding provider.

| Task needing Ollama | Phase |
|---|---|
| Ollama embedding provider and the Compose profile | 2.3, 2.6 |
| Manual check of the real tutor and quiz generator after Phase 1 and Phase 3 changes | Review of 1 and 3 |
| Conversation memory, prompts, self-evaluation | 4.6, 4.8, 4.10 |
| Embedding similarity for tagging, if tested with Ollama embeddings | 5.4 (run only; Jony writes the code) |
| Tutor and quiz evaluation runs, speed measurements | 6.4, 6.5, 6.6 |
| Screenshots and video of the tutor and quiz generator | 9.3, 9.10 |
| Hosting the model during the pilot | 10.3 |
| Checks with Ollama, and the clean install test with AI features on | 11.4 to 11.8 |

If Claude is implementing one of Jony's phases and a step needs Ollama, it must not install it. Finish the rest, and list that step for Niloy in the decision log.

### What can run in parallel

| Step | Jony | Niloy |
|---|---|---|
| A | Phase 0 | Phase 0 |
| B | Phase 1 | Phase 2 |
| C | Phase 3 | Phase 4 |
| D | Phase 5 | Phase 6 |
| E | Phase 7, then Phase 8 | Phase 6 labels |
| F | Phase 9 | Review of 9, then Phase 11 |
| G | Phases 12 and 13 together | Phases 12 and 13 together |

Phase 10 can start any time after step D and run alongside the rest.

The split follows the project's RACI table where practical. Jony led the Synthetic Data Lab. Niloy led material processing, the tutor, the quiz generator and the recommendation engine. Recommendation evaluation goes to Jony because it depends on the generator, and it gives that engine a second pair of eyes.

---

## 3. What the journal checks

Sources: the [SoftwareX review form](https://legacyfileshare.elsevier.com/promis_misc/softwarex-reviewer-form.pdf) (2024 copy) and the [SoftwareX template dated March 2026](https://legacyfileshare.elsevier.com/promis_misc/softwarex-software-update-template.docx). That template is for software *updates*. The original-publication template must be checked in Phase 0.

| Requirement | Covered by |
|---|---|
| Public GitHub repository (no other host accepted) | Already public |
| Well-documented `README.md` and a `Licence.txt`; the paper is returned without them | 2, 9 |
| Approved open-source licence, also stated in source files | 2 |
| Reviewer can install and run it from the documentation | 2, 11 |
| Reviewer can reproduce the described experiments | 6, 7, 8 |
| Automated tests that exercise all main features | 3 |
| Readable, maintainable code | 3, 4, 5 |
| API documentation, user manual, dependency description | 9 |
| Evidence of research impact and of possible reuse | 5, 6, 7, 10, 12 |
| Convincing evaluation and comparison with past work | 6, 7, 12 |
| Complete metadata table | 12 |

---

## 4. Current state

### Already fixed in `07b06d7`

- Login rejects unverified accounts, and no longer returns the password hash or OTP.
- Development-only email addresses are ignored when `NODE_ENV=production`.
- `npm ci` resolves in the backend and frontend.
- The server starts without an OpenAI key.
- A failed upload no longer leaves an unsearchable material.
- The frontend test passes, and so do all 22 backend tests.

### Still open

| # | Gap | Evidence | Phase |
|---|---|---|---|
| G1 | **Fixed in Phase 1.** Tutor retrieval is not limited to a student's enrolled courses | `chatController.js`, `adaptiveRetriever.js` | 1 |
| G2 | **Fixed in Phase 1.** Fetching a material or its signed URL by ID does not check enrolment | `materialController.js` | 1 |
| G3 | **Fixed in Phase 1.** Students can post learning events without validation of enrolment or outcome | `knowledgeTracingController.js` | 1 |
| G4 | **Fixed in Phase 1.** No rate limits, security headers or CORS allow-list | `server.js` | 1 |
| G5 | **Fixed in Phase 1.** User text goes into regular expressions unescaped | search, course, material, admin, enrolment controllers | 1 |
| G6 | **Fixed in Phase 2.** `engines` and the README say Node 18, but Mongoose 9 needs 20.19 or later | `backend/package.json` | 2 |
| G7 | **Fixed in Phase 2.** No licence, and `.gitignore` excludes every `.txt` file | repository root | 2 |
| G8 | **Fixed in Phase 2.** No container setup or demo data. Running it needs Atlas, Cloudinary and Hugging Face accounts | repository | 2 |
| G9 | **Fixed in Phase 3.** Tests cover only mastery, recommendation and topic-tag helpers. No CI | `backend/tests` | 3 |
| G10 | **Fixed in Phase 4.** Tutor receives chat history but never uses it | `ragService.js` | 4 |
| G11 | **Fixed in Phase 4.** Every query loads all chunks before filtering. The embedding model is not recorded per chunk | `searchController.js`, `adaptiveRetriever.js` | 4 |
| G12 | **Fixed in Phase 5.** Mastery barely moves: after 10 quizzes, 0% correct gives 0.41 and 100% correct gives 0.59 | `ktModelService.js`, `ktMasteryEngine.js` | 5 |
| G13 | **Fixed in Phase 5.** Synthetic students have no topic-specific weakness. The weakest topic repeats across two samples 16.5% of the time, and chance is 16.7% | `syntheticDataController.js` | 5 |
| G14 | **Fixed in Phase 5.** The generator is unseeded and creates no material chunks, so search and the tutor cannot use its materials | `syntheticDataController.js` | 5 |
| G15 | **Fixed in Phases 6 and 7.** Reported results have no script or data in the repository | `report.tex` | 6, 7 |
| G16 | **Measured in Phase 6:** the filter does not show quality. Quiz "grounding" passes at 20% word overlap, which does not measure question quality | `quizGeneratorService.js` | 6 |
| G17 | **Fixed in Phase 8.** ML training crashes on current pandas and scikit-learn. No `requirements.txt` | `backend/ml` | 8 |
| G18 | **Fixed in Phase 8.** The origin of the committed KT dataset is undocumented | `backend/ml/data` | 8 |
| G19 | **Phases 5 and 9 done**, the paper (12) is left. The report describes features that differ from the code (section 5) | `docs/course-report/report.tex` | 5, 9, 12 |
| G20 | **Fixed in Phase 5.** AI-generated quiz questions without a teacher's tag become `unknown_topic`, so their results cannot lead to topic-based recommendations | `quizController.js` | 5 |

---

## 5. Claims that must match the code

A paper that describes something the code does not do can be rejected for that alone. For each row, either build the feature or drop the claim.

| Report says | Code does | Decision |
|---|---|---|
| Embedding model is `all-MiniLM-L6-v2` | Uses `bge-small-en-v1.5` | **Done.** Correct in the documentation. The paper names `bge-small-en-v1.5` (12) |
| Auto-tagging combines alias overlap and embedding similarity | Names and aliases, and similarity only when nothing is named | **Done.** Measured in 11.4. The paper can claim it with the numbers in `docs/ANALYTICS.md` (12) |
| Materials are auto-tagged on upload | **Built in Phase 5.** Suggested when the teacher chooses none, then confirmed by the teacher | **Done.** Described as suggestions |
| Topic scores use exponential recency weights | **Built in Phase 5** | **Done** in the documentation. Use the formula in `docs/ANALYTICS.md` (12) |
| Recommendation rank is the mean of (1 - score) over a material's tags | **One formula since Phase 5.** It is not that mean | Use the formula in `docs/ANALYTICS.md` (12) |
| Simple queries: top 3, threshold 0.42. Moderate: 5, 0.40. Complex: 8, 0.38 | No such table since the tutor rewrite: up to 3 chunks, similarity at least 0.65 and within 0.08 of the best | **Done.** The documentation has no such table and points to `config/aiConfig.js` |
| Simple queries produce 2 sub-queries | Simple queries produce 1 | **Done.** Not claimed anywhere |
| Quiz questions inherit topic tags from the source material | **Built in Phase 5** | Keep the claim (12) |
| "Hybrid" search | Lexical overlap filters results, but ranking uses cosine only | **Done.** Defined in `docs/RETRIEVAL.md` and compared in Phase 6. The paper says `gated`, not "hybrid" (12) |
| Precision@5 0.74, grounded 87%, quiz 83%, MRR 0.68 | Not reproducible from the repository | **Done.** Replaced with the results of Phases 6 and 7. Do not reuse the old numbers (12) |

---

## 6. Positioning

Avoid: "We built an LMS with AI." Similar systems exist.

Aim for: **an open, reproducible platform for experimenting with retrieval, grounded tutoring and recommendation inside a working LMS.** It lets a researcher:

1. Swap retrieval strategies and compare them with one command.
2. Generate seeded synthetic learners whose weaknesses are known, so a recommender can be tested against ground truth.
3. Export learning events for knowledge-tracing research.
4. Run the same components with real students.

This is only true once Phases 4 to 8 are done.

Related SoftwareX papers to read and compare with: [VisualCodeMOOC](https://www.sciencedirect.com/science/article/pii/S2352711025000391), [Bio-Eng-LLM AI Assist](https://www.sciencedirect.com/science/article/pii/S2352711025002274), [Knotis](https://www.sciencedirect.com/science/article/pii/S235271102600751X). Also cover Moodle and Google Classroom, including their current AI features.

---

# Phases

## Phase 0: Decisions and prerequisites

**Owner:** Both. These need people. Claude can prepare drafts.

- [x] **0.1 Sync.** Both pull the latest `main`. Jony's local copy was one commit behind on 2026-12-25.
- [x] **0.2 Licence.** Choose one; MIT is the simplest. Every contributor must agree in writing. Git history shows a third contributor (`CodingABoveHEAd`, 4 commits) besides Jony and Niloy. Check university rules on student work.
- [ ] **0.3 Supervisor.** Agree on the venue, authorship, author order and corresponding author.
- [ ] **0.4 Read the current [Guide for Authors](https://www.sciencedirect.com/journal/softwarex/publish/guide-for-authors) in a browser**, since it blocks automated access. Record here: word limit (sources disagree between 3,000 and 4,000), figure limit, approved licences, AI-use declaration, publishing charge. Download the original-publication template.
- [ ] **0.5 Fee.** Confirm the waiver. Bangladesh was listed in [Research4Life Group A](https://research4life.org/access/eligibility/), for which [Elsevier](https://www.elsevier.com/openaccesspricing) waives fees in fully open access journals. Mixed-country author teams may be treated differently.
- [ ] **0.6 Overlap.** Confirm that no other paper based on this work is published or under review.
- [ ] **0.7 Database.** The Atlas host in Jony's `.env` did not resolve at first on 2026-12-25, but did later that day. Confirm that it works. Development should use a separate database from the live site.
- [ ] **0.8 Deployed site.** Redeploy with the login fix and `NODE_ENV=production`. Review the admin accounts and remove any that nobody recognises. Rotate `JWT_SECRET`, which signs everyone out.
- [x] **0.9 Evaluation corpus.** Choose lecture material we may redistribute, such as openly licensed textbooks or our own slides. Teachers' slides need written permission.
- [x] **0.10 Pilot.** Decide whether to run Phase 10, and ask early what approval KUET requires. **Decided on 2026-12-29: no pilot.**

**Done when:** each decision is recorded in the decision log.

---

## Phase 1: Security and access control

**Owner:** Jony. **Branch:** `phase-1-security`
**Main files:** `server.js`, new `app.js`, `middleware/`, auth, OTP, user, chat, material and knowledge-tracing controllers, `services/adaptiveRetriever.js` (scoping only), `utils/courseAccess.js`

- [x] **1.1 Split `app.js` from `server.js`** so tests can load the API without opening a port, connecting to a database or starting cron jobs.
- [x] **1.2 Minimal API test setup** with a throwaway MongoDB. Support an existing database through `MONGO_TEST_URI`, so nobody is forced to download a binary. Refuse to run if the URI equals `MONGO_URI`.
- [x] **1.3 Tutor scoping.** Students retrieve only from actively enrolled courses, teachers from courses they manage, admins from all. Client filters can narrow this scope but never widen it.
- [x] **1.4 Material access.** Apply the same rule to material-by-ID, signed URLs and search suggestions. Co-teachers should have access to their course's materials.
- [x] **1.5 Learning events.** Check enrolment. Clients may report only views, downloads and hints. The server alone records correctness and scores.
- [x] **1.6 Course checks** on taxonomy listing, enrolment counts and per-course mastery endpoints.
- [x] **1.7 Development accounts.** Require an explicit opt-in such as `ALLOW_TEST_EMAILS=true`, instead of relying on `NODE_ENV` being set.
- [x] **1.8 OTP hardening.** Store OTPs hashed, limit attempts, add a resend endpoint, and keep signup and reset OTPs separate. Add "resend code" to the frontend.
- [x] **1.9 Email change** must be verified before it takes effect, and must not lock the user out or change the implied role.
- [x] **1.10 Rate limits** on auth, OTP, chat, search and quiz generation. Add `helmet`, a configurable CORS allow-list and request size limits.
- [x] **1.11 Input safety.** Escape text used in regular expressions, enforce string types on auth input, and cap pagination limits.
- [x] **1.12 Tokens.** One configurable lifetime (login uses 1 hour, OTP verification 7 days). Stop accepting login tokens in query strings, or restrict that to short-lived download tokens.
- [x] **1.13 Errors.** Return generic messages for server errors, and log the details.
- [x] **1.14 Assignment signals.** Do not let recommendations reveal a grade before its result is published.
- [x] **1.15 Dependencies.** Fix `npm audit` findings that do not need breaking upgrades. List the rest with a reason.

**Acceptance**

- API tests prove, for each rule above, that access is refused to: anonymous users, unenrolled students, the wrong teacher, and students from another course. They also prove that legitimate access works.
- All existing tests pass, and the frontend builds.
- No critical `npm audit` finding remains in backend runtime dependencies, or each exception is documented.

---

## Phase 2: Installation and portability

**Owner:** Niloy. **Branch:** `phase-2-install`
**Main files:** repository root, `package.json` files, `.env.example`, `config/`, `services/embeddingServices.js`, `utils/cloudinary*.js`

The target is a reviewer with Docker and no accounts who has the system running from the README.

- [x] **2.1 Node version.** Set `engines` to a supported range that satisfies all dependencies, add `.nvmrc`, and correct the README.
- [x] **2.2 Licence.** Add `Licence.txt` with the text chosen in 0.2, and add a `.gitignore` exception for it and for `requirements*.txt`. Add the `license` field to each `package.json` and an SPDX header to each source file. Confirm with `git check-ignore`.
- [x] **2.3 Embedding providers.** Add a local option through Ollama beside Hugging Face and OpenAI. Make the model configurable. Show a clear error if a provider is not configured.
- [x] **2.4 Local file storage** as an alternative to Cloudinary, with the same access checks as signed URLs.
- [x] **2.5 Email optional.** The system must be usable without email credentials, through pre-verified demo accounts.
- [x] **2.6 Docker Compose** for MongoDB, backend, frontend and an optional Ollama profile. Use pinned image versions, health checks and named volumes.
- [x] **2.7 Startup validation.** Check environment variables at startup, and name any that are missing or invalid.
- [x] **2.8 Demo seed.** `npm run seed:demo` creates one account per role, a small course from the redistributable corpus, chunks, quizzes and events. It must be repeatable, and must refuse to run against a database that holds other data.
- [x] **2.9 Clean up.** Remove hard-coded deployment URLs from the frontend, and list every variable the code reads in `.env.example`.

**Acceptance**

- From a fresh clone, the documented commands lead to a working login for each role, with no external accounts.
- Search returns results on the demo course using local embeddings.
- Steps are verified on Windows and on Linux (Linux may be through CI or a container).
- Without Ollama, the rest of the application still works and AI features show a clear message.

---

## Phase 3: Automated tests and CI

**Owner:** Jony. **Branch:** `phase-3-tests`
**Main files:** `backend/tests/`, `frontend/src/**/*.test.js`, `.github/workflows/`

- [x] **3.1 Fakes** for the LLM, embeddings, storage and email, so tests are fast, offline and repeatable.
- [x] **3.2 API tests for every main feature:** authentication, courses, enrolment, invitations, materials, search, tutor, quizzes (generate, publish, schedule, attempt, results), assignments and grading, announcements, discussions, events and marks, notifications, feedback, recommendations, admin, synthetic data.
- [x] **3.3 Unit tests:** chunking, cosine similarity, query analysis, relevance gate, self-evaluation parsing, quiz JSON repair, grounding check, PDF, DOCX and PPTX extraction with small fixtures.
- [x] **3.4 Frontend tests:** login, protected routes, search, taking a quiz, tutor chat.
- [x] **3.5 One end-to-end path:** teacher uploads material and publishes a quiz; student enrols, searches, takes the quiz and receives a recommendation.
- [x] **3.6 Lint and formatting** for the backend, and removal of existing frontend lint warnings.
- [x] **3.7 GitHub Actions** on every pull request: install, lint, test, build, Docker build, coverage.
- [x] **3.8 Split large controllers** (over about 800 lines) where tests now make that safe.

**Acceptance**

- One command runs all tests offline, and CI is green on `main`.
- Every main feature has at least one success test and one failure test.
- Coverage is reported. Target at least 70% of backend lines, without padding.

---

## Phase 4: Search and AI tutor core

**Owner:** Niloy. **Branch:** `phase-4-retrieval`
**Main files:** `services/ragService.js`, `services/adaptiveRetriever.js`, `services/queryAnalyzer.js`, `controllers/searchController.js`, `controllers/chatController.js`, `models/materialChunkModel.js`

- [x] **4.1 One retrieval module** used by search, the tutor and the evaluation scripts, so the paper evaluates the code that users run.
- [x] **4.2 Selectable strategies:** BM25, dense, dense with lexical gate (current behaviour), and rank fusion. Choose the default from Phase 6 results.
- [x] **4.3 Filter before loading.** Find permitted materials first, then load only their chunks. Add an index on `materialId`.
- [x] **4.4 Chunk metadata.** Store the embedding model, dimension, position and page or slide number when available. Provide a re-embedding script. Refuse to compare vectors from different models.
- [x] **4.5 Vector backend interface** with the in-process search as default, so a vector database can be added later.
- [x] **4.6 Conversation memory.** Use recent messages to rewrite a follow-up into a standalone question before retrieval. Keep the context-only rule for the answer.
- [x] **4.7 Citations** that identify the material and location.
- [x] **4.8 Prompt injection.** Treat uploaded text as data, and add tests with hostile documents.
- [x] **4.9 Central configuration.** Keep thresholds, prompts and models in one versioned file. Save the settings used with each answer.
- [x] **4.10 Self-evaluation.** Retries never happen by default, because `RAG_MAX_RETRIES` is 1. Fix the default, and decide from Phase 6 results whether to enable it.
- [x] **4.11 Accuracy of messages:** the timeout text says 2 minutes but the limit is 3.

**Acceptance**

- A follow-up question such as "give an example of it" retrieves the right topic in a test.
- Phase 1 access tests still pass.
- Each strategy can be selected by configuration, and search and the tutor give the same ranking for the same settings.
- Query time is measured at 1,000, 10,000 and 50,000 chunks, before and after.

---

## Phase 5: Learning analytics and data generator

**Owner:** Jony. **Branch:** `phase-5-analytics`
**Main files:** `utils/ktMasteryEngine.js`, `services/ktModelService.js`, `services/recommendationService.js`, `services/topicTaggingService.js`, `controllers/syntheticDataController.js`, `controllers/knowledgeTracingController.js`

- [x] **5.1 New mastery score.** Use a recency-weighted average of quiz and assignment results with a neutral prior, so few attempts stay near 0.5 and many attempts approach real performance. Document the formula and its parameters. Remove the double smoothing.
- [x] **5.2 Use assignment grades as fractions** rather than reducing them to pass or fail at 0.5.
- [x] **5.3 One recommendation formula** for all endpoints, with a tag-level explanation that shows the numbers actually used.
- [x] **5.4 Tagging.** Auto-tag on upload, with teacher review. Quiz questions inherit tags from their source material, and nothing is saved as `unknown_topic` (flag it for the teacher instead). Repair existing questions with a script. Add embedding similarity as an option, and keep it only if a labelled sample shows that it helps.
- [x] **5.5 Move the generator into a module** used by the admin page, a command-line script and the evaluation.
- [x] **5.6 Seeded and realistic learners.** Give each student a general ability plus separate topic strengths, with learning over time, difficulty, guessing and slips. Store the true topic strengths as ground truth. The same seed must give identical data.
- [x] **5.7 Usable synthetic materials.** Create topic-specific text and chunks, so search and the tutor work on them.
- [x] **5.8 Same code path.** Compute mastery with the production function, not a separate formula in the generator.
- [x] **5.9 Recalculation script** for existing mastery records.

**Acceptance**

- After 10 quizzes, all-correct and all-wrong students are clearly separated (target above 0.85 and below 0.15), and one attempt does not produce an extreme score.
- A student's weakest topic is recovered far above chance across independent samples, and recovery improves with more events.
- Two runs with the same seed produce the same checksum.
- In a test, a wrong answer on a generated quiz question leads to a recommendation of material on that topic.
- Labels say "synthetic" everywhere such data is shown or exported.

---

## Phase 6: Search, tutor and quiz evaluation

**Owner:** Niloy. **Branch:** `phase-6-evaluation`
**Main files:** new `evaluation/` folder

**Needs people:** two annotators. **Needs Ollama:** 6.4 and 6.5 only.

- [x] **6.1 Corpus** from 0.9, with sources, licences and checksums.
- [x] **6.2 Question set.** At least 60 answerable questions and at least 30 off-topic ones. Claude can draft questions, but **people must judge relevance**. Both annotators label independently. Report agreement (Cohen's kappa) and resolve differences by discussion.
- [x] **6.3 Search evaluation.** Compare all strategies from 4.2. Report Precision@5, Recall@10, nDCG@10 and MRR, with bootstrap confidence intervals and paired tests. Tune thresholds on a development split, and report only on the held-out test split.
- [x] **6.4 Tutor evaluation.** Two people rate groundedness, correctness and refusal of off-topic questions. Compare with the relevance gate off, self-evaluation on, and no retrieval. Report wrongly refused answerable questions as well.
- [x] **6.5 Quiz evaluation.** Two people rate a sample for a correct answer key, a single correct option, clarity and support in the source. Report the 20% overlap filter only as a filter, never as quality.
- [x] **6.6 Speed.** Record latency, hardware, model name, quantisation and software versions.
- [x] **6.7 One command** regenerates every table from stored labels and outputs, and writes CSV and LaTeX.
- [x] **6.8 Re-embedding check.** Repeat search evaluation with a second embedding model.

**Acceptance**

- A person who did not write the scripts reproduces the search tables from a fresh clone.
- Every number carries its sample size.
- Results are reported as they are, even when lower than the old report.

---

## Phase 7: Recommendation evaluation

**Owner:** Jony. **Branch:** `phase-7-recsys-eval`
**Main files:** `evaluation/recommendation/`

- [x] **7.1 Ground truth** is the generator's true topic strengths, which the recommender never sees.
- [x] **7.2 Baselines:** random, most recent, most popular, tag-only, raw accuracy without recency, and our method.
- [x] **7.3 Metrics:** MRR, Precision@3, nDCG@5 and weakest-topic recovery, over at least 20 seeds with confidence intervals.
- [x] **7.4 Sensitivity** to number of events, missing or wrong tags, number of topics, and recency setting.
- [x] **7.5 Cold start:** behaviour with 0 to 5 events.
- [x] **7.6 State the limit plainly.** Simulated learners show that the method recovers known weaknesses. They do not show that real students learn more.

**Acceptance**

- One command reproduces all tables and figures from fixed seeds.
- Conditions where our method does not win are reported.

---

## Phase 8: Knowledge-tracing research pipeline

**Owner:** Jony (was Niloy). **Branch:** `phase-8-kt`
**Main files:** `backend/ml/`, `backend/scripts/`

**Default position:** the Python models are an offline research example. The application uses the Phase 5 mastery score. Do not say that LSTM or Transformer models run in the application unless a service is built and tested.

- [x] **8.1 Pinned `requirements.txt`**, with PyTorch in a separate optional file.
- [x] **8.2 Fix compatibility.** Text columns are detected with `dtype == "object"`, which fails on pandas 3. `CalibratedClassifierCV(cv="prefit")` no longer exists in current scikit-learn.
- [x] **8.3 Fix validity.** `studentId` is currently used as a model feature. Remove it, and also test on students not seen in training. Confirm that no feature uses future information.
- [x] **8.4 Dataset.** Replace the undocumented CSV files with data from the seeded generator, or document their origin. Do not commit large generated files if a script can recreate them.
- [x] **8.5 Baselines** including majority class, topic average and the Phase 5 score.
- [ ] **8.6 Public dataset (optional, not done).** Run on an open benchmark such as ASSISTments, after checking its terms. This would strengthen the research claim.
- [x] **8.7 Anonymised export** of learning events, with a documented schema and no names, emails or ID numbers.
- [x] **8.8 Smoke test in CI** for the non-PyTorch part.

**Acceptance**

- A clean environment installs and trains the baselines with documented commands.
- Export, training and evaluation run in sequence on generated data.

---

## Phase 9: Documentation

**Owner:** Jony. **Branch:** `phase-9-docs`
**Main files:** `README.md`, `docs/`

- [x] **9.1 README:** purpose, screenshot, quick start, features, evaluation commands, licence, citation. Remove "To Be Confirmed" entries and planning content. Move long sections into `docs/`.
- [x] **9.2 Installation guide** with and without Docker, plus troubleshooting.
- [x] **9.3 User manual** for each role, with current screenshots.
- [x] **9.4 API reference** as OpenAPI, checked in CI against the real routes.
- [x] **9.5 Developer guide:** architecture diagram, data model, and how to add a retrieval strategy, embedding provider or recommender.
- [x] **9.6 Research guide:** generate data, run evaluations, export events, run a study.
- [x] **9.7 `CITATION.cff`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`**, and a code of conduct.
- [x] **9.8 Privacy note:** what is stored, what is sent to outside services (Hugging Face, OpenAI, Cloudinary), and how to delete it.
- [x] **9.9 Resolve every row of section 5**, and update or archive `PROJECT_SUMMARY.md`. Keep the submitted course report as a historical document, clearly marked.
- [ ] **9.10 Short demo video** (recorded by a person). Moved to 11.9.

**Acceptance**

- Someone outside the team installs the system using only the documentation. Record where they got stuck, and fix it.
- No documented command fails, and no link is broken.

---

## Phase 10: Classroom pilot (recommended)

**Owner:** Both. **Not confirmed as mandatory.** Bio-Eng-LLM was published while its classroom evaluation was still pending. A pilot is still the strongest available evidence of impact.

- [ ] **10.1 Approval** from the supervisor, the course teacher and whichever body KUET requires, **before** collecting data.
- [ ] **10.2 Consent form and information sheet** (Claude can draft). Participation must be voluntary and must not affect grades.
- [ ] **10.3 One course, two to four weeks**, ideally 20 or more students.
- [ ] **10.4 Measures:** System Usability Scale, usage counts, rated tutor answers and recommendation usefulness. Do not claim learning gains without a suitable study design.
- [ ] **10.5 Anonymise** data before analysis. Publish only what the consent allows.

**If skipped:** state it as a limitation, and rely on Phases 6 to 8. **Skipped by Niloy on 2026-12-29.**

---

## Phase 11: Release v1.0.0

**Owner:** Niloy. **Branch:** `phase-11-release`

**Work from top to bottom.** The paper's results must come from exactly the tagged version, so everything that can change code, labels or results comes before the tag. Steps A to C can overlap. Step D starts only when A to C are done.

**A. Decide and correct first** (Niloy and Jony together)

- [ ] **11.1 Correct labels:** look again at search passages that both graded 0 or 1 but that answer the question, for example `q01|ch01-012`. Keep these joint corrections apart from the two people's own labels, and say in `evaluation/README.md` how they were made. Then run `npm --prefix evaluation run report`. **The labelling page has a mode for this now** ("both, looking again at equal labels"), and the report uses `search-corrected.csv`. The looking itself is for Niloy and Jony. **Niloy chose another way on 2026-12-28:** the grades of the two people stay as they are, and an AI model's doubts are reported next to them (`evaluation/README.md`, "Check of the search grades by an AI model"). **Skipped by Niloy on 2026-12-28:** nothing more is done here.
- [ ] **11.2 Choose the defaults** from the results of 11.1: the search strategy, its thresholds (4.2), and whether to use self-evaluation (4.10). Keeping `gated` is fine, because no strategy was clearly better. Record the reasons in the decision log. **Suggestion from the present results:** keep `gated` and `dense`, and leave self-evaluation off. It refused 8% of the answerable questions and did not refuse more off-topic ones (83% with and without it). The AI check of 11.1 does not change this: `gated`, `dense` and `fusion` do not differ clearly there either. **Skipped by Niloy on 2026-12-28:** the defaults in the code stay as they are.
- [x] **11.3 Decide on the classroom pilot** (Phase 10). **Skipped by Niloy on 2026-12-29.** The paper says that no real class has used it in a study. The release does not wait for it. If the pilot changes the code, release `v1.0.1`, and use that version in the paper.

**B. Check with Ollama running** (Niloy)

- [x] **11.4 Topic tags:** run `npm run topic-tags:evaluate` in `backend/` with `EMBEDDING_PROVIDER=ollama`. If meaning adds clearly more right than wrong topics, make it the default and put the numbers in `docs/ANALYTICS.md`. Otherwise remove the option.
- [x] **11.5 Tutor and quiz generator by hand:** ask as a student, a teacher and an admin; sources must come only from courses that account can open. Generate a quiz for a whole course and one from a single material. Stop Ollama and repeat; both should say that the model is offline.
- [x] **11.6 Tutor screenshot:** replace `docs/images/student-tutor.png` with a picture that shows a real answer and its sources.
- [x] **11.7 Docker with Ollama:** run `docker compose --profile ollama up -d --build` once, with 8 GB of memory for Docker and 15 GB of free disk space. The Ollama container has never been tested. Niloy's PC has 8 GB in total, so this runs on GitHub instead: `.github/workflows/docker-ollama.yml`.

**C. Prepare the repository** (Niloy, unless a name is given)

- [ ] **11.8 Clean install test:** someone outside the team installs SyncAcademy with `docs/INSTALL.md` only, on a computer that has never run it, and makes the search tables again. Record where they get stuck, and fix it. **Skipped by Niloy on 2026-12-29.** No outsider has installed it, and the paper must not claim that. On the same day Claude followed the guide in a fresh clone on Niloy's PC, without Docker: see the decision log.
- [ ] **11.9 Demo video** (9.10): record a short one, and link it in the README.
- [x] **11.10 `CITATION.cff`:** check both names, and add both ORCID iDs. **Jony** gives Niloy theirs. Both are added, and the names were checked on orcid.org.
- [x] **11.11 Secret scan** of the full git history. A quick pattern search on 2026-12-25 found nothing, but use a dedicated tool. **Scanned** with gitleaks 8.30.1. The files of all branches on GitHub are clean. Niloy has dealt with the points reported to them (2026-12-29).
- [x] **11.12 Tidy the repository:** remove the report template PDF in `docs/course-report/` and other unrelated files, and stale branches after both owners confirm. Check that all links use the name `SyncAcademy`. The template PDF is removed, and all links use `SyncAcademy`. All branches except `main` were deleted on 2026-12-29. Four of them held work that `main` lacks: `login-ui-modification`, `optimization` (Redis, load tests, Kubernetes), `ui-improvement` (animations) and `temp`. Niloy has them in a backup file, `SyncAcademy-old-branches-2026-12-29.bundle`.
- [x] **11.13 GitHub settings** (needs the repository admin): enable "Private vulnerability reporting", which `SECURITY.md` depends on, and require the CI checks before merging into `main`. Niloy set both on 2026-12-29. The Security page shows "Report a vulnerability". Changes may now need a pull request.

**D. Release** (Niloy). From here on, no other changes until the tag exists.

- [x] **11.14 Make all evaluation tables again** and commit them. CI must be green on `main`. On 2026-12-28 they came out the same as the stored ones. 11.1 was skipped, so the labels are the same. **Done on 2026-12-29:** all came out the same again. Repeat it only if code in `backend/` or `evaluation/` changes before the tag.
- [x] **11.15 Connect Zenodo to the repository before the release.** It archives only releases made after that. Niloy switched it on. `CITATION.cff` is valid, and Zenodo reads it.
- [ ] **11.16 Tag `v1.0.0`:** put the date in `CHANGELOG.md` and `CITATION.cff`, then tag and publish a GitHub release with notes.
- [ ] **11.17 DOI:** add the one from Zenodo to `CITATION.cff` and the README on `main`. The tag itself stays as it is.
- [ ] **11.18 Check the tag:** in a fresh clone of `v1.0.0`, install it and make the tables again. They must not change.

**E. After the release** (Niloy)

- [ ] **11.19 Live site:** it still runs an old version. Back up the database and deploy `v1.0.0`. Then follow "After updating an older installation" in `CHANGELOG.md` and the open deployment items in the follow-ups of Phases 1, 2, 4 and 5. Link the site in the README when it works.

**Acceptance:** the tag installs from scratch, CI is green, and the paper's results come from exactly this version.

---

## Phase 12: Paper

**Owner:** Jony, who took over Niloy's part on 2026-12-30. Everyone checks the text. **Location:** [`paper/`](../paper/README.md). Red "TO DO" marks in the PDF are for the authors.

| Section | Lead | Content |
|---|---|---|
| Title, abstract (about 100 words), up to 6 keywords | Both | Include the software name and its research purpose |
| Metadata table | Niloy | Version, repository link, licence, versioning, languages, requirements, documentation, support email |
| Motivation and significance | Jony | Research problem, who needs this, comparison with related software |
| Software description | Niloy | Architecture figure, main functions, extension points |
| Illustrative examples | Jony | One researcher workflow and one classroom workflow |
| Evaluation | Niloy: 6. Jony: 7, 8, 10 | Tables generated by scripts, with sample sizes |
| Impact | Jony | New questions it enables, reuse, honest evidence of use |
| Limitations and conclusions | Both | Simulated learners, small corpus, model size, single institution |

- [x] **12.1 Confirm section names and limits** against the template before writing. Version 6 of March 2026: 4,000 words, 6 pages of text, 6 figures, 6 keywords, about 100 words in the abstract, and five required sections. "Evaluation" is an extra section, as in a SoftwareX article accepted in December 2026.
- [x] **12.2 Claims table.** Link every factual claim to a file, script or citation. Remove any claim without one. See `paper/CLAIMS.md`.
- [ ] **12.3 References.** Open and check every reference. Never accept one from an AI tool unchecked. Claude took the details from Crossref and arXiv. **Open:** an author opens each one, and reads EduPath-MS in full.
- [x] **12.4 Feature comparison** using each product's official documentation, with the access date.
- [ ] **12.5 Declarations:** AI use, competing interests, funding, author contributions, data availability, ethics if Phase 10 ran. Drafted. **Open:** all three authors confirm them.
- [x] **12.6 Internal review.** Fill in the official review form as a strict reviewer, then fix every weak answer. See `paper/REVIEW.md`; what remains needs people or new data.
- [ ] **12.7 Supervisor review**, a language check and a similarity check.
- [ ] **12.8 After the release:** the DOI and the number of tests, then run `python paper/build.py` and build the PDF again.
- [ ] **12.9 Small trial with classmates (optional).** Jony asks the supervisor whether it is possible and whether KUET must approve it. If it takes place, its results go into the paper, and the statements on use, limitations and ethics change with them. It can show whether the system is easy to use, not whether students learn more.

**Do not:** reuse numbers from the course report, copy its text unedited, claim "first" or "novel" without evidence, or say "hallucination-free".

---

## Phase 13: Submission and revision

**Owner:** Both. A person must submit.

- [ ] **13.1 Final check:** repository public, `Licence.txt` visible on GitHub, README complete, metadata complete, links working, tag matching the paper.
- [ ] **13.2 Cover letter** explaining the fit with SoftwareX (Claude can draft).
- [ ] **13.3 Submit** through Editorial Manager. Keep the demo running and `main` stable during review.
- [ ] **13.4 Revision.** Answer every comment, point to the exact change, and stay polite when disagreeing. Release `v1.0.1` for code changes.
- [ ] **13.5 If rejected,** use the reviews to improve, then consider Software Impacts or the Journal of Open Source Software. Check their current scope and rules first. Submit to one journal at a time.

---

## 7. If time is short

| Priority | Phases |
|---|---|
| Must do | 0, 1, 2, 3, 5, 6, 7, 9, 11, 12, 13 |
| Must do, can be reduced | 4 (at least 4.1 to 4.4 and 4.6), 8 (at least 8.1 to 8.4, or remove the ML folder and its claims) |
| Strongly recommended | 10 |
| Optional | 4.5, 6.8, 8.6 |

## 8. Main risks

| Risk | Response |
|---|---|
| Reviewer cannot install it | Phase 2, the Docker job on GitHub, and a fresh clone (11.8). Not tested by an outsider |
| "Just another LMS" | Section 6 positioning, backed by Phases 5 to 8 |
| Weak evaluation | Held-out test set, two annotators, confidence intervals, strong baselines |
| New results are lower than the old report | Report them honestly; reproducible results matter more |
| Copyrighted slides in the repository | Openly licensed corpus only |
| Impact is unproven | Pilot, open data tools, clear reuse guide |
| Parallel work conflicts | Phase file ownership and small pull requests |

## 9. Decision log

| Date | Decision | By |
|---|---|---|
| 2026-12-25 | Plan created from an audit of `07b06d7` | Claude |
| 2026-12-25 | All work needing a running Ollama model goes to Niloy | Jony |
| 2026-12-25 | Phase 1 done. 38 new API tests in `backend/tests/api` run against a throwaway MongoDB with email, embeddings, Ollama and Cloudinary faked | Claude |
| 2026-12-25 | Joining a course needs its secret code. The course number also worked before, but every student can see it, so any student could reach any course's materials | Claude |
| 2026-12-25 | A teacher can add materials only to an existing course they teach. Co-teachers can read all of that course's materials, but edit only their own | Claude |
| 2026-12-25 | Assignment grades reach mastery and recommendations only while the result is published. Unpublishing removes them again | Claude |
| 2026-12-25 | Quiz submissions with repeated questions or an invalid order are refused, because they could inflate a score. The quiz page no longer sends its own copy of each result, which counted every answer twice | Claude |
| 2026-12-25 | `helmet` stays on version 8, because version 9 needs Node 22 | Claude |
| 2026-12-25 | 0.2: the licence is MIT. Niloy confirmed that Jony agrees. Keep that agreement in writing, and check the university's rules on student work | Niloy |
| 2026-12-25 | Supported Node versions are 20.19+, 22.13+ and 24, the range that Mongoose 9 and pdfjs 5 both accept. `.nvmrc` and Docker use 24 | Claude |
| 2026-12-25 | Embeddings default to Hugging Face when `EMBEDDING_PROVIDER` is empty, so existing servers don't change. `.env.example` and Docker choose Ollama | Claude |
| 2026-12-25 | Local files are stored under random names. The API replaces the stored address with a signed link, valid for about an hour, only in records the user may read | Claude |
| 2026-12-25 | The demo uses short notes written for this project (`backend/demo/corpus`), because 0.9 is still open. They are too small for the Phase 6 evaluation. Demo learning events carry `metadata.demo` so they can be left out of research exports | Claude |
| 2026-12-25 | Uploading a material still needs embeddings. Without them it is refused with a clear message, so a material can't be saved that search never finds | Claude |
| 2026-12-25 | The marks sheet of an assignment is no longer sent to students. It lists every student's marks | Claude |
| 2026-12-26 | Phase 3 done. The tests found and now guard fixes for: private feedback that any teacher could open by answering it; a student dashboard that counted grades before they were published; a refused late submission that deleted the earlier file; submissions to unpublished assignments; event marks that were empty or for unregistered students; search history that was never saved when a filter was used; a synthetic data generator that could run only once per name; and invalid form input reported as a server error | Claude |
| 2026-12-26 | Fixed on the pages: a quiz that runs out of time now sends the latest answers, once; "Clear All" on course management clears the filters; typing `(` in the course or student filter no longer breaks the page | Claude |
| 2026-12-26 | 3.5: the end-to-end path runs through the API, not a browser. The frontend tests use a fake API. This keeps CI fast and needs no browser download | Claude |
| 2026-12-26 | Coverage counts application code (`app.js`, `config`, `controllers`, `demo`, `middleware`, `models`, `routes`, `services`, `utils`). `scripts/`, `ml/` and `server.js` are not counted; the ML code belongs to Phase 8. CI fails below 70% of lines | Claude |
| 2026-12-26 | 3.8: submissions, quiz attempts and learning events have their own controllers. Three copies of the mastery update now use `utils/ktSignalSync.js`, so Phase 5 changes the formula's use in one place | Claude |
| 2026-12-26 | Prettier formats the backend except the search and tutor files that Phase 4 rewrites (listed in `backend/.prettierignore`), to avoid merge conflicts. The frontend is linted but not reformatted | Claude |
| 2026-12-26 | The repository is now called `SyncAcademy` on GitHub. The old address still redirects | Claude |
| 2026-12-26 | Phase 4 done. Search and the tutor use one function, `retrieve()`. `docs/RETRIEVAL.md` describes the strategies, settings and speed | Claude |
| 2026-12-26 | 4.2: the defaults keep the earlier behaviour: `gated` for search and `dense` for the tutor. Phase 6 decides whether to change them | Claude |
| 2026-12-26 | 4.2: search now embeds a question the way the tutor already did, with the instruction that the bge model expects. Similarity scores shift slightly | Claude |
| 2026-12-26 | 4.4: chunks saved before Phase 4 have no recorded model. They are used while their vector length fits, so the live site keeps working. `npm run chunks:reembed` labels them. Page numbers exist only for files uploaded from now on | Claude |
| 2026-12-26 | 4.4: the Ollama and Hugging Face copies of `bge-small-en-v1.5` count as the same model, because they are the same published weights. This was not measured. Phase 6 should use only one of them | Claude |
| 2026-12-26 | 4.6: follow-ups were already rewritten by the tutor rewrite that Niloy merged on 2026-12-26. That rewrite also lets the tutor use general knowledge and the web, labelled as such, so the context-only rule no longer holds by default. `RAG_ANSWER_SCOPE=materials` restores it. Phase 6.4 needs it to measure refusals, and the paper must describe the mode that was evaluated | Claude |
| 2026-12-26 | 4.9: quiz generation keeps its prompt and settings in `quizGeneratorService.js`, because Phase 6 evaluates it separately | Claude |
| 2026-12-26 | 4.10: retries no longer exist since the tutor rewrite, so there is no `RAG_MAX_RETRIES` to fix. Self-evaluation is off by default and only records scores. Phase 6 decides whether to use it | Claude |
| 2026-12-26 | 4.11: the message with the wrong time was already gone. The tutor now says that the model took too long, without a number | Claude |
| 2026-12-26 | PowerPoint files are read slide by slide with JSZip and xmldom, which `mammoth` already used. `officeparser` could not report slides, and removing it also removes its open security finding | Claude |
| 2026-12-26 | Phase 5 done. `docs/ANALYTICS.md` has the formulas, parameters and generator | Claude |
| 2026-12-26 | 5.1: the starting score 0.5 counts as 2 answers, a result halves in weight after 10 newer quizzes, and one quiz counts as at most 3 answers. These values were chosen to meet the acceptance targets, not fitted to real students. 10 right answers give 0.89, 10 wrong 0.11, one right 0.67 | Claude |
| 2026-12-26 | 5.1: answer time and hints no longer change the score. They had no measured effect behind them | Claude |
| 2026-12-26 | 5.3: a topic is weak below 0.5 after at least one result, and only tagged materials are recommended. A material used to get points without matching anything. The "SHAP-style" and "attention-like" explanations are gone, because their numbers were not the ones used | Claude |
| 2026-12-26 | 5.4: embedding similarity is built but **off and not measured**. The Hugging Face account has no credit left, and Ollama work is Niloy's. Phase 7 and the paper must not claim it before it is measured | Claude |
| 2026-12-26 | 5.6: the weakest of six topics is found for 34%, 43% and 62% of students after 12, 35 and 150 results (chance is 17%). The student model was not adjusted to raise these numbers | Claude |
| 2026-12-26 | 5.7: synthetic results are learning events without quiz attempts, so synthetic students can still take the quizzes | Claude |
| 2026-12-26 | 5.9: an answer reported by the old quiz page is removed only if the server recorded the same answer | Claude |
| 2026-12-26 | The committed `ml/data` files are not labelled, because their origin is still unknown (G18, Phase 8). New exports have a `synthetic` column | Claude |
| 2026-12-26 | 0.9, 6.1: the corpus is *Open Data Structures* (Java edition) by Pat Morin, CC BY 2.5 Canada, 14 chapters. Source and checksum are in `evaluation/corpus/corpus.json` | Niloy |
| 2026-12-26 | 6.2: Niloy and Jony label independently. Phase 6 is merged before the labels exist and stays in progress. No scores are written until the labels are complete | Niloy |
| 2026-12-26 | 6.2: Claude drafted 60 answerable and 30 off-topic questions: 30 for tuning, 60 for testing. Check them **before** labelling; changing one later means labelling again | Claude |
| 2026-12-26 | 6.3: 1,387 passages must be judged. They are the first ten of every strategy, embedding model and setting that can be reported, so no reported passage is without a label | Claude |
| 2026-12-26 | 6.4: self-evaluation has no retries or blocking in the application, so its row counts the answers it rejects as refusals. It is not a separate run. The tutor's default mode, materials and general knowledge, is compared as well. Web search is off, because its results change | Claude |
| 2026-12-26 | 6.4: the application got one setting for the evaluation, `relevanceGate`. It can't be changed from outside and is always on in normal use | Claude |
| 2026-12-26 | 6.5: the quiz questions were generated twice, both times all 40. The first run did not record why a passage gave no question, and one request timed out. It gave 30 usable questions, 26 kept by the filter; the stored second run gave 32 and 28. The other 8 replies had no usable question; the ones inspected had more or fewer than four options | Claude |
| 2026-12-26 | 6.6: speed was measured on Niloy's 8 GB PC with little free memory. The tutor and quiz times come from 12 requests each | Claude |
| 2026-12-26 | 6.8: the second embedding model is `all-MiniLM-L6-v2`. The search thresholds were chosen for `bge-small-en-v1.5`, so each model is also reported with thresholds tuned on the development questions | Claude |
| 2026-12-26 | Phase 7 done. `npm --prefix evaluation run recommendation` makes every table and figure in about a minute, and CI checks that they match. `evaluation/recommendation/README.md` explains the set-up and results | Claude |
| 2026-12-26 | 7.2: the generator has no openings of materials, so those behind "most popular" are made up, in a way that favours it. "Tags only" uses the topics with the most results, without the scores | Claude |
| 2026-12-26 | 7.3: SyncAcademy is clearly better than random, recent, popular and tags only, but **about as good as the plain average of results**. The paper must not claim that the mastery formula makes recommendations better than an average | Claude |
| 2026-12-26 | 7.3: the limit of 0.5 for weak topics makes the ranking worse (nDCG@5 0.502 with it, 0.560 without). The application was not changed: that is a choice for the owners (see the follow-up) | Claude |
| 2026-12-26 | 7.4: the generator got `topicsPerCourse` for this evaluation. Existing seeds still give the same data. Recency is also tested on students whose strengths are drawn again halfway, because otherwise it could not help | Claude |
| 2026-12-26 | Phase 6 labelling page, first tried in a browser during Phase 7. Fixed: number keys did nothing until the page was clicked; every part was saved as `a.csv`; a second download was refused; a half-finished file or one of another part looked like "no differences". Files are now called `search-a.csv` and go into `evaluation/labels/`. The report was tried with made-up labels in a separate copy: every table is written | Claude |
| 2026-12-26 | 6.2: Claude compared the 90 questions with the book. All 60 answerable ones are covered, and none of the 30 off-topic ones is answered. This does not replace the check by Niloy and Jony | Claude |
| 2026-12-26 | 7.3: the rule was changed after all. From 4 results in a course, a student's other topics follow the weak ones, lowest first. On new seeds nDCG@5 rises from 0.485 to 0.547. The seeds were replaced, because the rule was chosen with others, so earlier numbers in this log differ. It is still not better than the plain average | Jony |
| 2026-12-26 | Jony takes over Phase 8 from Niloy, because it needs neither the labels nor Ollama | Jony |
| 2026-12-26 | 8.3: besides `studentId` as an input, three more errors were found and fixed. Features mixed the results of all students, answers of the same quiz saw each other, and both sequence models read empty steps as the end of short histories. Results of the old pipeline must not be used | Claude |
| 2026-12-26 | 8.4: the committed CSV files are removed. Nothing showed where they came from. `npm run kt:dataset:export -- --seed 42` makes data without a database | Claude |
| 2026-12-26 | 8.5: gradient boosting is scikit-learn's own, so XGBoost is no longer needed. The separate ablation script became part of the training script | Claude |
| 2026-12-26 | 8.6 (optional) is not done. It needs a decision on a dataset and its terms, and a download | Claude |
| 2026-12-26 | 8.8: the sequence models are trained in a CI job of their own. PyTorch was not installed on Jony's PC, so they are tested only there | Claude |
| 2026-12-27 | 6.2: labelled in two rounds, because the rules were unclear in the first. Search kappa rose from 0.25 to 0.74. The paper must report both rounds, as in `evaluation/README.md` | Claude |
| 2026-12-27 | 6.3: no significant difference between the four search strategies, with either model. The paper must not say that ours is best. Tuned settings answer fewer off-topic questions (15% instead of 95% with `gated` and bge-small) | Claude |
| 2026-12-27 | 6.4: the relevance gate refuses most off-topic questions (83%, and 0% without retrieval). Answers are not shown to be more correct with materials. There are 24 answerable questions per set-up, so the intervals are wide | Claude |
| 2026-12-27 | 6.5: 28% of 32 quiz questions meet all four conditions, and 44% have a correct key. Describe generated questions as drafts that a teacher must check | Claude |
| 2026-12-28 | Phase 9 written. The README is short, and long parts moved to `docs/`. The report, its template and pictures, and `PROJECT_SUMMARY.md` moved to `docs/course-report/`, with a list of where they differ from the software | Claude |
| 2026-12-28 | 9.4: `docs/openapi.json` is checked against the real routes: every address, whether it needs a sign-in, and which roles may use it. The fields of requests and answers are not checked | Claude |
| 2026-12-28 | 9.3: the screenshots show the demo course. Search used `bm25`, because no embedding model was running. The tutor is shown without an answer, not with an invented one | Claude |
| 2026-12-28 | Links, headings, `npm` commands and settings named in the documentation are checked by `backend/tests/docs.test.js` | Claude |
| 2026-12-28 | Deleting an account now deletes everything about the person, instead of offering it as a choice: pages for events and student lists expect that every student in them exists. Courses and their content go to a co-teacher, or else to the administrator. `npm run users:erase-deleted` cleans up after older deletions | Claude |
| 2026-12-28 | Files of deleted notices, discussions, replies, marked submissions and replaced pictures are now deleted too. The font Inter is part of the website and no longer loaded from Google | Claude |
| 2026-12-28 | The open items from Phase 9 move to Phase 11, for Niloy | Jony |
| 2026-12-28 | Phase 11 is sorted: what can change code, labels or results comes before the tag. Its tasks have new numbers | Jony |
| 2026-12-28 | 11.4: topics are also suggested by meaning when none is named. On 106 texts this adds 17 right and 1 wrong topic. The margin was raised from 0.02 to 0.05 after seeing the results, on the same texts, so the paper must not present this as a held-out result | Claude |
| 2026-12-28 | 11.4: meaning is used only where a teacher can check the topic. Students' answers, assignment grades and the repair of old questions use names only. A guess there would change mastery unseen, and an assignment's text would go to the embedding service | Claude |
| 2026-12-28 | 11.5: checked with `llama3.2:3b`. A material of another course was a source for the admin only, not for the demo student and teacher. Quizzes for a course and for one material used the right materials. Without Ollama, the tutor, the quiz generator and search say so. For this, a second server looked for Ollama at an address where nothing runs | Claude |
| 2026-12-28 | 11.1: joint corrections of equal labels are kept in a file of their own, `search-corrected.csv`. They don't change the agreement. The paper must say how many there are | Claude |
| 2026-12-28 | 11.1: the equal labels are not corrected by hand. Claude doubted 770 of 1,231, most of them "Helps" that should be "No help". With its 650 sure changes P@5 of `gated` falls from 0.865 to 0.695. This is a table of its own, `search-ai-check`, and never a label. The paper must give both numbers and say that the check is not independent | Niloy |
| 2026-12-28 | 11.1: 6.3 said that no search strategies differ clearly. With the AI's changes `bm25` is worse than `gated` in nDCG@10 with bge-small, but not with MiniLM. The paper may mention this only as a result of the check | Claude |
| 2026-12-28 | 0.2: the third contributor in the git history, `CodingABoveHEAd`, uses the same email address as Niloy. Niloy should confirm that it is an older name of theirs | Claude |
| 2026-12-28 | 11.7: the Ollama container works. [Run on GitHub](https://github.com/System-Project-3-2/SyncAcademy/actions/runs/52226679116): the models were downloaded, and search, the tutor and the quiz generator each answered once. Not tried on a computer with 8 GB | Claude |
| 2026-12-28 | Recommendations: a dismissed material stays away until the student brings it back. The server reads this from the learning events, so no new data is stored. The ranking formula and its evaluation are the same. Teachers and admins no longer have the page, because they have no results of their own | Claude |
| 2026-12-28 | 11.1 and 11.2 are skipped. The two people's labels, the AI check next to them and the present defaults (`gated`, `dense`, no self-evaluation) stay. The release doesn't wait for them. The paper still gives both P@5 values, 0.865 and 0.695 | Niloy |
| 2026-12-29 | 11.8: a fresh clone of `a49b0d5` was installed on Niloy's PC by the guide, without Docker, with an empty database on another port and `llama3.2:3b` named. Each demo account could sign in, and search and recommendations worked. The tutor was not tried. All evaluation tables came out the same, but Git on Windows listed them as changed because of line endings. `.gitattributes` fixes that. This is not the test by an outsider, and the paper must not call it that | Claude |
| 2026-12-29 | 11.3: no classroom pilot. The paper states this as a limitation, makes no claim about learning gains or use in a class, and relies on Phases 6 to 8 | Niloy |
| 2026-12-29 | 11.8: no install test by an outsider. The installation is checked by the Docker job on GitHub and by Claude's fresh clone only | Niloy |
| 2026-12-29 | 0.2: the GitHub account `CodingABoveHEAd` is Niloy's, so there are two contributors | Niloy |
| 2026-12-30 | 0.3: the authors are Jony, Niloy and Nabil Faiyaz Sadi, in this order. Jony and Niloy contributed equally. Niloy and the supervisor must still agree | Jony |
| 2026-12-30 | Jony is the corresponding author. The paper presents the combination of course work, AI functions and test data as the contribution, not single course functions, because Moodle has those too | Jony, Claude |
| 2026-12-30 | Paper: weak results are reported as they are. The paper presents a platform for measuring AI support, not a good tutor or a better mastery score | Claude |

### Follow-up from Phase 9

Moved to Phase 11, which Niloy does. The two code tasks are done (see the decision log).

### Follow-up from Phase 7

- [x] Recommend materials on the lowest topics even when they are above 0.5. Decided by Jony (see the decision log).
- [x] Phase 12: convert the SVG figures to PDF for the paper. `paper/build.py` draws them again from the same tables.

### Follow-up from Phase 6

- [ ] **Niloy, optional:** improve the quiz generator. It was labelled as it is. 8 of 40 passages gave no usable question, and the replies inspected had more or fewer than four options. Ollama can be told to return exactly four (a JSON schema as `format`). This needs the model, and new outputs need new labels.
- [ ] **Niloy and Jony:** get the latest `main` (the labelling page was fixed), then read `evaluation/questions.json` and agree on it before labelling.
- [x] **Niloy and Jony, each alone:** label search, tutor and quiz with `evaluation/labelling/index.html`, then resolve the differences together. Steps are in `evaluation/README.md`.
- [x] Run `npm --prefix evaluation run report`, commit the labels and `results/`, and tick 6.2 to 6.5 and 6.8.
- [ ] **Niloy and Jony:** look again at passages that both graded 0 or 1 but that answer the question, for example `q01|ch01-012`. Keep such joint corrections apart from the two people's own labels. **Now 11.1, skipped.**
- [ ] From the results, decide the default search strategy (4.2) and whether to use self-evaluation (4.10). **Now 11.2, skipped.**
- [ ] Someone who did not write the scripts reproduces the search tables from a fresh clone. **Now 11.8, skipped.**

### Follow-up from Phase 5

- [x] **Niloy, with Ollama running:** run `npm run topic-tags:evaluate` in `backend/` with `EMBEDDING_PROVIDER=ollama`. If meaning adds clearly more right than wrong topics, set `TOPIC_TAG_USE_EMBEDDINGS=true` as the default and put the numbers in `docs/ANALYTICS.md`. Otherwise remove the option. **Now 11.4.**
- [ ] **Before the live site can upload or search by meaning:** Hugging Face refused embeddings on 2026-12-26 because the account has no credit. Add credit, or use another `EMBEDDING_PROVIDER` and then run `npm run chunks:reembed`.
- [ ] After deploying: back up the database, then run `npm run topic-tags:repair` and `npm run kt:recalculate` once, each with `-- --dry-run` first. Teachers must tag the questions that the first one lists.
- [ ] Remove synthetic datasets made before this phase on the admin page, and make new ones. Their scores are not realistic.

### Follow-up from Phase 1

**Niloy, with Ollama running:** **Now 11.5.**

- [x] Ask the tutor questions as a student, a teacher and an admin. Sources must come only from courses that account can open.
- [x] Generate a quiz for a whole course, and one from a single chosen material.
- [x] Stop Ollama and repeat. Both should say that the AI model is offline.

**Before or right after the next deployment:**

- [ ] Set `NODE_ENV=production`, and make sure `FRONTEND_URL` or `CORS_ORIGINS` names the live site. Browsers on any other address are now blocked.
- [ ] Check that rate limits see visitors' real addresses. Set `TRUST_PROXY_HOPS` if the host uses more than one proxy.
- [ ] Back up the database, then run `npm run kt:remove-unpublished-grades` once. It removes the effect of grades recorded before results were published.
- [x] Mastery scores built from quizzes taken before this phase still count each answer twice. Decided in Phase 5: `npm run kt:recalculate` removes the second copies and rebuilds the scores (see its follow-up).

### Follow-up from Phase 3

- [x] **Niloy, when Phase 4 is merged:** remove the Phase 4 files from `backend/.prettierignore` and run `npm run format`.
- [x] **On GitHub (repository admin):** require the CI checks before merging into `main`. **Done in 11.13.**

### Follow-up from Phase 4

- [ ] After deploying: back up the database, then run `npm run chunks:reembed` once in `backend/`. It records the embedding model of older chunks. The site works without it.
- [x] Phase 5: create chunks for synthetic materials with `createChunks()` from `services/materialChunks.js`, so they carry the same details as uploads.

### Follow-up from Phase 2

- [x] Run `docker compose --profile ollama up -d --build` once on a computer with 8 GB of memory for Docker and 15 GB of free disk space. The Ollama container itself is untested: its 3.4 GB image could not be downloaded on Niloy's PC. The same backend container was tested with Ollama running outside Docker. **Now 11.7.**
- [ ] Before deploying the frontend, check that `REACT_APP_REMOTE_API_BASE_URL` is set in the hosting settings. The live address is no longer in the code.

**Dependency findings left open** (`npm audit --omit=dev`, 2026-12-25; no critical ones in the backend):

| Package | Severity | Why it stays for now |
|---|---|---|
| `nodemailer` 6 (backend) | High | Fixed only in version 11. Most findings need unusual addresses or options we don't use, and sign-up now accepts plain addresses only. Upgrade once sending real email can be tested |
| `pptxgenjs` → `image-size` (backend) | High | The offered fix is an older version. It affects parsing of image files, and we only create slides with it |
| `react-scripts` and its tools (frontend, 1 critical) | Critical | Used to build and to run the development server, not shipped to users. No fix without replacing Create React App |
| `react-router-dom` 6 (frontend) | Moderate | Fixed only in version 7, a breaking upgrade |
