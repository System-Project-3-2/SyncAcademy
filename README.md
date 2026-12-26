# SyncAcademy  
A modern academic platform for AI-assisted learning, analytics, and role-based course operations.

![Build](https://img.shields.io/badge/build-To%20Be%20Confirmed-lightgrey)
![License](https://img.shields.io/badge/license-MIT-blue)
![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Last Updated](https://img.shields.io/badge/last%20updated-2026--04--24-success)

## Table of Contents
- [Executive Summary](#executive-summary)
- [Problem Statement and Goals](#problem-statement-and-goals)
- [Key Features](#key-features)
  - [Functional Features](#functional-features)
  - [Unique Engineering Features](#unique-engineering-features)
  - [Differentiators vs Typical LMS Platforms](#differentiators-vs-typical-lms-platforms)
- [System Architecture](#system-architecture)
  - [High-Level Component Overview](#high-level-component-overview)
  - [Data Flow Narrative](#data-flow-narrative)
  - [Mermaid Architecture Schema Diagram](#mermaid-architecture-schema-diagram)
- [Database Design](#database-design)
  - [Core Entities and Relationships](#core-entities-and-relationships)
  - [Normalization Assumptions](#normalization-assumptions)
  - [Mermaid ER Diagram](#mermaid-er-diagram)
- [Activity Workflows](#activity-workflows)
  - [Student Workflow](#student-workflow)
  - [Teacher Workflow](#teacher-workflow)
  - [Admin Workflow](#admin-workflow)
  - [Mermaid Activity Diagram](#mermaid-activity-diagram)
- [Project Timeline and Delivery Plan](#project-timeline-and-delivery-plan)
  - [Phases, Milestones, Deliverables](#phases-milestones-deliverables)
  - [Mermaid Gantt Chart](#mermaid-gantt-chart)
- [Tech Stack](#tech-stack)
- [Engineering Decisions and Trade-offs](#engineering-decisions-and-trade-offs)
  - [Why This Architecture](#why-this-architecture)
  - [Performance, Scalability, Security, Maintainability Considerations](#performance-scalability-security-maintainability-considerations)
- [API Overview](#api-overview)
  - [Main Route Groups](#main-route-groups)
  - [Auth Strategy](#auth-strategy)
  - [Error Handling Conventions](#error-handling-conventions)
- [Setup and Installation](#setup-and-installation)
  - [Quick start with Docker](#quick-start-with-docker)
  - [Demo accounts](#demo-accounts)
  - [Setup without Docker](#setup-without-docker)
  - [Environment Variable Template Tables](#environment-variable-template-tables)
  - [Run, Build, Test Commands](#run-build-test-commands)
- [Deployment](#deployment)
  - [Production Setup Notes](#production-setup-notes)
  - [Frontend and Backend Hosting Details](#frontend-and-backend-hosting-details)
- [Testing and Quality Assurance](#testing-and-quality-assurance)
- [Security and Privacy](#security-and-privacy)
- [Performance and Observability](#performance-and-observability)
- [Maintenance Guide](#maintenance-guide)
  - [Repository Hygiene](#repository-hygiene)
  - [Branching Strategy](#branching-strategy)
  - [Versioning and Release Notes](#versioning-and-release-notes)
  - [Documentation Update Policy](#documentation-update-policy)
- [Roadmap](#roadmap)
- [Contribution Guidelines](#contribution-guidelines)
- [FAQ](#faq)
- [License](#license)
- [Acknowledgements](#acknowledgements)
- [Documentation Health Checklist](#documentation-health-checklist)

---

## Executive Summary

SyncAcademy is a full-stack academic platform built to support students, teachers, and administrators through AI-enabled workflows and role-based operations. It combines semantic retrieval, a RAG-based chatbot, AI quiz generation, enrollment flows, and dashboard analytics (including spider/radar-style performance views) into one integrated system.

It is designed for:
- Day-to-day learning operations (materials, assignments, quizzes, notifications)
- AI-assisted student support
- Teacher productivity and analytics
- Administrative visibility and governance

---

## Problem Statement and Goals

Many academic systems fragment core capabilities across disconnected tools (content sharing, communication, assessments, analytics). This causes poor discoverability, delayed support, and manual overhead for instructors.

**SyncAcademy goals:**
- Centralize academic workflows in one platform
- Improve learning support using RAG-based AI interactions
- Reduce teacher workload using AI quiz generation
- Enable data-informed learning through analytics dashboards
- Enforce role-based access and secure operations

---

## Key Features

### Functional Features
- Authentication and role-based authorization (student, teacher, admin)
- Course and enrollment management
- Material upload and access (PDF, DOCX, PPTX)
- Semantic search over study materials
- Assignments and submissions
- Quiz creation, publication, scheduling, and attempts
- Notifications, announcements, and discussions
- Profile and dashboard experiences for each role

### Unique Engineering Features
- AI Tutor that streams answers from uploaded materials first, then general knowledge or web search, and labels which was used
- AI quiz generation workflow for instructors
- Spider/radar-style analytics in dashboards
- Mastery scores and material recommendations, explained with the numbers behind them ([docs/ANALYTICS.md](docs/ANALYTICS.md))
- Public landing-page metrics endpoint backed by live database counts
- Automatic background cleanup and data maintenance tasks

### Differentiators vs Typical LMS Platforms
- Native AI assistant tied to internal learning resources
- Built-in quiz generation pipeline instead of manual-only authoring
- Unified platform for content, communication, analytics, and enrollment
- Multi-role workflow separation with shared core resources
- Anonymised export of learning results, and an offline knowledge-tracing example in Python

---

## System Architecture

### High-Level Component Overview
- **Frontend:** React application with role-based routes and dashboard layouts
- **Backend:** Node.js + Express REST API
- **Database:** MongoDB via Mongoose
- **AI Runtime:** Ollama-hosted model integration (llama3.1 in current setup)
- **File/Asset Services:** Cloudinary support for media and file handling
- **Email Service:** Nodemailer-based notification flows

### Data Flow Narrative
1. User interacts with frontend routes (public or protected).
2. Frontend calls REST APIs through a centralized Axios client.
3. Backend validates auth token and role permissions where required.
4. Backend processes domain logic (courses, materials, quizzes, analytics, chat).
5. Data persists/retrieves from MongoDB.
6. AI features invoke retrieval/generation logic and return structured outputs.
7. UI renders role-specific dashboards and workflow states.

### Mermaid Architecture Schema Diagram

```mermaid
flowchart LR
  U["Users: Student / Teacher / Admin"] --> FE["SyncAcademy Frontend (React)"]
  FE --> API["SyncAcademy Backend API (Express)"]
  API --> DB[("MongoDB")]
  API --> AI["Ollama / AI Services"]
  API --> FS["Cloudinary / File Services"]
  API --> EM["Email Service (Nodemailer)"]

  subgraph API_Modules
    AUTH["Auth and RBAC"]
    CRS["Courses and Enrollments"]
    MAT["Materials and Semantic Search"]
    QZ["Quizzes and Attempts"]
    ANL["Dashboard Analytics"]
    CHAT["RAG Chat"]
    NOTIF["Notifications and Announcements"]
  end

  API --> AUTH
  API --> CRS
  API --> MAT
  API --> QZ
  API --> ANL
  API --> CHAT
  API --> NOTIF
```

---

## Database Design

### Core Entities and Relationships

Core domain entities include:
- User (student/teacher/admin)
- Course
- Enrollment
- Material
- MaterialChunk
- Assignment
- Submission
- Quiz
- QuizAttempt
- Notification
- Announcement
- Discussion
- ChatSession
- Feedback
- Event / EventRegistration / EventMark
- TopicTaxonomy / TopicMastery / TopicAlias
- LearningEvent
- SearchHistory
- CourseInvitation

### Normalization Assumptions
- MongoDB document modeling is used with selective denormalization for read performance.
- Reference-based relationships are used for core joins (user/course/material/quiz).
- Aggregation pipelines compute analytics and dashboard summaries.
- Exact indexing strategy: **To Be Confirmed**.

### Mermaid ER Diagram

```mermaid
erDiagram
  USER ||--o{ ENROLLMENT : enrolls
  USER ||--o{ MATERIAL : uploads
  USER ||--o{ ASSIGNMENT : creates
  USER ||--o{ QUIZ : creates
  USER ||--o{ QUIZ_ATTEMPT : attempts
  USER ||--o{ SUBMISSION : submits
  USER ||--o{ FEEDBACK : raises
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ DISCUSSION : authors
  USER ||--o{ CHAT_SESSION : owns

  COURSE ||--o{ ENROLLMENT : has
  COURSE ||--o{ MATERIAL : contains
  COURSE ||--o{ ASSIGNMENT : has
  COURSE ||--o{ QUIZ : has
  COURSE ||--o{ ANNOUNCEMENT : includes
  COURSE ||--o{ DISCUSSION : includes

  MATERIAL ||--o{ MATERIAL_CHUNK : chunked_into
  ASSIGNMENT ||--o{ SUBMISSION : receives
  QUIZ ||--o{ QUIZ_ATTEMPT : receives
  TOPIC_TAXONOMY ||--o{ TOPIC_ALIAS : aliases
  TOPIC_TAXONOMY ||--o{ TOPIC_MASTERY : tracks
  USER ||--o{ TOPIC_MASTERY : has
  USER ||--o{ LEARNING_EVENT : generates
```

---

## Activity Workflows

### Student Workflow
- Sign up / sign in
- Enroll in courses
- Browse/search materials
- Interact with RAG tutor
- Attempt quizzes and submit assignments
- Track notifications and progress analytics

### Teacher Workflow
- Sign in and manage course assets
- Upload materials and maintain content
- Generate quizzes (AI/manual), schedule/publish
- Review attempts/submissions
- Monitor class analytics and engagement

### Admin Workflow
- Manage users and roles
- Oversee courses and governance actions
- Monitor platform usage metrics
- Resolve operational bottlenecks and feedback loops

### Mermaid Activity Diagram

```mermaid
flowchart TD
  A[Start] --> B{Select Role}
  B -->|Student| C[Login/Register]
  B -->|Teacher| D[Login]
  B -->|Admin| E[Login]

  C --> C1[Enroll in Course]
  C1 --> C2[Search Materials / RAG Tutor]
  C2 --> C3[Submit Assignments / Attempt Quizzes]
  C3 --> C4[View Dashboard Analytics]
  C4 --> Z[End]

  D --> D1[Create/Manage Course Content]
  D1 --> D2[Generate & Publish Quizzes]
  D2 --> D3[Review Attempts/Submissions]
  D3 --> D4[View Class Analytics]
  D4 --> Z

  E --> E1[Manage Users & Roles]
  E1 --> E2[Monitor Platform Metrics]
  E2 --> E3[Audit/Moderate Operations]
  E3 --> Z
```

---

## Project Timeline and Delivery Plan

### Phases, Milestones, Deliverables

| Phase | Focus | Milestones |
|---|---|---|
| Phase 1 | Foundation and Auth | RBAC, core routing, API baseline |
| Phase 2 | Content and Course Operations | Materials, courses, enrollment, discussions |
| Phase 3 | Assessment and Analytics | Assignments, quizzes, dashboard analytics |
| Phase 4 | AI Features | RAG chat, AI quiz generation |
| Phase 5 | Hardening and Deployment | Production rollout, docs, QA stabilization |

> Detailed historical delivery dates: **To Be Confirmed**.

### Mermaid Gantt Chart

```mermaid
gantt
  title SyncAcademy Delivery Plan
  dateFormat  YYYY-MM-DD
  section Phase 1 - Core Platform
  Auth, RBAC, Base APIs           :done,    p1, 2025-01-01, 30d
  Frontend Routing & Layouts      :done,    p2, after p1, 25d

  section Phase 2 - Academic Core
  Courses & Enrollment            :done,    p3, 2025-03-01, 35d
  Materials & Semantic Search     :done,    p4, after p3, 30d

  section Phase 3 - Assessment
  Assignments & Submissions       :done,    p5, 2025-05-01, 30d
  Quizzes & Attempts              :done,    p6, after p5, 30d
  Dashboard Analytics             :done,    p7, after p6, 20d

  section Phase 4 - AI Features
  RAG Chatbot                     :active,  p8, 2025-07-15, 30d
  AI Quiz Generator               :active,  p9, after p8, 25d

  section Phase 5 - Production Readiness
  QA, Docs, Deployment            :active,  p10, 2025-09-01, 30d
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, React Router v6, Material UI (MUI), Axios |
| **Backend** | Node.js 24 (20.19+ and 22.13+ also supported), Express, Mongoose, JWT + bcryptjs |
| **Database** | MongoDB |
| **AI/ML** | Ollama (llama3.1), embeddings from Ollama, Hugging Face or OpenAI, offline knowledge-tracing models in Python (research only) |
| **File Processing** | Local disk or Cloudinary, mammoth, JSZip, pdfjs-dist |
| **Tooling** | Nodemon, Node test runner, React scripts |
| **Deployment** | Render (frontend + backend) |

---

## Engineering Decisions and Trade-offs

### Why This Architecture
- React + Express separation supports clear API/UI boundaries.
- REST-based modular route groups keep domain logic isolated.
- MongoDB fits evolving schema requirements for academic + AI metadata.
- Role-based middleware enforces domain-level access controls.
- AI integration is decoupled via service modules and health checks.

### Performance, Scalability, Security, Maintainability Considerations

**Performance**
- Aggregation pipelines for dashboard summaries
- Chunk-based retrieval support for RAG workflows

**Scalability**
- Modular route/service/controller organization
- Separate AI runtime endpoint support

**Security**
- JWT auth and role authorization
- Protected route groups across sensitive modules

**Maintainability**
- Domain-separated routes/controllers/services
- Scripted data ops for KT/report pipelines

> Caching strategy and SLO/SLA objectives: **To Be Confirmed**.

---

## API Overview

### Main Route Groups

| Route Group | Description |
|---|---|
| `/api/auth` | Authentication and registration |
| `/api/users` | User profile management |
| `/api/admin` | Admin operations |
| `/api/courses` | Course management |
| `/api/enrollments` | Enrollment workflows |
| `/api/materials` | Material upload and access |
| `/api/search` | Semantic search |
| `/api/assignments` | Assignments |
| `/api/quizzes` | Quiz management and attempts |
| `/api/chat` | RAG chatbot |
| `/api/notifications` | Notifications |
| `/api/announcements` | Course announcements |
| `/api/discussions` | Discussions |
| `/api/feedbacks` | Feedback management |
| `/api/events` | Events and registrations |
| `/api/stats` | Platform stats/metrics |
| `/api/course-invitations` | Course invitation flows |
| `/api/topic-tags` | Topic taxonomy |
| `/api/kt` | Knowledge tracing |
| Recommendation routes | Mounted at root-level module pathing |

### Auth Strategy
- JWT-based authentication
- Auth middleware protects private routes
- Role middleware enforces student/teacher/admin authorization

### Error Handling Conventions
- Express middleware returns JSON error payloads
- Known upload constraints mapped to user-friendly messages
- Standardized status code usage for validation/auth/resource errors

> Formal API spec (OpenAPI/Swagger): **To Be Confirmed**.

---

## Setup and Installation

There are two ways to run SyncAcademy. Neither needs an external account.

| | Needs | Best for |
|---|---|---|
| [Docker](#quick-start-with-docker) | Docker with Compose v2 | Trying it out |
| [Without Docker](#setup-without-docker) | Node.js, MongoDB, and Ollama for AI features | Development |

### Quick start with Docker

```bash
git clone https://github.com/System-Project-3-2/SyncAcademy.git
cd SyncAcademy
docker compose --profile ollama up -d --build
docker compose logs -f ollama-models
```

The first start downloads about 6 GB, most of it for Ollama and its models. The tutor needs about 4 GB of memory available to Docker. The last command shows the models being downloaded. When it ends, add the demo course:

```bash
docker compose exec backend npm run seed:demo
```

Open http://localhost:3000 and sign in with one of the [demo accounts](#demo-accounts).

**Other ways to start it:**

- **Without AI:** run `docker compose up -d --build`, then the same seed command. Search, the tutor and the quiz generator then say that AI is unavailable. Uploading a material also needs AI, because its text is indexed for search. Everything else works.
- **With Ollama already installed on your computer:** the containers can use it, so no models are downloaded twice. Pull `llama3.2:3b` and `hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16`, set the variable `OLLAMA_BASE_URL=http://host.docker.internal:11434` in a `.env` file next to `docker-compose.yml`, and start without `--profile ollama`. On Linux, Ollama must also accept connections from containers (`OLLAMA_HOST=0.0.0.0`).
- **If port 3000 is in use:** put `WEB_PORT=3001` in the same `.env` file.

`docker compose --profile ollama down` stops everything and keeps the data. Adding `-v` also deletes the data and the downloaded models.

This setup accepts connections from your computer only, because its default secret and the demo passwords are public.

### Demo accounts

`npm run seed:demo` creates one account per role. The password of all three is `Demo1234`.

| Role | Email |
|---|---|
| Student | `student@demo.example` |
| Teacher | `teacher@demo.example` |
| Admin | `admin@demo.example` |

They share a course on data structures with five lecture notes, two quizzes, an assignment, an announcement and an event. The student has taken the first quiz, so mastery scores and recommendations have something to show. The notes were written for this project and may be redistributed (see `backend/demo/corpus`).

Running the command again **resets the demo and removes everything the demo accounts added**. It refuses to run if the database holds other data, or with `NODE_ENV=production`.

### Setup without Docker

You need:

- Node.js 24, or 20.19+ / 22.13+. With nvm, run `nvm install 24`.
- MongoDB, running on your computer or hosted. If you have Docker: `docker run -d --name syncacademy-mongo -p 127.0.0.1:27017:27017 mongo:8.0.40`
- [Ollama](https://ollama.com/download), for search and AI features

**1. AI models** (skip this to run without AI)

```bash
ollama pull hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16
ollama pull llama3.1
```

The first model (67 MB) is for search. The second is for the tutor and quiz generator, and `OLLAMA_MODEL` in `backend/.env` can name a smaller one, such as `llama3.2:3b`.

**2. Backend**

```bash
cd backend
npm ci
cp .env.example .env
npm run seed:demo
npm start
```

`.env.example` works as it is with a local MongoDB. If a setting is missing or invalid, the server names it when it starts.

**3. Frontend**, in a second terminal

```bash
cd frontend
npm ci
npm start
```

The website opens at http://localhost:3000. The commands are the same in PowerShell and in a Linux or macOS terminal.

### Running without email

Without `EMAIL_USER` and `EMAIL_PASS`, no email is sent. The demo accounts are already verified. For any other account, the verification code is printed in the server's log (`docker compose logs backend`), except with `NODE_ENV=production`.

### Environment Variable Template Tables

#### Backend

`backend/.env.example` lists every variable, including tuning options. The main ones:

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `MONGO_URI` | Yes | `mongodb://127.0.0.1:27017/syncacademy` | Database connection |
| `JWT_SECRET` | Yes | `long-random-secret` | Signs logins and file links |
| `NODE_ENV` | On a public server | `production` | Hides verification codes from the log and refuses the example secret |
| `PORT` | No | `5000` | API port |
| `JWT_EXPIRES_IN` | No | `1h` | How long a login lasts |
| `FRONTEND_URL` | Recommended | `https://www.example.com` | Links in emails, and the default allowed website |
| `CORS_ORIGINS` | No | `https://a.example,https://b.example` | Websites allowed to call the API. Default: `FRONTEND_URL`, plus `http://localhost:3000` outside production |
| `API_PUBLIC_URL` | With local files on a public server | `https://api.example.com` | Address of the API as browsers see it, used in file links. Default: `http://localhost:PORT` |
| `JSON_BODY_LIMIT` | No | `1mb` | Largest JSON request accepted |
| `TRUST_PROXY_HOPS` | No | `1` | Proxies in front of the server, so rate limits see real addresses. Default: `1` in production, otherwise `0` |
| `ALLOW_TEST_EMAILS` | No | `false` | Development only: lets `student@test.com`, `teacher@test.com` and `admin@test.com` register |
| `STORAGE_PROVIDER` | No | `local` | `local` or `cloudinary`. Default: `cloudinary` if its settings are filled in, otherwise `local` |
| `LOCAL_STORAGE_DIR` | No | `storage` | Folder for local files, relative to `backend/` |
| `FILE_LINK_LIFETIME_SECONDS` | No | `3600` | How long a link to a local file works |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For Cloudinary | `value` | Cloudinary account |
| `EMAIL_USER`, `EMAIL_PASS` | No | `value` | Gmail address and app password |
| `EMBEDDING_PROVIDER` | No | `ollama` | `ollama` (local), `huggingface` (default) or `openai` |
| `OLLAMA_EMBEDDING_MODEL`, `HUGGINGFACE_EMBEDDING_MODEL`, `OPENAI_EMBEDDING_MODEL` | No | `text-embedding-3-large` | Model used by each provider |
| `HUGGINGFACE_API_KEY`, `OPENAI_API_KEY` | For that provider | `value` | Provider account |
| `OLLAMA_BASE_URL` | No | `http://localhost:11434` | Ollama address |
| `OLLAMA_MODEL` | No | `llama3.1` | Model for the tutor and quiz generator |
| `SEARCH_RETRIEVAL_STRATEGY`, `RAG_RETRIEVAL_STRATEGY` | No | `gated`, `dense` | How search and the tutor rank text: `bm25`, `dense`, `gated` or `fusion`. See [docs/RETRIEVAL.md](docs/RETRIEVAL.md) |
| `RAG_ANSWER_SCOPE` | No | `open` | `materials` limits the AI Tutor to the course materials |
| `WEB_SEARCH_API_KEY` | No | `tvly-...` | Tavily key for AI Tutor web search. Wikipedia is used without it |
| `RAG_STRONG_SCORE`, `RAG_PARTIAL_SCORE` | No | `0.7`, `0.65` | AI Tutor relevance thresholds. Test changes with `npm run chat:tune` |

After changing the embedding provider or model, run `npm run chunks:reembed` in `backend/`. Vectors from different models can't be compared.

#### Frontend

All optional. They are read when the website is built.

| Variable | Example | Purpose |
|---|---|---|
| `REACT_APP_LOCAL_API_BASE_URL` | `http://localhost:5000/api` | API address when the website is opened on `localhost` |
| `REACT_APP_REMOTE_API_BASE_URL` | `https://api.example.com/api` | API address when it is opened anywhere else. Default: `/api` on the website's own address |
| `REACT_APP_API_BASE_URL` | `https://api.example.com/api` | Older name for the one above |

### Run, Build, Test Commands

```bash
# Backend
cd backend
npm start
npm run seed:demo # demo accounts and course
npm test          # everything; the API tests need a MongoDB server (below)
npm run test:kt   # tests without a database
npm run test:coverage
npm run lint
npm run format    # Prettier
```

The API tests use a temporary database and never use the settings in `backend/.env`. Tell them where to find MongoDB with **one** of these:

| Variable | Value |
|---|---|
| `MONGO_TEST_URI` | A running server, for example `mongodb://127.0.0.1:27017`. A new, randomly named database is created there and removed afterwards |
| `MONGOMS_SYSTEM_BINARY` | Path to a `mongod` program |
| `MONGO_TEST_DOWNLOAD` | `true` downloads MongoDB automatically. This can be several hundred MB |

```bash
# Frontend
cd frontend
npm start
npm run build
npm run lint
npm test
```

```bash
# Selected backend data/ML scripts
cd backend
npm run synthetic -- --seed 42      # synthetic courses, students and results
npm run topic-tags:evaluate         # how well topics are suggested
npm run topic-tags:repair           # topics for quiz questions saved without one
npm run kt:recalculate              # all mastery scores, with the current formula
npm run kt:features:daily
npm run kt:dataset:export -- --seed 42   # results for research, without names or ids
npm run kt:baseline:train                # offline models, needs Python (ml/README.md)
```

The repair and recalculation scripts change the database. Back it up, and try `-- --dry-run` first. [docs/ANALYTICS.md](docs/ANALYTICS.md) explains mastery, recommendations, topic tags and the synthetic data.

---

## Deployment

### Production Setup Notes
- Configure environment variables in hosting platform.
- Set `REACT_APP_REMOTE_API_BASE_URL` when building the frontend, unless the website passes `/api` on to the backend itself.
- Many hosts erase the disk on restart. Use Cloudinary there, or put `LOCAL_STORAGE_DIR` on a permanent disk.
- Configure SPA refresh rewrites for frontend hosting.
- Validate CORS and `FRONTEND_URL` values for email links and browser flows.

### Frontend and Backend Hosting Details

| Service | URL |
|---|---|
| Frontend | https://syncacademy.onrender.com |
| Backend | https://student-aid-1mvg.onrender.com |

> Every change is tested by GitHub Actions. See [Testing and Quality Assurance](#testing-and-quality-assurance).

---

## Testing and Quality Assurance

From the main folder, after [telling the API tests where to find MongoDB](#run-build-test-commands):

```bash
npm run setup   # installs the backend and frontend
npm run lint    # ESLint and formatting
npm test        # every test, with backend coverage
```

The tests need no internet connection or accounts. The AI model, embeddings, Cloudinary and email are replaced with fakes, so the tests check how SyncAcademy uses them, not the quality of AI answers.

| Tests | What they cover |
|---|---|
| `backend/tests/api` | The real API on a temporary database: each main feature, who may use it, and one path from an uploaded lecture to a recommendation |
| `backend/tests` | Calculations, text extraction, search helpers and settings |
| `evaluation/tests` | The metrics, statistics and tables of the [evaluation](evaluation/README.md), with values worked out by hand |
| `frontend/src/*.test.js` | Signing in, protected pages, search, taking a quiz, the AI Tutor and course lists, with a fake API |

To measure the quality of search, the tutor and quizzes with real models, see [evaluation/README.md](evaluation/README.md). For recommendations, tested on simulated students, see [evaluation/recommendation/README.md](evaluation/recommendation/README.md).

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) runs all of this for every pull request and every push to `main` or a `phase-*` branch, on Node 20, 22 and 24. It also builds the Docker setup and signs in with each demo account. Backend line coverage must stay at 70% or more. It counts the code of the running application, not the scripts in `backend/scripts` and `backend/ml`.

---

## Security and Privacy

- JWT authentication with protected API middleware
- Role-based authorization for sensitive operations
- Input validation and upload constraints in API layer
- Separation of environment-based secrets from source code

> Production secret rotation policy: **To Be Confirmed**  
> Privacy/compliance framework (FERPA/GDPR/etc.): **To Be Confirmed**

---

## Performance and Observability

- Aggregation-driven analytics endpoints for dashboard efficiency
- AI health endpoint for runtime availability checks
- Background cleanup tasks for operational hygiene

> Current observability stack (central logs/APM/tracing): **To Be Confirmed**

**Recommended next steps:**
- Structured logging
- Request latency tracking
- Error budget/SLO definition
- Dashboarding for API and AI runtime health

---

## Maintenance Guide

### Repository Hygiene
- Keep domain modules isolated by route/controller/service/model boundaries.
- Avoid cross-domain coupling in controllers.
- Keep environment templates synchronized with runtime expectations.
- Update README whenever routes/features/env vars change.

### Branching Strategy

> **To Be Confirmed**

Suggested baseline:
- `main` — production
- `develop` — integration
- `feature/*` — short-lived changes
- `hotfix/*` — urgent production fixes

### Versioning and Release Notes
- Current package versions indicate initial product maturity.
- Recommended: semantic versioning (`MAJOR.MINOR.PATCH`) and CHANGELOG maintenance.
- Release note template: **To Be Confirmed**.

### Documentation Update Policy

Update README in the same PR whenever:
- API contract changes
- Env var changes
- New AI/analytics behavior is introduced
- Deployment behavior changes

---

## Roadmap

**Short-term:**
- Formalize API documentation (OpenAPI)

**Long-term:**
- Advanced personalization and recommendation tuning
- More robust observability and alerting
- Scalable background job architecture
- Expanded analytics and reporting exports
- Multi-tenant or institution-level configuration support

---

## Contribution Guidelines

1. Fork and create a feature branch.
2. Keep PR scope focused and testable.
3. Add or update tests where applicable.
4. Run `npm run lint` and `npm test` in the main folder. CI must be green before merging.
5. Update docs for behavior/config changes.
6. Submit PR with clear problem statement, design summary, and validation evidence.

> Contribution governance model: **To Be Confirmed**.

---

## FAQ

**Q: Does SyncAcademy support AI chat?**  
Yes. The AI Tutor searches the uploaded materials first. If they only partly cover a question it adds general knowledge, and it uses web search for current facts. Every answer is labelled with where it came from.

**Q: Which roles are supported?**  
Student, teacher, and admin with role-based route and API permissions.

**Q: Can quizzes be generated with AI?**  
Yes. Teacher/admin quiz generation workflows are available.

**Q: Is course enrollment supported?**  
Yes. Enrollment routes and role-based course participation workflows are included.

**Q: What is required to run AI locally?**  
Ollama with an embedding model for search and a language model for the tutor and quizzes. See [Setup](#setup-and-installation).

---

## License

MIT. See [Licence.txt](Licence.txt).

---

## Acknowledgements

- Open-source ecosystem maintainers for React, Express, MongoDB, MUI, and related libraries
- AI tooling community around retrieval and local model orchestration
- *Open Data Structures* by Pat Morin ([CC BY 2.5 Canada](https://creativecommons.org/licenses/by/2.5/ca/)), used as the evaluation corpus
- Project contributors, testers, and reviewers

---

## Documentation Health Checklist

- [ ] Setup verified
- [x] Env vars documented
- [ ] API updated
- [x] Diagrams updated
- [ ] Changelog updated
- [ ] Last reviewed date: 2026-04-24
