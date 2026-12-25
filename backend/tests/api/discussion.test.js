// SPDX-License-Identifier: MIT
/** Announcements, course discussions, notifications and feedback. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { as, createCourse, createUser, enroll, sentEmails, User, waitUntil } from "./setup.js";

let admin, teacher, otherTeacher, student, classmate, outsider, course;

before(async () => {
  [admin, teacher, otherTeacher, student, classmate, outsider] = await Promise.all(
    ["admin", "teacher", "teacher", "student", "student", "student"].map((role) =>
      createUser(role),
    ),
  );
  course = await createCourse(teacher);
  await enroll(student, course);
  await enroll(classmate, course);
});

const notificationsOf = async (user) => (await as(user).get("/api/notifications")).body.data;

test("an announcement reaches the enrolled students only", async () => {
  const post = (user, fields = {}) =>
    as(user).post("/api/announcements", {
      courseId: course._id,
      title: "Exam moved",
      content: "To Sunday",
      ...fields,
    });
  assert.equal((await post(student)).status, 403);
  assert.equal((await post(otherTeacher)).status, 403);
  assert.equal((await post(teacher, { title: "" })).status, 400);
  const { status, body } = await post(teacher, { links: ["https://example.com", ""] });
  assert.equal(status, 201);
  assert.deepEqual(body.links, ["https://example.com"]);

  await waitUntil(async () =>
    (await notificationsOf(student)).some((n) => n.title.includes("Exam moved")),
  );
  await waitUntil(() => sentEmails.some((mail) => mail.to === student.email));
  assert.deepEqual(await notificationsOf(outsider), []);

  const url = `/api/announcements/${body._id}`;
  assert.equal((await as(student).get(url)).body.title, "Exam moved");
  assert.equal((await as(outsider).get(url)).status, 403);
  assert.equal((await as(outsider).get(`/api/announcements/course/${course._id}`)).status, 403);

  assert.equal((await as(otherTeacher).put(url, { title: "Hacked" })).status, 403);
  assert.equal(
    (await as(teacher).put(url, { title: "Exam on Sunday" })).body.title,
    "Exam on Sunday",
  );
  assert.equal((await as(otherTeacher).put(`${url}/pin`)).status, 403);
  assert.equal((await as(teacher).put(`${url}/pin`)).body.isPinned, true);
  await post(teacher, { title: "Newer" });
  const list = (await as(student).get(`/api/announcements/course/${course._id}`)).body;
  assert.deepEqual(
    list.announcements.map((a) => a.title),
    ["Exam on Sunday", "Newer"],
    "pinned first",
  );

  assert.equal((await as(student).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal((await as(teacher).get(url)).status, 404);
});

test("comments and replies can be changed only by their writer or an admin", async () => {
  const { _id } = (
    await as(teacher).post("/api/announcements", { courseId: course._id, title: "T", content: "C" })
  ).body;
  const comments = `/api/announcements/${_id}/comments`;
  assert.equal((await as(outsider).post(comments, { text: "Hi" })).status, 403);
  assert.equal((await as(student).post(comments, { text: "  " })).status, 400);
  const comment = (await as(student).post(comments, { text: "Which room?" })).body.comments[0];
  const url = `${comments}/${comment._id}`;

  assert.equal((await as(classmate).put(url, { text: "Changed" })).status, 403);
  assert.equal((await as(student).put(url, { text: "" })).status, 400);
  assert.equal(
    (await as(student).put(url, { text: "What room?" })).body.comments[0].text,
    "What room?",
  );

  assert.equal((await as(outsider).post(`${url}/replies`, { text: "Hi" })).status, 403);
  assert.equal((await as(teacher).post(`${url}/replies`, { text: "" })).status, 400);
  const replied = (await as(teacher).post(`${url}/replies`, { text: "Room 5" })).body;
  const replyUrl = `${url}/replies/${replied.comments[0].replies[0]._id}`;
  await waitUntil(async () =>
    (await notificationsOf(student)).some((n) => n.title === "New Reply to Your Comment"),
  );

  assert.equal((await as(student).put(replyUrl, { text: "x" })).status, 403);
  assert.equal(
    (await as(teacher).put(replyUrl, { text: "Room 6" })).body.comments[0].replies[0].text,
    "Room 6",
  );
  assert.equal((await as(student).delete(replyUrl)).status, 403);
  assert.equal((await as(teacher).delete(replyUrl)).body.comments[0].replies.length, 0);
  assert.equal((await as(teacher).delete(replyUrl)).status, 404);

  assert.equal((await as(classmate).delete(url)).status, 403);
  assert.equal((await as(admin).delete(url)).body.comments.length, 0);
  assert.equal((await as(admin).delete(url)).status, 404);
});

const ask = async (fields = {}) =>
  (
    await as(student).post("/api/discussions", {
      courseId: course._id,
      title: "Why is my loop endless?",
      content: "It never stops",
      tags: ["loops"],
      ...fields,
    })
  ).body;

test("a question is asked, answered and marked as solved", async () => {
  const denied = { courseId: course._id, title: "T", content: "C" };
  assert.equal((await as(outsider).post("/api/discussions", denied)).status, 403);
  assert.equal((await as(student).post("/api/discussions", { courseId: course._id })).status, 400);
  const { _id } = await ask();
  const url = `/api/discussions/${_id}`;
  assert.equal((await as(outsider).get(url)).status, 403);
  assert.equal((await as(outsider).post(`${url}/replies`, { content: "Hi" })).status, 403);
  assert.equal((await as(classmate).post(`${url}/replies`, { content: "" })).status, 400);

  await as(classmate).post(`${url}/replies`, { content: "Use a counter" });
  const { replies } = (await as(teacher).post(`${url}/replies`, { content: "Check the condition" }))
    .body;
  await waitUntil(async () =>
    (await notificationsOf(student)).some((n) => n.title === "New Reply to Your Discussion"),
  );

  const accept = (user, reply) => as(user).put(`${url}/replies/${reply._id}/accept`);
  assert.equal((await accept(classmate, replies[0])).status, 403);
  await accept(student, replies[0]);
  const accepted = (await accept(student, replies[1])).body;
  assert.deepEqual(
    accepted.replies.map((r) => r.isAccepted),
    [false, true],
    "only one accepted reply",
  );
  assert.equal(accepted.status, "solved");

  const list = async (query) =>
    (await as(classmate).get(`/api/discussions/course/${course._id}?${query}`)).body.discussions;
  assert.equal((await list("status=solved")).find((d) => d._id === _id).replyCount, 2);
  assert.equal(
    (await list("status=open")).find((d) => d._id === _id),
    undefined,
  );

  assert.equal((await as(classmate).put(`${url}/status`)).status, 403);
  assert.equal((await as(student).put(`${url}/status`)).body.status, "open");
});

test("discussion posts can be changed only by their writer, and removed by the teacher", async () => {
  const { _id } = await ask();
  const url = `/api/discussions/${_id}`;
  assert.equal((await as(classmate).put(url, { title: "x" })).status, 403);
  assert.equal((await as(student).put(url, { title: "Endless loop" })).body.title, "Endless loop");

  const reply = (await as(classmate).post(`${url}/replies`, { content: "Hm" })).body.replies[0];
  const replyUrl = `${url}/replies/${reply._id}`;
  assert.equal((await as(student).put(replyUrl, { content: "x" })).status, 403);
  assert.equal(
    (await as(classmate).put(replyUrl, { content: "Hmm" })).body.replies[0].content,
    "Hmm",
  );

  assert.equal((await as(outsider).post(`${replyUrl}/subreplies`, { content: "x" })).status, 403);
  const nested = (await as(student).post(`${replyUrl}/subreplies`, { content: "Thanks" })).body
    .replies[0].subReplies[0];
  const nestedUrl = `${replyUrl}/subreplies/${nested._id}`;
  assert.equal((await as(classmate).put(nestedUrl, { content: "x" })).status, 403);
  assert.equal(
    (await as(student).put(nestedUrl, { content: "Thank you" })).body.replies[0].subReplies[0]
      .content,
    "Thank you",
  );
  assert.equal((await as(classmate).delete(nestedUrl)).status, 403);
  assert.equal((await as(teacher).delete(nestedUrl)).body.replies[0].subReplies.length, 0);

  assert.equal((await as(student).delete(replyUrl)).status, 403);
  assert.equal((await as(teacher).delete(replyUrl)).body.replies.length, 0);
  assert.equal((await as(classmate).delete(url)).status, 403);
  assert.equal((await as(otherTeacher).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal((await as(student).get(url)).status, 404);
});

test("votes count once per person and change the writer's contribution", async () => {
  const { _id } = await ask();
  const url = `/api/discussions/${_id}`;
  const start = (await User.findById(student._id)).contribution || 0;
  const gained = async () => ((await User.findById(student._id)).contribution || 0) - start;

  assert.equal((await as(classmate).put(`${url}/vote`, { value: 5 })).status, 400);
  assert.equal((await as(outsider).put(`${url}/vote`, { value: 1 })).status, 403);
  await as(classmate).put(`${url}/vote`, { value: 1 });
  assert.equal((await as(classmate).put(`${url}/vote`, { value: 1 })).body.votes.length, 1);
  assert.equal(await gained(), 1);
  await as(classmate).put(`${url}/vote`, { value: -1 });
  assert.equal(await gained(), -1);
  assert.equal((await as(classmate).put(`${url}/vote`, { value: 0 })).body.votes.length, 0);
  assert.equal(await gained(), 0);
  await as(student).put(`${url}/vote`, { value: 1 });
  assert.equal(await gained(), 0, "voting for yourself earns nothing");

  const reply = (await as(student).post(`${url}/replies`, { content: "Found it" })).body.replies[0];
  const voteReply = (user, value) => as(user).put(`${url}/replies/${reply._id}/vote`, { value });
  assert.equal((await voteReply(outsider, 1)).status, 403);
  assert.equal((await voteReply(classmate, "up")).status, 400);
  await voteReply(classmate, 1);
  assert.equal(await gained(), 1);
});

test("notifications belong to one user", async () => {
  const reader = await createUser();
  await enroll(reader, course);
  for (const title of ["First", "Second", "Third"]) {
    await as(teacher).post("/api/announcements", { courseId: course._id, title, content: "C" });
  }
  await waitUntil(async () => (await notificationsOf(reader)).length === 3);
  const [first] = await notificationsOf(reader);
  const unread = async () => (await as(reader).get("/api/notifications/unread-count")).body.count;

  assert.equal(await unread(), 3);
  assert.equal((await as(outsider).put(`/api/notifications/${first._id}/read`)).status, 404);
  assert.equal((await as(reader).put(`/api/notifications/${first._id}/read`)).body.isRead, true);
  assert.equal(await unread(), 2);
  await as(reader).put("/api/notifications/read-all");
  assert.equal(await unread(), 0);

  const page = (await as(reader).get("/api/notifications?limit=2&page=2")).body;
  assert.equal(page.data.length, 1);
  assert.equal(page.pagination.pages, 2);

  assert.equal((await as(outsider).delete(`/api/notifications/${first._id}`)).status, 404);
  assert.equal((await as(reader).delete(`/api/notifications/${first._id}`)).status, 200);
  assert.equal((await as(reader).delete("/api/notifications")).status, 200);
  assert.deepEqual(await notificationsOf(reader), []);
});

test("feedback is answered, and the student is told", async () => {
  const send = (user, fields) =>
    as(user).post("/api/feedbacks", { title: "Broken link", message: "Week 3", ...fields });
  assert.equal((await send(teacher)).status, 403);
  assert.equal((await send(student, { title: undefined })).status, 400);
  const { _id } = (await send(student, { category: "Technical Issue" })).body;

  assert.equal((await as(student).get("/api/feedbacks")).status, 403);
  assert.equal((await as(classmate).get("/api/feedbacks/my-feedbacks")).body.length, 0);
  assert.equal(
    (await as(student).put(`/api/feedbacks/${_id}/respond`, { response: "x" })).status,
    403,
  );
  const answered = await as(teacher).put(`/api/feedbacks/${_id}/respond`, { response: "Fixed" });
  assert.equal(answered.body.status, "resolved");
  await waitUntil(async () =>
    (await notificationsOf(student)).some((n) => n.title === "Feedback Responded"),
  );
  assert.ok(
    sentEmails.some((mail) => mail.to === student.email && /Broken link/.test(mail.subject)),
  );

  const mine = (await as(student).get("/api/feedbacks/my-feedbacks?status=resolved&page=1&limit=5"))
    .body;
  assert.equal(mine.pagination.total, 1);
  assert.equal(mine.data[0].response, "Fixed");
  assert.equal(
    (await as(admin).get("/api/feedbacks?page=1&category=Technical Issue")).body.pagination.total,
    1,
  );
  assert.equal(
    (await as(teacher).put(`/api/feedbacks/${outsider._id}/respond`, { response: "x" })).status,
    404,
  );
});

test("private feedback is only for the chosen teacher", async () => {
  const send = (targetTeacher) =>
    as(student).post("/api/feedbacks", {
      title: "Private",
      message: "Secret",
      category: "Private Feedback",
      targetTeacher,
    });
  assert.equal((await send()).status, 400);
  assert.equal((await send(classmate._id)).status, 400);
  const { _id } = (await send(teacher._id)).body;
  assert.ok(
    (await as(student).get("/api/feedbacks/teachers")).body.some(
      (t) => t._id === String(teacher._id),
    ),
  );

  const canSee = async (user) =>
    (await as(user).get("/api/feedbacks")).body.some((f) => f._id === _id);
  assert.deepEqual(
    [await canSee(teacher), await canSee(otherTeacher), await canSee(admin)],
    [true, false, false],
  );

  for (const user of [otherTeacher, admin]) {
    const res = await as(user).put(`/api/feedbacks/${_id}/respond`, { response: "x" });
    assert.equal(res.status, 403);
    assert.doesNotMatch(JSON.stringify(res.body), /Secret/);
  }
  assert.equal(
    (await as(teacher).put(`/api/feedbacks/${_id}/respond`, { response: "Thanks" })).status,
    200,
  );
});
