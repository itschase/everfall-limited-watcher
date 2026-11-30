// Node wrapper only. Do not import this module from Worker code.
import path from "node:path";
import type { IncomingMessage } from "node:http";

// The image API accepts 25 MiB; leave room for request framing.
export const MAX_NODE_REQUEST_BODY_BYTES = 26 * 1024 * 1024;

export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("Request body exceeds the server limit.");
  }
}

export function resolveStaticFilePath(
  root: string,
  urlPath: string,
  paths: Pick<typeof path, "resolve" | "relative" | "isAbsolute" | "sep"> = path,
): string | null {
  const cleanPath = urlPath.split("?")[0].replace(/^\/+/, "");
  if (!cleanPath) return null;
  const candidate = paths.resolve(root, cleanPath);
  const relative = paths.relative(root, candidate);
  if (!relative || relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)) {
    return null;
  }
  return candidate;
}

export function readRequestBody(
  req: IncomingMessage,
  maxBytes = MAX_NODE_REQUEST_BODY_BYTES,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let length = 0;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      // Leave the error listener attached until the request closes. Pausing an
      // oversized request lets the caller send 413 before closing the connection.
      req.pause();
      reject(error);
    };
    const declaredLength = req.headers["content-length"];
    if (declaredLength && Number(declaredLength) > maxBytes) {
      req.on("error", () => {});
      fail(new RequestBodyTooLargeError());
      return;
    }
    req.on("data", (chunk: Buffer) => {
      if (settled) return;
      length += chunk.length;
      if (length > maxBytes) {
        fail(new RequestBodyTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks, length));
    });
    req.on("error", fail);
    req.on("close", () => {
      if (!settled) fail(new Error("Request body ended before completion."));
    });
  });
}
