// SPDX-License-Identifier: MIT
/** Deleting an account removes everything about the person, and nothing of others. */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { api, as, Assignment, Course, createCourse, createMaterial, createUser } from "./setup.js";
import { enroll, Material, Quiz, QuizAttempt, Submission, User } from "./setup.js";
import { findDeletedPeople, erasePerson } from "../../services/personalData.js";
import { signToken } from "../../utils/token.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "syncacademy-erase-"));
process.env.STORAGE_PROVIDER = "local";
process.env.LOCAL_STORAGE_DIR = folder;
after(() => fs.rmSync(folder, { recursive: true, force: true }));

const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const files = () => (fs.existsSync(folder) ? fs.readdirSync(folder).length : 0);
const model = (name) => mongoose.models[name];

/** Every place in the database where the text is found. */
const findText = async (text) => {
  const places = [];
  for (const [name, documents] of Object.entries(mongoose.models)) {
    const found = JSON.stringify(await documents.find().lean());
    if (found.includes(String(text))) places.push(name);
  }
  return places;
};

const upload = (user, method, url, field, fields = {}) => {
  const request = api[method](url).set("Authorization", `Bearer ${signToken(user)}`);
  for (const [name, value] of Object.entries(fields)) request.field(name, String(value));
  return request.attach(field, PNG, "picture.png");
};

const ok = async (request) => {
  const response = await request;
  assert.ok(response.status < 300, `${response.status} ${JSON.stringify(response.body)}`);
  return response.body;
};

test("deleting a student removes all of their data and files, and keeps those of others", async () => {
  const [admin, teacher, classmate] = await Promise.all(
    ["admin", "teacher", "student"].map((r) => createUser(r)),
  );
  const student = await createUser("student", { name: "Zubaida Unmistakable" });
  const course = await createCourse(teacher);
  await enroll(student, course);
  await enroll(classmate, course);

  // Someone else's notice and discussion, on which both write
  const notice = await ok(
    as(teacher).post("/api/announcements", { courseId: course._id, title: "Hello", content: "Hi" }),
  );
  for (const user of [student, classmate]) {
    await ok(
      as(user).post(`/api/announcements/${notice._id}/comments`, { text: `by ${user.name}` }),
    );
  }
  const kept = await model("Announcement").findById(notice._id).lean();
  const classmatesComment = kept.comments.find((c) => c.user.equals(classmate._id));
  await ok(
    as(student).post(`/api/announcements/${notice._id}/comments/${classmatesComment._id}/replies`, {
      text: "a reply",
    }),
  );

  const thread = await ok(
    upload(classmate, "post", "/api/discussions", "attachments", {
      courseId: course._id,
      title: "Q",
      content: "Why?",
    }),
  );
  for (const user of [student, classmate]) {
    await ok(
      upload(user, "post", `/api/discussions/${thread._id}/replies`, "attachments", {
        content: `by ${user.name}`,
      }),
    );
  }
  const reply = (await model("Discussion").findById(thread._id).lean()).replies.find((r) =>
    r.user.equals(classmate._id),
  );
  await ok(as(student).put(`/api/discussions/${thread._id}/vote`, { value: 1 }));
  await ok(
    as(student).put(`/api/discussions/${thread._id}/replies/${reply._id}/vote`, { value: 1 }),
  );
  await ok(
    as(student).post(`/api/discussions/${thread._id}/replies/${reply._id}/subreplies`, {
      content: "more",
    }),
  );
  const filesOfOthers = files() - 1; // all but the student's reply

  // The student's own things
  await ok(
    upload(student, "post", "/api/discussions", "attachments", {
      courseId: course._id,
      title: "Mine",
      content: "?",
    }),
  );
  await ok(upload(student, "put", "/api/users/avatar", "avatar"));
  const stored = async (name) => {
    fs.writeFileSync(path.join(folder, name), "x");
    return `local://${name}`;
  };
  const name = (n) => `00000000-0000-4000-8000-00000000000${n}.pdf`;
  const assignment = await Assignment.create({
    course: course._id,
    createdBy: teacher._id,
    title: "A",
    dueDate: new Date(),
    totalMarks: 10,
    resultSheetUrl: await stored(name(1)),
  });
  await Submission.create({
    assignment: assignment._id,
    student: student._id,
    fileUrl: await stored(name(2)),
    evaluatedFileUrl: await stored(name(3)),
  });
  await Submission.create({
    assignment: assignment._id,
    student: classmate._id,
    textContent: "mine",
  });
  for (const user of [student, classmate]) {
    await QuizAttempt.collection.insertOne({
      quiz: new mongoose.Types.ObjectId(),
      student: user._id,
    });
    await model("ChatSession").collection.insertOne({ user: user._id, title: "Chat" });
    await model("SearchHistory").collection.insertOne({ user: user._id, query: "trees" });
    for (const own of [
      "LearningEvent",
      "TopicMastery",
      "EventRegistration",
      "EventMark",
      "Feedback",
    ]) {
      await model(own).collection.insertOne({
        student: user._id,
        event: new mongoose.Types.ObjectId(),
        course: course._id,
        topicId: "t",
        createdAt: new Date(),
      });
    }
  }
  assert.ok(
    (await findText(student.name)).includes("Notification"),
    "others were told about the student",
  );
  const otherNotifications = await model("Notification").countDocuments({
    recipient: classmate._id,
    message: { $not: /Unmistakable/ },
  });

  assert.equal((await as(admin).delete(`/api/admin/users/${student._id}`)).body.filesNotDeleted, 0);

  assert.deepEqual(await findText(student._id), []);
  assert.deepEqual(await findText(student.name), []);
  assert.deepEqual(await findText(student.email), []);
  assert.equal(files(), filesOfOthers);
  assert.equal((await Assignment.findById(assignment._id)).resultSheetUrl, "");

  for (const place of [
    "Enrollment",
    "Submission",
    "QuizAttempt",
    "ChatSession",
    "LearningEvent",
    "Feedback",
    "EventMark",
  ]) {
    assert.equal(await model(place).countDocuments(), 1, `${place} of the classmate`);
  }
  assert.equal(
    await model("Notification").countDocuments({ recipient: classmate._id }),
    otherNotifications,
  );
  const after = await model("Discussion").findById(thread._id).lean();
  assert.deepEqual(
    after.replies.map((r) => r.content),
    [`by ${classmate.name}`],
  );
  assert.equal(
    (await as(teacher).get(`/api/enrollments/course/${course._id}/students`)).status,
    200,
  );
  assert.equal((await as(classmate).get(`/api/discussions/${thread._id}`)).status, 200);
});

