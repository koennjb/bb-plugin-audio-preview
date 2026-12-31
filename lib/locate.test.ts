import assert from "node:assert/strict";
import { test } from "node:test";
import { locate, previewUrl, revealPath, type Lookups } from "./locate.ts";

const lookups: Lookups = {
  environment: async (id) => ({ hostId: `host-of-${id}`, path: `/work/${id}` }),
  threadEnvironmentId: async (threadId) => `env-of-${threadId}`,
  threadStorage: async (threadId) => ({
    hostId: "host-storage",
    storageRootPath: `/storage/${threadId}`,
  }),
  projectSources: async () => [
    { hostId: "host-a", path: "/a", isDefault: false },
    { hostId: "host-b", path: "/b", isDefault: true },
  ],
};

const source = {
  threadId: null,
  environmentId: null,
  projectId: null,
};

test("finds a workspace file in its environment", async () => {
  assert.deepEqual(
    await locate(
      "out/a.mp3",
      { ...source, kind: "workspace", environmentId: "env1" },
      lookups,
    ),
    { hostId: "host-of-env1", rootPath: "/work/env1", filePath: "out/a.mp3" },
  );
});

test("finds a project file in the default or the selected machine's folder", async () => {
  const project = { ...source, kind: "workspace" as const, projectId: "p" };
  assert.equal((await locate("a.mp3", project, lookups)).rootPath, "/b");
  assert.equal(
    (
      await locate(
        "a.mp3",
        { ...project, environmentId: "env1", experimental_hostId: "host-a" },
        lookups,
      )
    ).rootPath,
    "/a",
  );
});

test("reads an absolute path from the thread's machine", async () => {
  assert.deepEqual(
    await locate(
      "/tmp/out/a.mp3",
      { ...source, kind: "host", threadId: "t1" },
      lookups,
    ),
    { hostId: "host-of-env-of-t1", rootPath: "/tmp/out/", filePath: "a.mp3" },
  );
});

test("finds a thread storage file under the thread's storage root", async () => {
  assert.deepEqual(
    await locate(
      "a.mp3",
      { ...source, kind: "thread-storage", threadId: "t1" },
      lookups,
    ),
    { hostId: "host-storage", rootPath: "/storage/t1", filePath: "a.mp3" },
  );
});

test("encodes each path segment of the preview URL", () => {
  assert.equal(
    previewUrl("/api/x", "my takes/#1?.mp3"),
    "/api/x/my%20takes/%231%3F.mp3",
  );
});

test("reveals only files on the server's own Mac", () => {
  const file = { hostId: "h1", rootPath: "/work", filePath: "out/a.mp3" };
  assert.equal(revealPath(file, "h1", "darwin"), "/work/out/a.mp3");
  assert.equal(
    revealPath({ ...file, hostId: undefined }, "h1", "darwin"),
    "/work/out/a.mp3",
  );
  assert.equal(revealPath(file, "h2", "darwin"), null);
  assert.equal(revealPath(file, "h1", "linux"), null);
});
