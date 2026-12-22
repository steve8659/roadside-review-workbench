import {BlobNotFoundError, BlobPreconditionFailedError, get, head, put} from "@vercel/blob";
import {DatabaseSync} from "node:sqlite";

let sqlite;

function database() {
  if (!sqlite) {
    sqlite = new DatabaseSync(process.env.REVIEW_DB_PATH ?? "review-demo.sqlite");
    sqlite.exec(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL
      )
    `);
  }
  return sqlite;
}

const storagePath = (id) => `demo/workspace-${id}.json`;

export const store = process.env.VERCEL
  ? {
      async read(id) {
        const key = storagePath(id);
        try {
          // The write API compares the storage ETag returned by head().
          // Match metadata around the body read so those versions cannot diverge.
          for (let attempt = 0; attempt < 3; attempt += 1) {
            const before = await head(key);
            const item = await get(key, {access: "private", useCache: false});
            if (!item || item.statusCode !== 200) return null;
            const state = await new Response(item.stream).json();
            const after = await head(key);
            if (before.etag === after.etag) return {state, version: after.etag};
          }
          throw new Error("Workspace changed during its storage read");
        } catch (err) {
          if (err instanceof BlobNotFoundError) return null;
          throw err;
        }
      },
      async create(id, state) {
        await put(storagePath(id), JSON.stringify(state), {
          access: "private", contentType: "application/json", addRandomSuffix: false, ttlDays: 2,
        });
      },
      async save(id, version, state) {
        try {
          await put(storagePath(id), JSON.stringify(state), {
            access: "private", contentType: "application/json",
            addRandomSuffix: false, allowOverwrite: true, ifMatch: version, ttlDays: 2,
          });
          return true;
        } catch (err) {
          if (err instanceof BlobPreconditionFailedError) return false;
          throw err;
        }
      },
    }
  : {
      async read(id) {
        const row = database().prepare("SELECT revision, payload FROM workspaces WHERE id = ?").get(id);
        return row ? {version: row.revision, state: JSON.parse(row.payload)} : null;
      },
      async create(id, state) {
        database().prepare("INSERT INTO workspaces VALUES (?, ?, ?)").run(id, state.revision, JSON.stringify(state));
      },
      async save(id, version, state) {
        const stmt = database().prepare("UPDATE workspaces SET revision = ?, payload = ? WHERE id = ? AND revision = ?");
        return stmt.run(state.revision, JSON.stringify(state), id, version).changes === 1;
      },
    };
