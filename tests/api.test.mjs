import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {after, before, test} from "node:test";

let server;
let origin;
const path = "/api/workbench";

before(async () => {
  delete process.env.VERCEL;
  process.env.REVIEW_DB_PATH = ":memory:";
  const {default: handler} = await import("../api/workbench.js");
  server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function post(body, cookie = "", from = origin) {
  return fetch(origin + path, {method:"POST", headers:{Origin:from, Cookie:cookie, "Content-Type":"application/json"}, body:JSON.stringify(body)});
}

async function start() {
  const response = await post({type:"start"});
  assert.equal(response.status, 201);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  return cookie.split(";")[0];
}

async function read(cookie) {
  const answer = await fetch(origin + path, {headers:{Cookie:cookie}});
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("Cache-Control"), "no-store");
  return answer.json();
}

test("public preview and workspace storage are isolated", async () => {
  assert.equal((await read("")).active, false);
  const one = await start();
  const two = await start();
  const action = {type:"role", role:"senior", revision:0};
  assert.equal((await post(action, one)).status, 200);
  assert.equal((await read(one)).role, "senior");
  assert.equal((await read(two)).role, "intake");
});

test("concurrent review submissions record exactly one decision", async () => {
  const cookie = await start();
  const action = {type:"decide", caseId:"RR-1041", revision:0, result:"correct",
    reason:"The signed report supports one cited finding.", evidenceIds:["signed"]};
  const results = await Promise.all([post(action, cookie), post(action, cookie)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const row = (await read(cookie)).cases.find((c) => c.id === "RR-1041");
  assert.equal(row.audit.filter((entry) => entry.action === "Correction approved").length, 1);
});

test("mutations need a session and the same browser origin", async () => {
  const body = {type:"role",role:"senior",revision:0};
  assert.equal((await post(body)).status, 401);
  assert.equal((await post({type:"start"}, "", "https://example.invalid")).status, 403);
});
