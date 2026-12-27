# Installation

There are two ways to run SyncAcademy. Neither needs an account with another service.

| | Needs | Best for |
|---|---|---|
| [Docker](#with-docker) | Docker with Compose v2 | Trying it out |
| [Without Docker](#without-docker) | Node.js, MongoDB, and Ollama for AI features | Development |

## With Docker

```bash
git clone https://github.com/System-Project-3-2/SyncAcademy.git
cd SyncAcademy
```

Then choose one of these:

**With AI.** The first start downloads about 6 GB, most of it for Ollama and its models. The tutor needs about 4 GB of memory available to Docker. The second command shows the download; wait until it ends.

```bash
docker compose --profile ollama up -d --build
docker compose logs -f ollama-models
```

**Without AI.** Search, the tutor and the quiz generator then say that AI is unavailable. Uploading a material doesn't work either, because its text is prepared for search. Everything else works.

```bash
docker compose up -d --build
```

**With Ollama already on your computer.** Nothing is downloaded twice.

1. Run `ollama pull llama3.2:3b` and `ollama pull hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16`.
2. Put `OLLAMA_BASE_URL=http://host.docker.internal:11434` in a new file `.env` next to `docker-compose.yml`.
3. On Linux, let Ollama accept connections from containers with `OLLAMA_HOST=0.0.0.0`.
4. Start as in "Without AI".

In all three cases, add the demo course and open http://localhost:3000:

```bash
docker compose exec backend npm run seed:demo
```

To stop everything and keep the data, run `docker compose --profile ollama down`. Adding `-v` **also deletes the data** and the downloaded models.

This setup accepts connections from your computer only, because its default secret and the demo passwords are public.

## Demo accounts

`npm run seed:demo` makes one account for each role. The password of all three is `Demo1234`.

| Role | Email |
|---|---|
| Student | `student@demo.example` |
| Teacher | `teacher@demo.example` |
| Administrator | `admin@demo.example` |

They share a course on data structures with five lecture notes, two quizzes, an assignment, an announcement and an event. The student has taken the first quiz, so there are mastery scores and recommendations to look at.

Running the command again **resets the demo and removes everything the demo accounts added**. It refuses to run if the database holds other data, or with `NODE_ENV=production`.

## Without Docker

You need:

- Node.js 24, or 20.19+ / 22.13+. With nvm, run `nvm install 24`.
- MongoDB, on your computer or hosted. If you have Docker: `docker run -d --name syncacademy-mongo -p 127.0.0.1:27017:27017 mongo:8.0.40`
- [Ollama](https://ollama.com/download) for search and AI features.

The commands are the same in PowerShell and in a Linux or macOS terminal.

**1. Code**

```bash
git clone https://github.com/System-Project-3-2/SyncAcademy.git
cd SyncAcademy
```

**2. AI models** (skip this to run without AI)

```bash
ollama pull hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16
ollama pull llama3.1
```

The first model (67 MB) is for search. The second is for the tutor and quiz generator. A smaller one, such as `llama3.2:3b`, can be named in `OLLAMA_MODEL`.

**3. Backend**

```bash
cd backend
npm ci
cp .env.example .env
npm run seed:demo
npm start
```

`.env.example` works as it is with a local MongoDB. If a setting is missing or invalid, the server names it when it starts.

**4. Frontend**, in a second terminal, from the main folder

```bash
cd frontend
npm ci
npm start
```

The website opens at http://localhost:3000.

## Your own accounts

Anyone can register on the website, and the email address decides the role:

| Address ends with | Role |
|---|---|
| `@stud.kuet.ac.bd` | Student |
| `@kuet.ac.bd` | Teacher |
| `@admin.kuet.ac.bd` | Administrator |

Other addresses can't register. An administrator can create accounts with any address under **User Management**. To use your own institution's addresses, change `backend/utils/detectRoleFromEmail.js`.

A new account must be confirmed with a code sent by email. Without `EMAIL_USER` and `EMAIL_PASS` no email is sent, and the code is printed in the server's log (`docker compose logs backend`), except with `NODE_ENV=production`.

## Settings

### Backend

These go into `backend/.env`. `backend/.env.example` lists all of them, including tuning options. The main ones:

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `MONGO_URI` | Yes | `mongodb://127.0.0.1:27017/syncacademy` | Database |
| `JWT_SECRET` | Yes | a long random text | Signs logins and file links |
| `NODE_ENV` | On a public server | `production` | Hides verification codes from the log and refuses the example secret |
| `PORT` | No | `5000` | Port of the API |
| `JWT_EXPIRES_IN` | No | `1h` | How long a login lasts |
| `FRONTEND_URL` | Recommended | `https://www.example.com` | Links in emails, and the default allowed website |
| `CORS_ORIGINS` | No | `https://a.example,https://b.example` | Websites allowed to call the API. Default: `FRONTEND_URL`, plus `http://localhost:3000` outside production |
| `API_PUBLIC_URL` | With local files on a public server | `https://api.example.com` | Address of the API as browsers see it, used in file links |
| `JSON_BODY_LIMIT` | No | `1mb` | Largest JSON request accepted |
| `TRUST_PROXY_HOPS` | No | `1` | Proxies in front of the server, so rate limits see real addresses. Default: 1 in production, otherwise 0 |
| `STORAGE_PROVIDER` | No | `local` | `local` or `cloudinary`. Default: `cloudinary` if its settings are filled in, otherwise `local` |
| `LOCAL_STORAGE_DIR` | No | `storage` | Folder for local files, relative to `backend/` |
| `FILE_LINK_LIFETIME_SECONDS` | No | `3600` | How long a link to a local file works |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For Cloudinary | | Cloudinary account |
| `EMAIL_USER`, `EMAIL_PASS` | No | | Gmail address and app password |
| `EMBEDDING_PROVIDER` | No | `ollama` | `ollama` (local), `huggingface` (default if empty) or `openai` |
| `OLLAMA_EMBEDDING_MODEL`, `HUGGINGFACE_EMBEDDING_MODEL`, `OPENAI_EMBEDDING_MODEL` | No | `text-embedding-3-large` | Model of each provider |
| `HUGGINGFACE_API_KEY`, `OPENAI_API_KEY` | For that provider | | Provider account |
| `OLLAMA_BASE_URL` | No | `http://localhost:11434` | Address of Ollama |
| `OLLAMA_MODEL` | No | `llama3.1` | Model for the tutor and quiz generator |
| `SEARCH_RETRIEVAL_STRATEGY`, `RAG_RETRIEVAL_STRATEGY` | No | `gated`, `dense` | How search and the tutor rank text ([explained here](RETRIEVAL.md#strategies)) |
| `RAG_ANSWER_SCOPE` | No | `open` | `materials` limits the tutor to the course materials |
| `WEB_SEARCH_API_KEY` | No | | Tavily key for the tutor's web search. Without it, Wikipedia is used |
| `RAG_STRONG_SCORE`, `RAG_PARTIAL_SCORE` | No | `0.7`, `0.65` | How similar a material must be to a question. Test changes with `npm run chat:tune` |

After changing the embedding provider or model, run `npm run chunks:reembed` in `backend/`. Vectors of different models can't be compared.

### Docker

These go into a `.env` file next to `docker-compose.yml`: `WEB_PORT` (default 3000), `PUBLIC_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` and `OLLAMA_EMBEDDING_MODEL`.

### Frontend

All optional. They are read **when the website is built**, not when it runs.

| Variable | Example | Purpose |
|---|---|---|
| `REACT_APP_LOCAL_API_BASE_URL` | `http://localhost:5000/api` | API address when the website is opened on `localhost` |
| `REACT_APP_REMOTE_API_BASE_URL` | `https://api.example.com/api` | API address when it is opened anywhere else. Default: `/api` on the website's own address |
| `REACT_APP_API_BASE_URL` | `https://api.example.com/api` | Older name for the one above |

## On a public server

- Set `NODE_ENV=production`, and a new `JWT_SECRET` made with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- Set `FRONTEND_URL`. Browsers on other addresses are blocked unless `CORS_ORIGINS` names them.
- Set up email. Codes are not printed in production, so nobody can register without it.
- Use HTTPS, and don't open the database port to the internet.
- Many hosts erase the disk on restart. Use Cloudinary there, or put `LOCAL_STORAGE_DIR` on a permanent disk and set `API_PUBLIC_URL`.
- Set `REACT_APP_REMOTE_API_BASE_URL` when building the website, unless it passes `/api` on to the backend. Make the host answer unknown addresses with `index.html`.
- Outside KUET, change the addresses in `backend/utils/detectRoleFromEmail.js` first, or nobody can register.
- The first administrator needs an address of that kind. Otherwise, let the person register as a teacher and set `role` to `admin` for them in the `users` collection. Administrators can create all other accounts.
- Back up the database and the file folder.
- Read what is [sent to outside services](PRIVACY.md#what-is-sent-to-other-services).

## Updating

Back up the database first. Then get the new code, run `npm ci` in `backend/` and `frontend/` (or `docker compose up -d --build`), and read [CHANGELOG.md](../CHANGELOG.md) for commands to run once.

## Problems

| What you see | What to do |
|---|---|
| "The server can't start. Fix these settings" | Correct the settings it lists in `backend/.env` |
| `querySrv ENOTFOUND` or `ECONNREFUSED` with a `mongodb+srv://` address | Your network blocks the lookup. Set `MONGO_DNS_SERVERS=8.8.8.8,1.1.1.1` |
| `ECONNREFUSED 127.0.0.1:27017` | MongoDB isn't running |
| "AI search is unavailable" | Ollama isn't running, or the embedding model is missing. Run `ollama list`; see [AI models](#without-docker) |
| The tutor is slow or says the model took too long | The model needs more memory or time. Use `OLLAMA_MODEL=llama3.2:3b`, or raise `OLLAMA_TIMEOUT_MS` |
| Search finds nothing after changing the embedding model | Run `npm run chunks:reembed` in `backend/` |
| Port 3000 is in use | With Docker, put `WEB_PORT=3001` in `.env`. Without it, `npm start` offers another port, which `CORS_ORIGINS` must then name |
| Port 5000 is in use (on macOS, by AirPlay) | Set `PORT=5001` for the backend and `REACT_APP_LOCAL_API_BASE_URL=http://localhost:5001/api` for the frontend |
| The browser reports a CORS error | Add the website's address to `CORS_ORIGINS` |
| No code arrives by email | Look in the server's log, or check `EMAIL_USER` and `EMAIL_PASS` (Gmail needs an app password) |
| "Too many" requests or attempts | Wait for the time in the message. Behind a proxy, check `TRUST_PROXY_HOPS` |
| Links to files don't open | Set `API_PUBLIC_URL` to the address of the API. Links also expire after an hour; reload the page |

If this doesn't help, [open an issue](https://github.com/System-Project-3-2/SyncAcademy/issues) with your operating system, Node.js or Docker version, and the server's messages. Remove passwords and keys first.