test("courses of a deleted teacher go to a co-teacher, or else to the administrator", async () => {
  const [admin, leaving, colleague, student] = await Promise.all(
    ["admin", "teacher", "teacher", "student"].map((r) => createUser(r)),
  );
  const shared = await createCourse(leaving, { coTeachers: [colleague._id] });
  const alone = await createCourse(leaving);
  const joined = await createCourse(colleague, { coTeachers: [leaving._id] });
  await enroll(student, shared);
  const materials = {};
  for (const course of [shared, alone, joined]) {
    materials[course._id] = await createMaterial(course, leaving, "A tree has nodes and edges.");
  }
  const quiz = await Quiz.create({
    course: joined._id,
    createdBy: leaving._id,
    title: "Q",
    questions: [],
  });
  const notice = await ok(
    as(leaving).post("/api/announcements", {
      courseId: shared._id,
      title: "Exam",
      content: "On Sunday",
    }),
  );
  const event = await model("Event").create({
    title: "Viva",
    type: "central_viva",
    eventDate: new Date(),
    createdBy: leaving._id,
    courses: [{ course: shared._id, teacher: leaving._id }],
  });

  assert.equal((await as(admin).delete(`/api/admin/users/${leaving._id}`)).status, 200);

  const ownerOf = async (course) => String((await Course.findById(course._id)).createdBy);
  assert.equal(await ownerOf(shared), String(colleague._id));
  assert.equal(await ownerOf(alone), String(admin._id));
  assert.deepEqual((await Course.findById(shared._id)).coTeachers.length, 0);
  assert.deepEqual((await Course.findById(joined._id)).coTeachers.length, 0);
  const uploader = async (course) =>
    String((await Material.findById(materials[course._id]._id)).uploadedBy);
  assert.equal(await uploader(shared), String(colleague._id));
  assert.equal(await uploader(alone), String(admin._id));
  assert.equal(await uploader(joined), String(colleague._id));
  assert.equal(String((await Quiz.findById(quiz._id)).createdBy), String(colleague._id));

  assert.equal((await as(colleague).get(`/api/events/${event._id}`)).status, 200);
  assert.equal((await as(student).get(`/api/announcements/${notice._id}`)).body.title, "Exam");
  assert.deepEqual(await findText(leaving.email), []);
});

test("what older versions left behind of deleted accounts can be found and removed", async () => {
  const admin = await createUser("admin");
  const teacher = await createUser("teacher");
  const student = await createUser("student");
  const course = await createCourse(teacher);
  await enroll(student, course);
  assert.deepEqual(await findDeletedPeople(), []);

  await User.deleteOne({ _id: student._id });
  await User.deleteOne({ _id: teacher._id });
  const found = await findDeletedPeople();
  assert.deepEqual(found.map(String).sort(), [String(student._id), String(teacher._id)].sort());
  for (const id of found) await erasePerson(id, admin._id);
  assert.deepEqual(await findDeletedPeople(), []);
  assert.equal(String((await Course.findById(course._id)).createdBy), String(admin._id));
});

test("deleting a notice, a discussion or a reply deletes the attached files", async () => {
  const teacher = await createUser("teacher");
  const course = await createCourse(teacher);
  const start = files();
  const fields = { courseId: course._id, title: "T", content: "C" };

  const notice = await ok(upload(teacher, "post", "/api/announcements", "attachments", fields));
  const thread = await ok(upload(teacher, "post", "/api/discussions", "attachments", fields));
  const url = `/api/discussions/${thread._id}`;
  const withReply = await ok(
    upload(teacher, "post", `${url}/replies`, "attachments", { content: "R" }),
  );
  await ok(upload(teacher, "post", `${url}/replies`, "attachments", { content: "R2" }));
  assert.equal(files(), start + 4);

  await ok(as(teacher).delete(`${url}/replies/${withReply.replies[0]._id}`));
  assert.equal(files(), start + 3);
  await ok(as(teacher).delete(url));
  assert.equal(files(), start + 1);
  await ok(
    as(teacher).put(`/api/announcements/${notice._id}`, {
      removeAttachments: notice.attachments[0].fileUrl,
    }),
  );
  assert.equal(files(), start, "removed while editing");
  await ok(as(teacher).delete(`/api/announcements/${notice._id}`));
});
