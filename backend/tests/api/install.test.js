// SPDX-License-Identifier: MIT
/** Local file storage, the demo seed, and running without AI or email. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import {
  api,
  as,
  Assignment,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  fakeModel,
  LearningEvent,
  Material,
  MaterialChunk,
  TopicMastery,
  User,
} from "./setup.js";
import { DEMO_PASSWORD, DEMO_USERS } from "../../demo/demoCourse.js";
import { seedDemo } from "../../demo/seedDemo.js";
import { saveFile } from "../../utils/fileStorage.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "syncacademy-storage-"));

before(() => {
  process.env.STORAGE_PROVIDER = "local";
  process.env.LOCAL_STORAGE_DIR = folder;
  delete process.env.EMAIL_USER;
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

const storeFile = (content, extension) => {
  const temp = path.join(os.tmpdir(), `upload-${Date.now()}-${Math.random()}${extension}`);
  fs.writeFileSync(temp, content);
  return saveFile(temp);
};
const pathOf = (url) => new URL(url).pathname;
const clearDatabase = async () => {
  for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
    await mongoose.connection.db.collection(name).deleteMany({});
  }
};

// The seed tests come first, because they need a database without other data

test("the demo seed gives each role a working login, and search finds the course", async () => {
  const first = await seedDemo();
  assert.equal(first.searchProblem, null);
  assert.ok(first.chunks > 10);

  const users = {};
  for (const [role, { email }] of Object.entries(DEMO_USERS)) {
    const login = await api.post("/api/auth/login").send({ email, password: DEMO_PASSWORD });
    assert.equal(login.status, 200, role);
    assert.equal(login.body.user.role, role);
    users[role] = await User.findOne({ email });
  }

  const search = await as(users.student).post("/api/search", {
    // The fake embeddings compare words, so this repeats a passage from the notes
    query:
      "Separate chaining keeps a linked list of entries in each bucket. A new entry is added to the list of its bucket",
  });
  assert.equal(search.status, 200);
  assert.equal(search.body[0].title, "Hash Tables");
  const file = await api.get(pathOf(search.body[0].fileUrl));
  assert.equal(file.status, 200);
  assert.equal(file.headers["content-type"], "application/pdf");

  const sorting = await TopicMastery.findOne({ student: users.student._id, topicId: "sorting" });
  const lists = await TopicMastery.findOne({
    student: users.student._id,
    topicId: "arrays-and-linked-lists",
  });
  assert.ok(sorting.masteryScore < 0.5 && lists.masteryScore > 0.5);
  assert.equal(await LearningEvent.countDocuments({ "metadata.demo": { $ne: true } }), 0);
});

test("seeding again resets the demo instead of adding to it", async () => {
  const ids = async () => (await Material.find().sort({ _id: 1 })).map((m) => String(m._id));
  const [before, chunks] = [await ids(), await MaterialChunk.countDocuments()];
  await User.updateOne({ role: "student" }, { name: "Changed" });

  await seedDemo();
  assert.deepEqual(await ids(), before);
  assert.equal(await MaterialChunk.countDocuments(), chunks);
  assert.ok(await User.exists({ name: DEMO_USERS.student.name }));
  assert.equal(fs.readdirSync(folder).length, before.length, "old files are removed");
});

test("the seed refuses a database that holds other data", async () => {
  const outsider = await createUser("teacher");
  await assert.rejects(seedDemo(), /other account/);
  assert.ok(await User.exists({ _id: outsider._id }));

  await clearDatabase();
  const course = await createCourse(outsider);
  await assert.rejects(seedDemo(), /already holds data/);
  assert.equal(await mongoose.models.Course.countDocuments(), 1);
  await course.deleteOne();

  process.env.NODE_ENV = "production";
  try {
    await assert.rejects(seedDemo(), /production/);
  } finally {
    process.env.NODE_ENV = "test";
  }
});

test("without embeddings the seed still works, and explains what is missing", async () => {
  await clearDatabase();
  const key = process.env.HUGGINGFACE_API_KEY;
  delete process.env.HUGGINGFACE_API_KEY;
  try {
    const { chunks, materials, searchProblem } = await seedDemo();
    assert.equal(chunks, 0);
    assert.equal(materials, 5);
    assert.match(searchProblem, /HUGGINGFACE_API_KEY/);
    const student = await User.findOne({ role: "student" });
    const search = await as(student).post("/api/search", { query: "binary search tree" });
    assert.equal(search.status, 503);
    assert.match(search.body.message, /HUGGINGFACE_API_KEY/);
    const chat = await as(student).post("/api/chat", { message: "What is a binary search tree?" });
    assert.equal(chat.status, 200, "the tutor still answers from general knowledge");
    assert.match(chat.body.message.content, /materials could not be searched/);
    assert.deepEqual(chat.body.message.sources, []);
    assert.equal((await as(student).get("/api/materials")).body.length, 5);
  } finally {
    process.env.HUGGINGFACE_API_KEY = key;
    await clearDatabase();
  }
});

test("local material files follow the access rules of the material", async () => {
  const teacher = await createUser("teacher");
  const course = await createCourse(teacher);
  const [member, outsider] = [await createUser(), await createUser()];
  await enroll(member, course);
  const fileUrl = await storeFile("%PDF-1.4 demo", ".pdf");
  const material = await createMaterial(course, teacher, "graph theory notes", { fileUrl });

  const signed = await as(member).get(`/api/materials/${material._id}/signed-url`);
  assert.equal(signed.body.signed, true);
  assert.equal((await as(outsider).get(`/api/materials/${material._id}/signed-url`)).status, 403);
  assert.equal((await as(outsider).get("/api/materials")).body.length, 0);

  const link = pathOf(signed.body.url);
  assert.ok(link.endsWith(".pdf"));
  const file = await api.get(link);
  assert.equal(file.status, 200);
  assert.equal(file.headers["cross-origin-resource-policy"], "cross-origin");
  assert.equal(file.headers["x-frame-options"], undefined);
  assert.match(file.headers["content-security-policy"], /frame-ancestors 'self' https?:/);

  const [, , , expiresAt, signature, name] = link.split("/");
  const longer = `/api/files/${Number(expiresAt) + 60}/${signature}/${name}`;
  const expired = `/api/files/1/${signature}/${name}`;
  const other = `/api/files/${expiresAt}/${signature}/${name.replace(/^./, (c) => (c === "a" ? "b" : "a"))}`;
  const outside = `/api/files/${expiresAt}/${signature}/..%2F..%2Fpackage.json`;
  for (const bad of [longer, expired, other, outside])
    assert.equal((await api.get(bad)).status, 403, bad);

  // The stored address never leaves the server
  for (const url of ["/api/materials", `/api/materials/${material._id}`]) {
    assert.ok(!(await as(member).get(url)).text.includes("local://"), url);
  }

  assert.equal((await as(teacher).delete(`/api/materials/${material._id}`)).status, 200);
  assert.equal((await api.get(link)).status, 404);
});

test("text from a user is never turned into a file link", async () => {
  const teacher = await createUser("teacher");
  const course = await createCourse(teacher);
  const fileUrl = await storeFile("secret", ".pdf");
  await as(teacher).post("/api/announcements", {
    courseId: course._id,
    title: "Hi",
    content: fileUrl,
    links: [fileUrl],
  });
  const { text } = await as(teacher).get(`/api/announcements/course/${course._id}`);
  assert.ok(text.includes(fileUrl) && !text.includes("/api/files/"));
});

test("files of other types are downloaded, not opened in the browser", async () => {
  const user = await createUser("student", { avatar: await storeFile("x", ".html") });
  const { body } = await as(user).get("/api/users/profile");
  const url = JSON.stringify(body).match(/\/api\/files\/[^"]+/)[0];
  assert.match((await api.get(url)).headers["content-disposition"], /^attachment/);
});

test("assignment files can be removed with the link the client was given", async () => {
  const teacher = await createUser("teacher");
  const course = await createCourse(teacher);
  const [mine, foreign] = [await storeFile("mine", ".pdf"), await storeFile("foreign", ".pdf")];
  const assignment = await Assignment.create({
    course: course._id,
    createdBy: teacher._id,
    title: "A",
    totalMarks: 10,
    attachments: [{ fileName: "a.pdf", fileUrl: mine }],
    resultSheetUrl: foreign,
  });
  const student = await createUser();
  await enroll(student, course);
  assert.equal(
    (await as(student).get(`/api/assignments/${assignment._id}`)).body.resultSheetUrl,
    undefined,
  );

  const { body } = await as(teacher).get(`/api/assignments/${assignment._id}`);
  assert.ok(body.resultSheetUrl);
  await as(teacher).put(`/api/assignments/${assignment._id}`, {
    removeAttachments: [body.attachments[0].fileUrl, body.resultSheetUrl],
  });
  assert.equal((await Assignment.findById(assignment._id)).attachments.length, 0);
  assert.ok(!fs.existsSync(path.join(folder, mine.slice(8))));
  assert.ok(
    fs.existsSync(path.join(folder, foreign.slice(8))),
    "only the assignment's attachments are deleted",
  );
});

test("old tutor sources lose their link when the student leaves the course", async () => {
  const teacher = await createUser("teacher");
  const course = await createCourse(teacher);
  const student = await createUser();
  const enrollment = await enroll(student, course);
  await createMaterial(
    course,
    teacher,
    "binary search trees keep smaller keys in the left subtree",
    {
      fileUrl: await storeFile("%PDF", ".pdf"),
    },
  );

  fakeModel.isOnline = true;
  const sent = await as(student).post("/api/chat", {
    message: "Where do binary search trees keep smaller keys?",
  });
  assert.equal(sent.status, 200);
  const source = async () =>
    (await as(student).get(`/api/chat/sessions/${sent.body.sessionId}`)).body.messages[1].sources[0]
      .fileUrl;
  assert.match(await source(), /\/api\/files\//);
  await enrollment.updateOne({ status: "dropped" });
  assert.equal(await source(), "");
});

test("without email, sign-up says where the code is", async () => {
  const signUp = {
    name: "New",
    email: "new@stud.kuet.ac.bd",
    password: "long-enough",
    idNumber: "1234567",
  };
  const res = await api.post("/api/auth/register").send(signUp);
  assert.equal(res.status, 201);
  assert.match(res.body.message, /server's log/);
});

test("the health check reports the database", async () => {
  assert.deepEqual((await api.get("/api/health")).body, { status: "ok", database: true });
});
