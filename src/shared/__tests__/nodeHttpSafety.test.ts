import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { PassThrough } from "node:stream";
import type { IncomingMessage } from "node:http";
import { readRequestBody, RequestBodyTooLargeError, resolveStaticFilePath } from "../../nodeHttpSafety";

test("static files stay inside their directory on Windows and POSIX", () => {
  for (const [paths, root] of [[path.win32, "C:\\app\\dist\\client"], [path.posix, "/app/dist/client"]] as const) {
    assert.equal(resolveStaticFilePath(root, "/assets/app.js", paths), paths.resolve(root, "assets/app.js"));
    for (const input of ["/", "../client-private/secret.txt", "../../secret.txt"]) {
      assert.equal(resolveStaticFilePath(root, input, paths), null);
    }
  }
  // A URL pathname can contain an absolute Windows drive path. The old string
  // prefix check incorrectly accepted this sibling of the public directory.
  const pathname = new URL("https://example.test/C:/app/dist/client-private/secret.txt").pathname;
  assert.equal(resolveStaticFilePath("C:\\app\\dist\\client", pathname, path.win32), null);
  assert.equal(resolveStaticFilePath("C:\\app\\dist\\client", "/D:/secret.txt", path.win32), null);
});

function request(headers: Record<string, string> = {}) {
  return Object.assign(new PassThrough(), { headers }) as unknown as IncomingMessage;
}

test("body reader accepts a body exactly at the limit", async () => {
  const req = request();
  const body = readRequestBody(req, 4);
  req.push(Buffer.from("ab"));
  req.push(Buffer.from("cd"));
  req.push(null);
  assert.equal((await body).toString(), "abcd");
});

test("oversized declared and chunked bodies are rejected without further buffering", async () => {
  const declared = request({ "content-length": "5" });
  await assert.rejects(readRequestBody(declared, 4), RequestBodyTooLargeError);
  assert.equal(declared.isPaused(), true);
  declared.destroy();

  const chunked = request();
  const rejected = assert.rejects(readRequestBody(chunked, 4), RequestBodyTooLargeError);
  chunked.push(Buffer.from("abc"));
  chunked.push(Buffer.from("de"));
  await rejected;
  assert.equal(chunked.isPaused(), true);
  chunked.destroy();
});

test("aborted bodies reject instead of leaving a pending request", async () => {
  const req = request();
  const rejected = assert.rejects(readRequestBody(req, 4), /before completion/);
  req.destroy();
  await rejected;
});
