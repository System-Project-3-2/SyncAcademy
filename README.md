# SyncAcademy

A learning management system that finds passages in course materials, answers questions from them, and recommends what to study next. It runs on your own computer, needs no paid service, and comes with the data and scripts to measure how well each of these parts works.

[![CI](https://github.com/System-Project-3-2/SyncAcademy/actions/workflows/ci.yml/badge.svg)](https://github.com/System-Project-3-2/SyncAcademy/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](Licence.txt)

![Recommended materials with the mastery scores behind them](docs/images/student-recommendations.png)

*The recommendation page for the student of the demo course.*

## Who it is for

- **Universities and teachers** who want course management and AI help without sending materials to an outside service.
- **Researchers** in learning analytics and information retrieval who need a working system with replaceable parts, simulated students with known strengths, and repeatable evaluations.

## Quick start

With [Docker](https://docs.docker.com/get-docker/):

```bash
git clone https://github.com/System-Project-3-2/SyncAcademy.git
cd SyncAcademy
docker compose up -d --build
docker compose exec backend npm run seed:demo
```

Open http://localhost:3000 and sign in as `student@demo.example`, `teacher@demo.example` or `admin@demo.example`. The password is `Demo1234`.

This starts everything except the AI features. To include them, which downloads about 6 GB, or to run without Docker, see the [installation guide](docs/INSTALL.md).

## What it does

| Area | Features |
|---|---|
| Courses | Join codes, co-teachers, materials (PDF, Word, PowerPoint), announcements, discussions, notifications |
| Assessment | Assignments with marking on the PDF, scheduled quizzes, viva and lab events, result sheets |
| Search | Finds passages inside materials by meaning, by words, or both ([how it works](docs/RETRIEVAL.md)) |
| AI Tutor | Answers from the course materials and shows its sources. Labels answers that come from general knowledge or the web |
| Quiz drafts | Writes multiple-choice questions from a material, for a teacher to check |
| Learning analytics | A mastery score for each topic, and recommended materials with the numbers behind them ([formulas](docs/ANALYTICS.md)) |
| Research | Simulated courses and students, export without names, repeatable evaluations ([research guide](docs/RESEARCH.md)) |

There are three roles: student, teacher and administrator. Students and teachers see only the materials of their own courses.

## How well does it work?

All results can be made again from this repository. The linked pages explain the method and its limits.

- **Search:** four ways to rank passages were compared on 40 test questions about an open textbook. No difference between them was significant. Precision@5 is 0.87 with the default, or 0.70 when grades that an AI model doubted are changed. It also shows results for almost every off-topic question, unless its limits are tuned ([details](evaluation/README.md)).
- **Tutor:** limited to the course materials, it refused 83% of 12 off-topic questions. But only 17% of its answers to 24 other questions were fully correct, and answers without any materials were not worse. This was measured with a small model, `llama3.2:3b`.
- **Generated quizzes:** 44% of 32 questions had a correct key, so a teacher must check every question.
- **Recommendations:** for simulated students, clearly better than random, newest or popular materials, and about as good as a plain average of results ([details](evaluation/recommendation/README.md)).

```bash
npm --prefix backend ci
npm --prefix evaluation run report           # search, tutor and quiz tables
npm --prefix evaluation run recommendation   # recommendation tables and figures
```

## Documentation

| Page | For |
|---|---|
| [Installation](docs/INSTALL.md) | Running it with or without Docker, settings, problems |
| [User guide](docs/USER_GUIDE.md) | Students, teachers and administrators |
| [Research guide](docs/RESEARCH.md) | Simulated data, evaluations, exports, studies |
| [Developer guide](docs/DEVELOPER.md) | Structure, data model, tests, adding your own methods |
| [API](docs/API.md) | Using the API from other programs |
| [Privacy](docs/PRIVACY.md) | What is stored, what is sent elsewhere, how to delete it |
| [Search and tutor](docs/RETRIEVAL.md), [analytics](docs/ANALYTICS.md) | Methods and parameters |
| [Changes](CHANGELOG.md) | What is new |

## Contributing and help

Report a problem or ask a question in the [issues](https://github.com/System-Project-3-2/SyncAcademy/issues). [CONTRIBUTING.md](CONTRIBUTING.md) explains how to propose a change. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Citation

If you use SyncAcademy in research, cite it with the details in [CITATION.cff](CITATION.cff). GitHub shows them under "Cite this repository".

## Licence and credits

[MIT](Licence.txt). SyncAcademy was written by Niloy Chowdhury and Md. Tariful Islam Jony at the Department of Computer Science and Engineering, Khulna University of Engineering & Technology, Bangladesh, supervised by Nabil Faiyaz Sadi.

The evaluation uses *Open Data Structures* by Pat Morin ([CC BY 2.5 Canada](https://creativecommons.org/licenses/by/2.5/ca/)). The website uses the font [Inter](https://rsms.me/inter/) (SIL Open Font License 1.1).
