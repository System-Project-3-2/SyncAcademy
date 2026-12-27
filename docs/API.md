# API

Everything the website does goes through a REST API that other programs can use too. [`openapi.json`](openapi.json) describes every operation: its input, its answer and who may use it. A test compares it with the real routes, so none is missing.

To browse it, open the file in a viewer for OpenAPI 3.1, such as [Swagger Editor](https://editor.swagger.io/) or an extension of your editor. Or list the operations here:

```bash
node -e "for (const [path, methods] of Object.entries(require('./docs/openapi.json').paths)) for (const [method, { summary }] of Object.entries(methods)) if (summary) console.log(method.toUpperCase(), path, '-', summary)"
```

The API is at `http://localhost:5000` without Docker, and at `http://localhost:3000` with Docker.

## Sign in

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "student@demo.example", "password": "Demo1234"}'
```

Send the `token` of the answer with every other request:

```bash
curl http://localhost:5000/api/enrollments/my-courses -H "Authorization: Bearer <token>"
```

It works for an hour, unless `JWT_EXPIRES_IN` says otherwise. Then sign in again. (These two commands are for a Linux or macOS terminal, or Git Bash.)

## Who may do what

- `x-roles` in the description names the roles that may use an operation. Without it, every signed-in user may.
- **The role is not enough for a course.** Students must be enrolled in it, and teachers must teach it. Administrators can read every course.
- Operations with `"security": []` need no sign-in.

## Errors

Errors are JSON with a `message` that can be shown to users: `{"message": "Course not found"}`.

| Status | Meaning |
|---|---|
| 400 | Something in the request is missing or wrong, including a wrong password |
| 401 | Not signed in, or the token has expired |
| 403 | Signed in, but not allowed |
| 404 | Not found |
| 429 | Too many requests. Wait, then try again |
| 503 | The AI model or embedding service is unavailable |

## Limits

| Requests | Limit |
|---|---|
| Sign in | 10 in 15 minutes |
| Ask for a code by email | 5 in an hour |
| Tutor questions | 15 a minute |
| Searches | 40 a minute |
| Quiz generation | 10 in 10 minutes |
| JSON requests | 1 MB (`JSON_BODY_LIMIT`) |
| Materials | PDF, DOCX or PPTX, 50 MB |
| Attachments | 5 files of 20 MB |

## Tutor answers as a stream

`POST /api/chat/stream` answers with one JSON object per line while the model is writing. Read until the line whose `type` is `done` or `error`. `POST /api/chat` gives the whole answer at once.

## Files

Links to local files are signed and work for an hour (`FILE_LINK_LIFETIME_SECONDS`), without signing in. Don't store them: ask for the material or submission again to get a new one.
