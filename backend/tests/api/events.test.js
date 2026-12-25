// SPDX-License-Identifier: MIT
/** Academic events such as a central viva: registration, marks and result sheets. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { as, createCourse, createUser, sentEmails, waitUntil } from "./setup.js";

const DAY = 24 * 60 * 60 * 1000;
let creator, examiner, otherTeacher, student, second, unregistered, networks, databases;

before(async () => {
  [creator, examiner, otherTeacher, student, second, unregistered] = await Promise.all(
    ["teacher", "teacher", "teacher", "student", "student", "student"].map((role) =>
      createUser(role),
    ),
  );
  networks = await createCourse(creator);
  databases = await createCourse(examiner);
});

const fields = (extra = {}) => ({
  title: "Central Viva",
  type: "central_viva",
  eventDate: new Date(Date.now() + DAY),
  courses: [
    { course: networks._id, teacher: creator._id },
    { course: databases._id, teacher: examiner._id },
  ],
  ...extra,
});
const createEvent = async (extra) => (await as(creator).post("/api/events", fields(extra))).body;
const register = (user, registrationCode) =>
  as(user).post("/api/events/register", { registrationCode });

test("only a complete event is created, and its examiners are told", async () => {
  assert.equal((await as(student).post("/api/events", fields())).status, 403);
  for (const extra of [
    { title: "" },
    { courses: [] },
    { courses: [{ course: networks._id }] },
    { type: "party" },
  ]) {
    assert.equal(
      (await as(creator).post("/api/events", fields(extra))).status,
      400,
      JSON.stringify(extra),
    );
  }
  const event = await createEvent();
  assert.match(event.registrationCode, /^[0-9A-F]{8}$/);
  await waitUntil(() =>
    sentEmails.some((mail) => mail.to === examiner.email && /Central Viva/.test(mail.subject)),
  );
  assert.ok(!sentEmails.some((mail) => mail.to === creator.email), "the creator needs no message");
});

test("an event is visible to its teachers and changed by its creator", async () => {
  const { _id } = await createEvent();
  const url = `/api/events/${_id}`;
  const statuses = async (method, body) =>
    Promise.all(
      [creator, examiner, otherTeacher, student].map(
        async (u) => (await as(u)[method](url, body)).status,
      ),
    );
  assert.deepEqual(await statuses("get"), [200, 200, 403, 403]);
  assert.deepEqual(await statuses("put", { venue: "Room 1" }), [200, 403, 403, 403]);
  assert.equal((await as(examiner).get(url)).body.event.venue, "Room 1");
  const listed = async (user) =>
    (await as(user).get("/api/events")).body.some((e) => e._id === _id);
  assert.deepEqual([await listed(examiner), await listed(otherTeacher)], [true, false]);
  assert.equal((await as(examiner).delete(url)).status, 403);
  assert.equal((await as(creator).delete(url)).status, 200);
  assert.equal((await as(creator).get(url)).status, 404);
});

test("students register with the code, once, before the event", async () => {
  const event = await createEvent();
  assert.equal((await register(student)).status, 400);
  assert.equal((await register(student, "WRONG")).status, 404);
  assert.equal((await register(student, ` ${event.registrationCode.toLowerCase()} `)).status, 201);
  assert.equal((await register(student, event.registrationCode)).status, 400);
  assert.ok(
    (await as(student).get("/api/events/my-registrations")).body.some(
      (r) => r.event._id === event._id,
    ),
  );

  const past = await createEvent({ eventDate: new Date(Date.now() - DAY) });
  const late = await register(student, past.registrationCode);
  assert.equal(late.status, 400);
  assert.match(late.body.message, /closed/);
});

test("examiners mark their own course, and the creator gets the result sheets", async () => {
  const event = await createEvent({ title: "Viva 2026" });
  const url = `/api/events/${event._id}`;
  assert.equal(
    (await as(creator).get(`${url}/detailed-result`)).status,
    400,
    "nobody has registered",
  );
  await register(student, event.registrationCode);
  await register(second, event.registrationCode);

  const mark = (user, course, value, who = student) =>
    as(user).post(`${url}/marks`, {
      marks: [{ studentId: who._id, courseId: course._id, mark: value }],
    });
  assert.equal((await mark(creator, networks, 80)).status, 400, "not before the event");
  await as(creator).put(url, { eventDate: new Date(Date.now() - DAY) });

  assert.equal((await mark(otherTeacher, networks, 80)).status, 403);
  assert.equal((await mark(examiner, networks, 80)).status, 403, "another examiner's course");
  for (const value of [101, -1, null, "abc"]) {
    assert.equal((await mark(creator, networks, value)).status, 400, String(value));
  }
  assert.equal((await mark(creator, networks, 50, unregistered)).status, 400, "not registered");
  assert.equal((await as(creator).post(`${url}/marks`, { marks: [] })).status, 400);

  assert.equal((await mark(creator, networks, 60)).status, 200);
  assert.equal((await mark(creator, networks, 80)).status, 200, "a mark can be corrected");
  assert.equal((await mark(examiner, databases, 71)).status, 200);
  assert.equal((await as(creator).get(`${url}/marks`)).body.length, 2);
  assert.deepEqual(
    (await as(examiner).get(`${url}/marks`)).body.map((m) => m.mark),
    [71],
  );
  assert.equal((await as(otherTeacher).get(`${url}/marks`)).status, 403);

  assert.equal((await as(examiner).get(`${url}/detailed-result`)).status, 403);
  const csv = await as(creator).get(`${url}/detailed-result`);
  assert.match(csv.headers["content-type"], /text\/csv/);
  assert.match(csv.text, new RegExp(`"${student.email}","80","71","75.50"`));
  assert.match(csv.text, new RegExp(`"${second.email}","","",""`));

  assert.equal((await as(examiner).get(`${url}/result-sheet-pdf`)).status, 403);
  const pdf = await as(creator).get(`${url}/result-sheet-pdf`);
  assert.equal(pdf.headers["content-type"], "application/pdf");
  assert.match(pdf.body.toString("latin1"), /^%PDF/);
});
