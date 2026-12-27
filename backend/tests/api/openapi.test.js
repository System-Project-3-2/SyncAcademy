// SPDX-License-Identifier: MIT
/** docs/openapi.json must list exactly the routes that exist, and who may use them. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { api, app, as, createCourse, createUser } from "./setup.js";

const document = JSON.parse(
  fs.readFileSync(new URL("../../../docs/openapi.json", import.meta.url), "utf8"),
);
const operations = Object.entries(document.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => ({
    name: `${method.toUpperCase()} ${path}`,
    method,
    path,
    // Apart from the course, no such record exists
    url: path.replace(/\{\w+\}/g, "000000000000000000000000"),
    isPublic: operation.security?.length === 0,
    roles: operation["x-roles"],
    operation,
  })),
);

/** "/api/auth" from the pattern that Express made of it. */
const mountPath = ({ regexp }) =>
  regexp.fast_slash ? "" : regexp.source.match(/^\^(.*?)\\\/\?/)[1].replaceAll("\\/", "/");

const routesOf = (stack, base = "") =>
  stack.flatMap((layer) => {
    if (layer.name === "router") return routesOf(layer.handle.stack, base + mountPath(layer));
    if (!layer.route) return [];
    const path = (base + layer.route.path).replace(/:(\w+)/g, "{$1}").replace(/(.)\/$/, "$1");
    return Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${path}`);
  });

const users = {};
let course;
before(async () => {
  for (const role of ["student", "teacher", "admin"]) users[role] = await createUser(role);
  course = await createCourse(users.teacher);
});

test("the document lists every route, and no others", () => {
  const routes = routesOf(app._router.stack);
  assert.ok(routes.length > 100);
  assert.deepEqual(operations.map(({ name }) => name).sort(), routes.sort());
});

test("only public operations work without signing in", async () => {
  for (const { name, method, url, isPublic } of operations) {
    const { status } = await api[method](url);
    assert.equal(status !== 401, isPublic, `${name} answered ${status}`);
  }
});

test("x-roles names exactly the roles that are let in", async () => {
  for (const { name, method, path, isPublic, roles } of operations) {
    if (isPublic) continue;
    for (const [role, user] of Object.entries(users)) {
      const address = path
        .replace("{courseId}", course._id)
        .replace("{userId}", user._id)
        .replace(/\{\w+\}/g, "0".repeat(24));
      const { status, body } = await as(user)[method](address);
      const isRefused = status === 403 && body.message === "Access denied";
      assert.equal(!isRefused, !roles || roles.includes(role), `${name} as ${role}: ${status}`);
    }
  }
});

test("every reference in the document leads somewhere", () => {
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.$ref) {
      const target = value.$ref
        .slice(2)
        .split("/")
        .reduce((node, key) => node?.[key], document);
      assert.ok(target, value.$ref);
    }
    Object.values(value).forEach(visit);
  };
  visit(document);
  for (const { name, path, operation } of operations) {
    const inPath = (operation.parameters || []).filter((p) => p.in === "path").map((p) => p.name);
    assert.deepEqual(
      inPath,
      [...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]),
      name,
    );
    assert.ok(operation.summary && operation.tags.length, name);
  }
});
