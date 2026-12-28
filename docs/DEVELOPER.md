# Developer guide

How SyncAcademy is built, how to test it, and how to add your own methods. To set it up, follow [Without Docker](INSTALL.md#without-docker). For the rules on changes, see [CONTRIBUTING.md](../CONTRIBUTING.md).

## Structure

```mermaid
flowchart LR
  B["Browser: React website"] -->|"JSON over HTTP, JWT"| R["Express routes"]
  subgraph Backend
    R --> M["Middleware: sign-in, role, course access, rate limits"]
    M --> C["Controllers"]
    C --> S["Search: retrieve()"]
    C --> T["Tutor and quiz generator"]
    C --> K["Mastery and recommendations"]
    T --> S
  end
  C --> D[("MongoDB")]
  S --> D
  K --> D
  S --> E["Embeddings: Ollama, Hugging Face or OpenAI"]
  T --> O["Ollama: language model"]
  T --> W["Web search (optional): Tavily or Wikipedia"]
  C --> F["Files: local disk or Cloudinary"]
  C --> G["Email (optional)"]
```

| Folder | Contains |
|---|---|
| `backend/routes`, `controllers`, `middleware` | The [API](API.md) and who may use it |
| `backend/services` | Search, tutor, quiz generator, topic tags, recommendations |
| `backend/services/retrieval` | Ranking of text, shared by search, the tutor and the evaluation |
| `backend/config` | Settings, prompts and thresholds (`aiConfig.js`), mastery parameters (`masteryConfig.js`), checks at start (`env.js`) |
| `backend/models` | Data stored in MongoDB |
| `backend/utils` | Text extraction, chunking, mastery score, file storage, access rules |
| `backend/synthetic`, `backend/demo` | Simulated students, and the demo course |
| `backend/scripts` | Commands for maintenance and research |
| `backend/ml` | Offline knowledge-tracing example in Python. The application doesn't use it |
| `frontend/src/pages`, `components`, `services` | Pages by role, shared parts, API calls |
| `evaluation` | Data, scripts and results of the evaluations. It runs the backend's own code |

### What happens to a material

1. `materialController.js` checks that the teacher teaches the course, and reads the text of the file by page or slide.
2. `createChunks()` in `services/materialChunks.js` cuts it into chunks and embeds each one.
3. The file, material and chunks are saved, and topics named in the text are suggested.
4. Search and the tutor call `retrieve()`, which reads only the chunks of permitted materials. [RETRIEVAL.md](RETRIEVAL.md) goes on from here.

### What happens to a quiz answer

1. `quizAttemptController.js` marks the answers on the server and saves the attempt.
2. Each answer becomes a **learning event** for the topics of its question.
3. The mastery score of those topics is calculated again from all events. [ANALYTICS.md](ANALYTICS.md) has the formula.
4. Recommendations are ranked from the mastery scores when somebody asks for them.

Assignments do the same when the teacher publishes the results.

## Data model

Courses and what belongs to them:

```mermaid
erDiagram
  direction LR
  USER ||--o{ COURSE : teaches
  USER ||--o{ ENROLLMENT : has
  COURSE ||--o{ ENROLLMENT : has
  COURSE ||--o{ COURSE_INVITATION : "co-teachers"
  COURSE ||--o{ MATERIAL : "by course number"
  MATERIAL ||--o{ MATERIAL_CHUNK : "cut into"
  COURSE ||--o{ ASSIGNMENT : has
  ASSIGNMENT ||--o{ SUBMISSION : receives
  COURSE ||--o{ QUIZ : has
  QUIZ ||--o{ QUIZ_ATTEMPT : receives
  COURSE ||--o{ ANNOUNCEMENT : has
  COURSE ||--o{ DISCUSSION : has
  COURSE ||--o{ TOPIC_TAXONOMY : "has topics"
  COURSE ||--o{ TOPIC_ALIAS : "other topic names"
```

What is stored about a person:

```mermaid
erDiagram
  direction LR
  USER ||--o{ SUBMISSION : "hands in"
  USER ||--o{ QUIZ_ATTEMPT : makes
  USER ||--o{ LEARNING_EVENT : causes
  USER ||--o{ TOPIC_MASTERY : has
  USER ||--o{ CHAT_SESSION : has
  USER ||--o{ SEARCH_HISTORY : has
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ FEEDBACK : sends
  USER ||--o{ EVENT_REGISTRATION : makes
  USER ||--o{ EVENT_MARK : gets
  EVENT ||--o{ EVENT_REGISTRATION : has
  EVENT ||--o{ EVENT_MARK : has
```

- Learning events and mastery scores also belong to a course. They hold a topic's short name (`topicId`), not a database id. The same goes for the tags of materials and quiz questions.
- A material belongs to a course through its **course number**, not an id.
- `SyntheticDataset` and `SyntheticLearner` belong to the data generator. The second holds the true strengths of simulated students, which only the evaluation reads.

## Tests

From the main folder:

```bash
npm run setup   # installs the backend and frontend
npm run lint    # ESLint and formatting
npm test        # every test, with backend coverage
```

Tests need no internet or accounts: embeddings, the language model, Cloudinary and email are replaced with fakes. So they check how SyncAcademy uses these, not the quality of answers. That is what the [evaluations](RESEARCH.md) are for.

The API tests use a temporary database, never the one in `backend/.env`. Tell them where MongoDB is with **one** of these environment variables:

| Variable | Value |
|---|---|
| `MONGO_TEST_URI` | A running server, for example `mongodb://127.0.0.1:27017`. A new database with a random name is made there and removed afterwards |
| `MONGOMS_SYSTEM_BINARY` | Path of a `mongod` program |
| `MONGO_TEST_DOWNLOAD` | `true` downloads MongoDB, which can be several hundred MB |

| Command | Runs |
|---|---|
| `npm run test:kt` in `backend/` | Tests that need no database |
| `npm test` in `backend/` | All backend tests |
| `npm run test:ml` in `backend/` | Python tests ([set-up](../backend/ml/README.md)) |
| `npm test` in `frontend/` | Website tests with a fake API |
| `npm test` in `evaluation/` | Metrics and statistics, with values worked out by hand |
| `npm run format` in `backend/` or `evaluation/` | Prettier |

GitHub Actions ([`ci.yml`](../.github/workflows/ci.yml)) runs all of this on Node 20, 22 and 24 for each pull request, repeats the evaluations and compares the results, and signs in to a Docker installation. At least 70% of the backend's lines must be covered. When the Docker set-up changes, [`docker-ollama.yml`](../.github/workflows/docker-ollama.yml) also installs it with the Ollama container and uses search, the tutor and the quiz generator once.

## Add a retrieval strategy

A strategy puts chunks in order for a question. Add it to `STRATEGIES` in `backend/services/retrieval/strategies.js`:

```js
  /** Example: similarity, plus a bonus for the share of the question's words found. */
  boosted: {
    usesVectors: true, // fills context.dense
    usesWords: true, // fills context.lexical and context.overlap
    rank: (context) =>
      similarEnough(context)
        .map(({ chunkId, score }) => ({ chunkId, score: score + 0.1 * context.overlap(chunkId) }))
        .sort(byScore),
  },
```

1. Choose it with `SEARCH_RETRIEVAL_STRATEGY=boosted` or `RAG_RETRIEVAL_STRATEGY=boosted`. The setting accepts it at once.
2. Put new parameters in the `retrieval` part of `backend/config/aiConfig.js`.
3. Add a test to `backend/tests/retrieval.test.js` and a row to the table in [RETRIEVAL.md](RETRIEVAL.md#strategies).
4. **Evaluate it.** The evaluation includes every strategy. If yours finds passages that nobody has labelled, the report says so, and they must be [labelled](../evaluation/README.md#label) first.

To use a vector database, see [RETRIEVAL.md](RETRIEVAL.md#adding-a-vector-database).

## Add an embedding provider

1. Add an entry to `PROVIDERS` in `backend/services/embeddingServices.js`:

   ```js
     myprovider: {
       modelVariable: "MYPROVIDER_EMBEDDING_MODEL",
       embed: async (text, model) => {
         // Return the vector of `text` as an array of numbers
       },
     },
   ```

   Use `requireKey()` and `send()` there, so users see a clear message when a key is missing or the service is down.
2. Add its usual model to `DEFAULT_EMBEDDING_MODELS` in `backend/config/aiConfig.js`. If the model expects an instruction before questions, look at how `embedQuery()` does that for bge.
3. Add the variables to `backend/.env.example`. If it needs a key, add that to the check in `backend/config/env.js`.
4. Add a test to `backend/tests/embeddingProviders.test.js`.
5. If text leaves the computer, say so in [PRIVACY.md](PRIVACY.md#what-is-sent-to-other-services).
6. Choose it with `EMBEDDING_PROVIDER=myprovider`, and run `npm run chunks:reembed`. The thresholds for similarity were chosen for `bge-small-en-v1.5`, so they may not fit another model.

## Add a recommender

Try it on simulated students first. Add it to `METHODS` in `evaluation/recommendation/methods.js`:

```js
  mine: {
    label: "My method",
    // events: the student's results. materials: what can be recommended.
    rank: ({ id, materials, events, popularity }, parameters) => [], // material ids, best first
  },
```

`npm --prefix evaluation run recommendation` then compares it with all others in every table and figure.

To use it in the application, change `rankMaterials()` in `backend/services/recommendationService.js`. Every page and API address uses that function. It must keep returning `topics` with the numbers behind each recommendation, because the website shows them.

## Use another mastery model

- **Other parameters:** change `backend/config/masteryConfig.js`, then run `npm run kt:recalculate`.
- **Another formula:** change `scoreTopic()` in `backend/utils/ktMasteryEngine.js`.
- **A model in another program:** set `KT_MODEL_SERVICE_URL`. For each score, the backend sends a POST request to `/predict/topic-mastery` there with `studentId`, `courseId`, `topicId` and `events`, and expects `masteryScore` and `confidence` from 0 to 1. If that fails, the built-in formula is used. This path has no automated test.

## Change the API

Change the route, then its description in [`openapi.json`](openapi.json). A test fails if the two differ in their addresses or in who may use them.
