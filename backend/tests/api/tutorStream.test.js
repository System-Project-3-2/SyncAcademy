// SPDX-License-Identifier: MIT
/** The streamed tutor must follow the same access rules and limits as the rest of the API. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import {
  api,
  as,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  fakeModel,
  Material,
  modelPrompts,
} from "./setup.js";

const { default: ChatSession } = await import("../../models/chatSessionModel.js");
const QUESTION = "binary search trees keep smaller keys left";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "tutor-test-"));
process.env.STORAGE_PROVIDER = "local";
process.env.LOCAL_STORAGE_DIR = folder;
after(() => fs.rmSync(folder, { recursive: true, force: true }));

let student, outsider, enrollment, course, otherCourse;

before(async () => {
  const teacher = await createUser("teacher");
  [student, outsider] = [await createUser(), await createUser()];
  course = await createCourse(teacher);
  otherCourse = await createCourse(teacher);
  enrollment = await enroll(student, course);
  const fileUrl = "local://11111111-1111-4111-8111-111111111111.pdf";
  await createMaterial(course, teacher, `${QUESTION} in every node`, { fileUrl });
  await createMaterial(otherCourse, teacher, `${QUESTION} in the secret exam`, { fileUrl });
});

const stream = async (user, body) => {
  modelPrompts.length = 0;
  const res = await as(user)
    .post("/api/chat/stream", body)
    .buffer(true)
    .parse((r, done) => {
      let text = "";
      r.on("data", (bytes) => {
        text += bytes;
      });
      r.on("end", () => done(null, text));
    });
  const events =
    res.status === 200
      ? res.body
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];
  return {
    status: res.status,
    text: res.body,
    events,
    last: events.at(-1),
    prompt: modelPrompts.join("\n"),
  };
};

test("the answer is streamed, with signed file links and only permitted sources", async () => {
  const { events, last, text, prompt } = await stream(student, { message: QUESTION });
  assert.equal(events[0].type, "route");
  assert.ok(events.some((e) => e.type === "token" && e.text));
  assert.equal(last.type, "done");
  assert.deepEqual(
    last.message.sources.map((s) => s.courseNo),
    [course.courseNo],
  );
  assert.match(last.message.sources[0].fileUrl, /\/api\/files\//);
  assert.doesNotMatch(text, /local:\/\//);
  assert.doesNotMatch(prompt, /secret exam/);
});

test("filters can't widen what is read", async () => {
  const other = await stream(student, {
    message: QUESTION,
    filters: { courseNo: otherCourse.courseNo },
  });
  assert.deepEqual(other.last.message.sources, []);
  assert.doesNotMatch(other.prompt, /secret exam|in every node/);
  assert.equal(
    (await stream(student, { message: QUESTION, filters: { courseNo: { $ne: "" } } })).status,
    400,
  );
});

test("the list of materials only names the user's own courses", async () => {
  const { prompt } = await stream(student, {
    message: "Which topics are covered in my uploaded materials?",
  });
  assert.match(prompt, new RegExp(course.courseNo));
  assert.doesNotMatch(prompt, new RegExp(otherCourse.courseNo));
});

test("a change of access or material applies to the next question", async () => {
  assert.deepEqual((await stream(outsider, { message: QUESTION })).last.message.sources, []);
  await enrollment.updateOne({ status: "dropped" });
  assert.deepEqual((await stream(student, { message: QUESTION })).last.message.sources, []);
  await enrollment.updateOne({ status: "active" });
  assert.equal((await stream(student, { message: QUESTION })).last.message.sources.length, 1);
  await Material.updateOne({ courseNo: course.courseNo }, { title: "Renamed notes" });
  assert.equal(
    (await stream(student, { message: QUESTION })).last.message.sources[0].title,
    "Renamed notes",
  );
});

test("web sources keep their address when an old chat is opened", async () => {
  const web = { kind: "web", title: "Page", url: "https://example.com/page" };
  const { _id } = await ChatSession.create({
    user: student._id,
    messages: [
      { role: "user", content: "q" },
      { role: "assistant", content: "a", sources: [web] },
    ],
  });
  const res = await as(student).get(`/api/chat/sessions/${_id}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.messages[1].sources[0].url, web.url);
  assert.equal((await as(outsider).get(`/api/chat/sessions/${_id}`)).status, 404);
  assert.equal((await stream(outsider, { message: "Hi", sessionId: _id })).status, 404);
});

test("bad requests, an offline model and too many messages are handled", async (t) => {
  assert.equal((await api.post("/api/chat/stream").send({ message: QUESTION })).status, 401);
  assert.equal((await stream(outsider, { message: { $ne: "" } })).status, 400);
  assert.equal((await stream(outsider, { message: "a".repeat(2001) })).status, 400);

  t.after(() => {
    fakeModel.isOnline = true;
  });
  fakeModel.isOnline = false;
  const { last } = await stream(outsider, { message: QUESTION });
  assert.deepEqual(Object.keys(last), ["type", "message"]);
  assert.match(last.message, /offline/);

  t.after(() => {
    delete process.env.TEST_RATE_LIMITS;
  });
  process.env.TEST_RATE_LIMITS = "true";
  let status;
  for (let i = 0; i < 16; i += 1) status = (await stream(outsider, { message: "" })).status;
  assert.equal(status, 429);
});
