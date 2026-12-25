// SPDX-License-Identifier: MIT
/** Courses, enrolment and co-teacher invitations. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import {
  as,
  Course,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  Enrollment,
  sentEmails,
} from "./setup.js";

let admin, teacher, coTeacher, otherTeacher, student;

before(async () => {
  [admin, teacher, coTeacher, otherTeacher, student] = await Promise.all(
    ["admin", "teacher", "teacher", "teacher", "student"].map((role) => createUser(role)),
  );
});

test("a teacher creates, edits and deletes a course", async () => {
  const fields = {
    courseNo: "CSE-3200",
    courseTitle: "System Project",
    department: "CSE",
    semester: "3-2",
  };
  assert.equal((await as(student).post("/api/courses", fields)).status, 403);
  assert.equal((await as(teacher).post("/api/courses", { courseNo: "CSE-1" })).status, 400);

  const created = await as(teacher).post("/api/courses", fields);
  assert.equal(created.status, 201);
  assert.match(created.body.courseCode, /^[0-9A-F]{8}$/);
  assert.equal(created.body.createdBy._id, String(teacher._id));
  assert.equal(
    (await as(otherTeacher).post("/api/courses", fields)).status,
    400,
    "course numbers are unique",
  );

  const url = `/api/courses/${created.body._id}`;
  assert.equal((await as(otherTeacher).put(url, { courseTitle: "Mine" })).status, 403);
  const updated = await as(teacher).put(url, { courseTitle: "Project", description: "" });
  assert.equal(updated.body.courseTitle, "Project");
  assert.equal(updated.body.department, "CSE", "fields that aren't sent stay the same");

  assert.equal((await as(otherTeacher).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal((await as(teacher).get(url)).status, 404);
  assert.equal((await as(teacher).delete(url)).status, 404);
  assert.equal((await as(teacher).put(url, {})).status, 404);
});

test("a course that still has materials can't be deleted", async () => {
  const course = await createCourse(teacher);
  await createMaterial(course, teacher, "Notes");
  const res = await as(teacher).delete(`/api/courses/${course._id}`);
  assert.equal(res.status, 400);
  assert.match(res.body.message, /1 material/);
  assert.ok(await Course.exists({ _id: course._id }));
});

test("the course list can be searched, filtered and paged", async () => {
  const owner = await createUser("teacher");
  await createCourse(owner, {
    courseNo: "EEE-1",
    courseTitle: "Circuits",
    department: "EEE",
    semester: "1-1",
  });
  await createCourse(owner, {
    courseNo: "EEE-2",
    courseTitle: "Signals",
    department: "EEE",
    semester: "2-1",
  });
  await createCourse(owner, {
    courseNo: "ME-1",
    courseTitle: "Heat",
    department: "ME",
    semester: "1-1",
  });
  const numbers = async (user, query) =>
    (await as(user).get(`/api/courses?sort=courseNo&${query}`)).body.data.map((c) => c.courseNo);

  assert.deepEqual(await numbers(student, "search=circ"), ["EEE-1"]);
  assert.deepEqual(await numbers(student, "department=EEE&semester=2-1"), ["EEE-2"]);
  assert.deepEqual(
    await numbers(owner, ""),
    ["EEE-1", "EEE-2", "ME-1"],
    "teachers see their own courses",
  );
  assert.deepEqual(await numbers(otherTeacher, "search=circ"), []);

  const page = (await as(owner).get("/api/courses?sort=courseNo&limit=2&page=2")).body;
  assert.deepEqual(
    page.data.map((c) => c.courseNo),
    ["ME-1"],
  );
  assert.deepEqual(page.pagination, { page: 2, limit: 2, total: 3, pages: 2 });

  const departments = (await as(student).get("/api/courses/meta/departments")).body;
  assert.ok(departments.includes("EEE") && departments.includes("ME") && !departments.includes(""));
});

test("a new course code replaces the old one", async () => {
  const course = await createCourse(teacher);
  const url = `/api/courses/${course._id}/regenerate-code`;
  assert.equal((await as(otherTeacher).post(url)).status, 403);
  const { courseCode } = (await as(teacher).post(url)).body;
  assert.notEqual(courseCode, course.courseCode);
  assert.equal(
    (await as(student).post("/api/enrollments/enroll", { courseCode: course.courseCode })).status,
    404,
  );
  assert.equal((await as(student).post("/api/enrollments/enroll", { courseCode })).status, 201);
});

test("a student joins once, leaves, and can come back", async () => {
  const joiner = await createUser();
  const course = await createCourse(teacher);
  const join = (body) => as(joiner).post("/api/enrollments/enroll", body);
  const mine = async (query = "") =>
    (await as(joiner).get(`/api/enrollments/my-courses${query}`)).body;

  assert.equal((await join({})).status, 400);
  assert.equal(
    (await as(teacher).post("/api/enrollments/enroll", { courseCode: course.courseCode })).status,
    403,
  );
  assert.equal((await join({ courseCode: ` ${course.courseCode.toLowerCase()} ` })).status, 201);
  assert.equal((await join({ courseCode: course.courseCode })).status, 400);
  assert.deepEqual(
    (await mine()).map((c) => c._id),
    [String(course._id)],
  );
  assert.deepEqual(await mine("?search=nothing-like-this"), []);

  const leave = () => as(joiner).post(`/api/enrollments/unenroll/${course._id}`);
  assert.equal((await leave()).status, 200);
  assert.equal((await leave()).status, 404);
  assert.deepEqual(await mine(), []);
  assert.equal((await join({ courseCode: course.courseCode })).status, 200);
  assert.equal(await Enrollment.countDocuments({ student: joiner._id }), 1);
});

test("teachers see and remove the students of their own courses", async () => {
  const course = await createCourse(teacher, { coTeachers: [coTeacher._id] });
  const member = await createUser("student", { name: "Zara (Section A)" });
  await enroll(member, course);
  const url = `/api/enrollments/course/${course._id}/students`;

  assert.equal((await as(student).get(url)).status, 403);
  assert.equal((await as(otherTeacher).get(url)).status, 403);
  for (const user of [teacher, coTeacher, admin]) {
    const { body } = await as(user).get(url);
    assert.deepEqual(
      body.students.map((s) => s.email),
      [member.email],
    );
    assert.deepEqual(
      body.teachers.map((t) => t.isOwner),
      [true, false],
    );
  }
  assert.equal(
    (await as(teacher).get(`${url}?search=${encodeURIComponent("(section")}`)).body.totalStudents,
    1,
  );
  assert.equal((await as(teacher).get(`${url}?search=nobody`)).body.totalStudents, 0);

  const remove = (user) =>
    as(user).delete(`/api/enrollments/course/${course._id}/student/${member._id}`);
  assert.equal((await remove(otherTeacher)).status, 403);
  assert.equal((await remove(teacher)).status, 200);
  assert.equal((await remove(teacher)).status, 404);
  assert.equal((await as(member).get(`/api/announcements/course/${course._id}`)).status, 403);
});

test("a co-teacher gets access by accepting an invitation", async () => {
  const course = await createCourse(teacher);
  const invited = await createUser("teacher");
  const invite = (user, toTeacherId = String(invited._id)) =>
    as(user).post("/api/course-invitations", {
      courseId: course._id,
      toTeacherId,
      message: "Join me",
    });

  assert.equal((await as(teacher).post("/api/course-invitations", {})).status, 400);
  assert.equal((await invite(otherTeacher)).status, 403);
  assert.equal((await invite(teacher, String(teacher._id))).status, 400);
  assert.equal((await invite(teacher, String(student._id))).status, 404);
  assert.equal((await invite(teacher)).status, 201);
  assert.equal((await invite(teacher)).status, 400, "already pending");
  assert.ok(sentEmails.some((mail) => mail.to === invited.email));
  assert.equal((await as(teacher).get("/api/course-invitations/sent")).body.length, 1);

  const [{ _id }] = (await as(invited).get("/api/course-invitations/received")).body;
  const respond = (user, status) =>
    as(user).put(`/api/course-invitations/${_id}/respond`, { status });
  assert.equal((await respond(invited, "maybe")).status, 400);
  assert.equal((await respond(otherTeacher, "accepted")).status, 403);

  assert.equal((await respond(invited, "declined")).status, 200);
  assert.equal(
    (await as(invited).get(`/api/enrollments/course/${course._id}/students`)).status,
    403,
  );
  assert.equal((await respond(invited, "accepted")).status, 400, "already answered");

  assert.equal((await invite(teacher)).status, 201, "a declined teacher can be asked again");
  assert.equal((await respond(invited, "accepted")).status, 200);
  assert.equal(
    (await as(invited).get(`/api/enrollments/course/${course._id}/students`)).status,
    200,
  );
  assert.equal((await invite(teacher)).status, 400, "already a co-teacher");

  const titles = (await as(teacher).get("/api/notifications")).body.data.map((n) => n.title);
  assert.ok(titles.includes("Invitation accepted") && titles.includes("Invitation declined"));
  const teachers = (await as(teacher).get("/api/course-invitations/teachers")).body.map(
    (t) => t._id,
  );
  assert.ok(teachers.includes(String(invited._id)) && !teachers.includes(String(teacher._id)));
});
