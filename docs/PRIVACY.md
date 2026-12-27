# Privacy

What SyncAcademy stores about people, what it sends to other services, and how to delete it. This page describes the software. Whoever runs an installation is responsible for it, and must follow the law and the rules of their institution.

## What is stored

| Data | Contains | Who can see it on the website |
|---|---|---|
| Account | Name, email address, ID number, role, picture. The password only as a bcrypt hash | The person and administrators. Teachers see the students of their courses |
| Submissions and marks | Files, marks, feedback | The student, the teachers of the course, administrators |
| Quiz attempts | Every answer, score and time taken | The same |
| Learning events and mastery | Each result with its topic, time and score; opened materials; the score for each topic | The student. Scores and recommendations also teachers of the course and administrators |
| Tutor conversations | Questions, answers, sources and technical details | The person |
| Search history | Search texts | The person |
| Notices, discussions, comments | Text, files and author | Everyone in the course |
| Feedback to teachers | Text and author | Teachers and administrators; private feedback only the chosen teacher |
| Events | Registrations and marks | The student and the teachers of the event |
| Notifications | Text and links | The person |

**Whoever has access to the database can read all of this**, including conversations and private feedback.

Uploaded files are on the server's disk or on Cloudinary. The database holds the text of course materials, but not that of submissions. The server keeps no log of visits, but error messages may contain email addresses.

The browser stores the login and the choice of dark or light in its local storage. There are no cookies, advertising or usage tracking.

## What is sent to other services

With the settings in `.env.example` and in Docker, the server itself sends only the tutor's web searches. Set `RAG_ANSWER_SCOPE=materials` to turn them off too.

| Service | When | What it gets |
|---|---|---|
| Wikipedia | The tutor needs the web, and there is no Tavily key | The question, without the name of the student |
| Tavily | The same, with `WEB_SEARCH_API_KEY` | The question |
| Hugging Face | `EMBEDDING_PROVIDER=huggingface`, **or not set at all** | The text of all materials, and every search and tutor question |
| OpenAI | `EMBEDDING_PROVIDER=openai` | The same |
| Cloudinary | `STORAGE_PROVIDER=cloudinary`, or not set while its keys are filled in | All uploaded files: materials, submissions, pictures |
| Gmail | `EMAIL_USER` and `EMAIL_PASS` are set | Email addresses, codes and notifications |
| Google Docs viewer | Files are on Cloudinary, and somebody opens the preview of a Word or PowerPoint file, or of any file under **All Materials** | A link to the file, which it reads |
| Your own prediction service | `KT_MODEL_SERVICE_URL` is set | Database ids of student and course, and results on a topic |

A question can contain anything a student types, so personal details in it are sent along. The language model itself always runs in Ollama, at the address in `OLLAMA_BASE_URL`. If that is another company's server, it gets all questions and the passages used to answer them.

These services have their own rules on what they keep. Deleting something in SyncAcademy doesn't delete their logs.

## Deleting data

**What people can delete themselves:** conversations, search history, notifications, and their own posts.

**What teachers and administrators can delete:**

| Deleting | Also removes |
|---|---|
| A material | Its file and search text |
| An assignment | Submissions and their files |
| A quiz | All attempts |
| An event | Registrations and marks |
| A notice or discussion | Comments and attached files |
| A synthetic dataset | Everything that belongs to it |
| An account | Everything about the person, see below |

Answered feedback is deleted automatically after a day.

**To delete everything about one person,** delete the account under **User Management**. This can't be undone. It removes:

- the account and picture
- enrolments, submissions, marks, quiz attempts, learning events and mastery scores
- conversations, search history, notifications and feedback
- discussions they started, with all replies, and their comments, replies and votes elsewhere
- the files of all of these, and result sheets that list them (the teacher can make new ones)

What a teacher made for a course stays: courses, materials, quizzes, assignments and events go to a co-teacher, or else to the administrator who deletes the account. Notices stay without a name.

What it can't find: a name that somebody else typed, for example in a comment, and notifications from before the person changed their name.

Version 1.0.0 is the first that does this. If accounts were deleted before, `npm run users:erase-deleted` in `backend/` removes what they left behind. Try it with `-- --dry-run` first.

Backups, and copies at [other services](#what-is-sent-to-other-services), keep old data until they are deleted too.

## For whoever runs an installation

- Tell students about the tutor, the mastery scores and any outside service **before** they start.
- Decide how long you keep data, and delete it then. SyncAcademy doesn't do this for you.
- Protect the database and its backups. SyncAcademy doesn't encrypt them.
- Mastery scores are estimates from few results. Don't use them for marks or other decisions about a student.
- SyncAcademy has not been checked against a particular law, such as the GDPR or FERPA.
