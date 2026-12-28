# Changelog

Versions follow [Semantic Versioning](https://semver.org/).

## 1.0.0 (not released yet)

The first public release. Changes since the course project that was handed in earlier:

### Added

- Installation with Docker, demo accounts and a demo course. No outside account is needed: files can be stored locally, and embeddings can come from Ollama.
- Four ways to rank text (`bm25`, `dense`, `gated`, `fusion`), and page or slide numbers in sources.
- A tutor that streams its answers, labels where they come from, and can be limited to the course materials.
- Topics suggested on upload and for generated questions, by name or else by meaning, which the teacher confirms.
- A generator of simulated students, and an export of results without names.
- Evaluations of search, tutor, quiz generator and recommendations, with data, labels and results.
- An offline knowledge-tracing example in Python.
- Automated tests on every change, an API description, and guides for users, developers and researchers.

### Changed

- **One formula for mastery and one for recommendations.** Newer results count more, and each recommendation shows its numbers. Older scores must be calculated again.
- Joining a course needs its secret code. The course number no longer works.
- **Deleting an account deletes everything about the person.** Before, only the account itself was removed. Courses of a teacher get a new owner.
- The website no longer loads its font from Google.
- Marks affect mastery only while the result is published.
- Browsers can use the API only from addresses in `FRONTEND_URL` or `CORS_ORIGINS`.

### Fixed

- Some people could open course materials or private feedback that were not meant for them.
- Quiz answers were counted twice.
- Dismissed recommendations came back after a reload. They now stay away until the student brings them back.
- Teachers and admins had a recommendations page that could never show anything. Only students have it now.
- Files of deleted notices, discussions and marked submissions stayed in storage.
- The earlier knowledge-tracing pipeline used the student's identity as an input and mixed results of different students. Its numbers must not be used.

### After updating an older installation

Back up the database, then run in `backend/`, each command with `-- --dry-run` first where it is offered:

```bash
npm run users:erase-deleted -- --dry-run
npm run users:erase-deleted
npm run kt:remove-unpublished-grades
npm run chunks:reembed -- --dry-run
npm run chunks:reembed
npm run topic-tags:repair -- --dry-run
npm run topic-tags:repair
npm run kt:recalculate -- --dry-run
npm run kt:recalculate
```

Set `NODE_ENV=production` on a public server, and read [On a public server](docs/INSTALL.md#on-a-public-server).
