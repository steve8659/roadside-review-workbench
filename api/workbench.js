import {randomUUID} from "node:crypto";
import {store} from "../lib/storage.mjs";
import {WorkflowError, applyAction, createWorkspace, present} from "../lib/workflow.mjs";

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const COOKIE = "roadside_demo";
const MAX_BYTES = 4096;
const SESSION_SECONDS = 86400;

function respond(res, status, data) {
  res.statusCode = status;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(data));
}

function sessionId(req) {
  const item = (req.headers.cookie ?? "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return item && UUID.test(item) ? item : null;
}

async function readBody(req) {
  const contentType = req.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new WorkflowError(415, "Use JSON for workbench actions.");
  }
  if (Number(req.headers["content-length"]) > MAX_BYTES) {
    throw new WorkflowError(413, "This demo accepts short written responses only.");
  }
  try {
    if (req.body !== undefined) {
      if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BYTES) throw new WorkflowError(413, "This demo accepts short written responses only.");
      return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    }
    let length = 0;
    const chunks = [];
    for await (const bytes of req) {
      length += bytes.length;
      if (length > MAX_BYTES) throw new WorkflowError(413, "This demo accepts short written responses only.");
      chunks.push(bytes);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof WorkflowError) throw error;
    throw new WorkflowError(400, "The action could not be read.");
  }
}

export default async function handler(req, res) {
  const now = Date.now();
  const external = Boolean(process.env.VERCEL);
  const clientProtocol = external ? "https" : "http";
  const id = sessionId(req);
  try {
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return respond(res, 405, {message: "This route accepts GET and POST."});
    }
    if (req.method === "POST" && req.headers.origin !== `${clientProtocol}://${req.headers.host}`) {
      return respond(res, 403, {message: "Open the workbench directly to use its controls."});
    }
    const saved = id ? await store.read(id) : null;
    const active = saved && Date.parse(saved.state.expiresAt) > now;
    if (req.method === "GET") {
      return respond(res, 200, {...present(active ? saved.state : createWorkspace(now), now), active: Boolean(active)});
    }
    const input = await readBody(req);
    if (input?.type === "start") {
      if (active) return respond(res, 200, {...present(saved.state, now), active: true});
      const fresh = randomUUID();
      const state = createWorkspace(now);
      await store.create(fresh, state);
      res.setHeader("Set-Cookie", `${COOKIE}=${fresh}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${external ? "; Secure" : ""}`);
      return respond(res, 201, {...present(state, now), active: true});
    }
    if (!active) return respond(res, 401, {message: "Start a demo workspace before recording an action."});
    const next = applyAction(saved.state, input, now);
    if (!await store.save(id, saved.version, next)) {
      return respond(res, 409, {message: "The case changed. Review the latest details and try again."});
    }
    return respond(res, 200, {...present(next, now), active: true});
  } catch (error) {
    if (error instanceof WorkflowError) return respond(res, error.status, {message: error.message});
    console.error("workbench storage unavailable", {kind: error?.constructor?.name});
    return respond(res, 503, {message: "The demo workspace is temporarily unavailable. Refresh to see the last saved action."});
  }
}
