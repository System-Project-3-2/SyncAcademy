# Where each claim in the paper comes from

Paths are from the main folder. Numbers marked **auto** are put into the paper by `paper/build.py`, so they follow the stored results.

| Claim | Source |
|---|---|
| 47 papers on RAG chatbots in education | Abstract of Swacha and Gracel (2025) |
| Moodle 5.2: summarises and explains, works with Ollama | Moodle developer page in the references; `public/ai/provider/ollama` and `public/ai/classes/aiactions` in Moodle's repository, branch `MOODLE_502_STABLE` |
| Moodle has forums, quizzes and PDF marking in the browser | `public/mod/forum`, `public/mod/quiz` and `public/mod/assign/feedback/editpdf` in Moodle's repository, branch `MOODLE_502_STABLE` |
| Google Classroom: help from class materials, quizzes | Google help page in the references |
| LAMB: assistants on own materials inside an LMS, Ollama, GPL | README of `Lamb-Project/lamb` |
| EduPath-MS: Moodle data, dropout prediction, content recommendations, MIT | README of `Khaoula2001/EduPath-MS`. **Only the README was read, not the article** |
| OATutor: Bayesian knowledge tracing, MIT | README of `CAHLR/OATutor` |
| RAGBOT CLI: runs and evaluates RAG chatbots | README of `rubenmartinez795/ragbot` |
| 158 API operations | `docs/openapi.json`, checked against the routes by `backend/tests/api/openapi.test.js` |
| Search, tutor and evaluation use `retrieve()` | `backend/services/retrieval/index.js`, `evaluation/commands/` |
| Recommendations share the ranking function | `evaluation/recommendation/methods.js` imports `rankMaterials()` |
| Only permitted materials are read | `docs/RETRIEVAL.md`, step 1, and the API tests |
| Strategies, thresholds, up to three passages | `backend/services/retrieval/strategies.js`, `backend/config/aiConfig.js` |
| Mastery formula and its values | `backend/utils/ktMasteryEngine.js`, `backend/config/masteryConfig.js` |
| Recommendation score | `backend/services/recommendationService.js` |
| Demo student: 0.20 on sorting, 0.40 on trees, score 0.80 | Calculated from `backend/demo/demoCourse.js` with `scoreTopic()`; same as the screenshot |
| 248, 34 and 31 tests | Test runs on 2026-12-29 at `a49b0d5`. **Count again at the tag** |
| Three Node.js versions, Docker installation, tables compared | `.github/workflows/ci.yml` |
| Passages, questions, scores, intervals, comparisons | `evaluation/results/` (**auto**) |
| Share of each grade, number of doubted grades | `evaluation/labels/` (**auto**) |
| Kappa in round 1: 0.25, 0.39, 0.00, 0.56 | `evaluation/README.md`. **The files of round 1 were not kept, so nobody can calculate these again** |
| How the tutor decides | `chooseRoute()` in `backend/services/answerRouter.js`, `answerQuestion()` in `ragService.js` |
| Figure 4d, and the marked copy reaching the student | `paper/figures/screen-marking.png`, taken on 2026-12-30 with the demo course. The sample answer was written for the picture. The saved copy was then opened as the student |
| Course functions, marking on the PDF | `docs/USER_GUIDE.md`; `PdfAnnotator.js` and `AssignmentDetail.js` in `frontend/src`; `submissionController.js`; `backend/tests/api/assignments.test.js` ("a marked script is shown only when the teacher allows it"), `events.test.js`, `discussion.test.js` |
| Study cycle, uses, quick check not counted | `docs/USER_GUIDE.md` |
| Practice tests, feedback, open learner models | Abstracts of Roediger and Karpicke (2006) and Hattie and Timperley (2007); title only of Bull and Kay (2016) |
| Better than popular materials from five results | `recommendation-results.csv` (**auto**): the intervals do not overlap. No significance test was made for five results |
| Speed and the laptop | `evaluation/results/speed.csv` (**auto**), `evaluation/outputs/speed.json` |
| Results of recommendations | `evaluation/recommendation/results/` (**auto**) |
| AUC 0.65 and 0.69 | `backend/ml/README.md`, known and new students |
| No use outside the team, no study with students | The authors. **Confirm before submission** |

## References

All articles were looked up on Crossref or arXiv on 2026-12-30, and authors, titles, volumes and pages come from there. For most, only the abstract or record was read. **An author must open each one** before submission (12.3).
