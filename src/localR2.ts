export function createMemoryR2(kv: KVNamespace) {
  const prefix = "__r2__:";
  const locks = new Map<string, Promise<unknown>>();
  return {
    async head(key: string) {
      const res = await kv.getWithMetadata<{
        contentType?: string;
        size?: number;
        uploadedAt?: number;
        etag?: string;
        customMetadata?: Record<string, string>;
      }>(prefix + key, "arrayBuffer");
      if (!res.value) return null;
      const uploaded = res.metadata?.uploadedAt
        ? new Date(res.metadata.uploadedAt)
        : new Date();
      return {
        key,
        size: res.value.byteLength,
        etag:
          res.metadata?.etag ||
          `dev-${res.value.byteLength}-${uploaded.getTime()}`,
        httpEtag: `"${res.metadata?.etag || `dev-${res.value.byteLength}-${uploaded.getTime()}`}"`,
        uploaded,
        customMetadata: res.metadata?.customMetadata,
        httpMetadata: {
          contentType: res.metadata?.contentType || "image/webp",
        },
      };
    },
    async get(key: string) {
      const res = await kv.getWithMetadata<{
        contentType?: string;
        uploadedAt?: number;
        etag?: string;
        customMetadata?: Record<string, string>;
      }>(prefix + key, "arrayBuffer");
      if (!res.value) return null;
      const bytes = new Uint8Array(res.value);
      const uploaded = res.metadata?.uploadedAt
        ? new Date(res.metadata.uploadedAt)
        : new Date();
      return {
        key,
        size: bytes.byteLength,
        etag:
          res.metadata?.etag || `dev-${bytes.byteLength}-${uploaded.getTime()}`,
        httpEtag: `"${res.metadata?.etag || `dev-${bytes.byteLength}-${uploaded.getTime()}`}"`,
        uploaded,
        customMetadata: res.metadata?.customMetadata,
        httpMetadata: {
          contentType: res.metadata?.contentType || "image/webp",
        },
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        async arrayBuffer() {
          return bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          );
        },
      };
    },
    async put(
      key: string,
      value: ArrayBuffer | ArrayBufferView | string | ReadableStream,
      options?: R2PutOptions,
    ) {
      let buf: ArrayBuffer;
      if (typeof value === "string") {
        buf = new TextEncoder().encode(value).buffer;
      } else if (value instanceof ArrayBuffer) {
        buf = value;
      } else if (ArrayBuffer.isView(value)) {
        buf = value.buffer.slice(
          value.byteOffset,
          value.byteOffset + value.byteLength,
        ) as ArrayBuffer;
      } else {
        buf = await new Response(value).arrayBuffer();
      }
      const previous = locks.get(key) || Promise.resolve();
      const operation = previous
        .catch(() => {})
        .then(async () => {
          const current = await kv.getWithMetadata<{
            uploadedAt?: number;
            etag?: string;
          }>(prefix + key, "arrayBuffer");
          const currentEtag = current.value
            ? current.metadata?.etag ||
              `dev-${current.value.byteLength}-${current.metadata?.uploadedAt}`
            : null;
          if (
            options?.onlyIf?.etagMatches &&
            currentEtag !== options.onlyIf.etagMatches
          )
            return null;
          if (options?.onlyIf?.etagDoesNotMatch === "*" && current.value)
            return null;
          if (
            options?.onlyIf?.etagDoesNotMatch &&
            currentEtag === options.onlyIf.etagDoesNotMatch
          )
            return null;
          const etag = crypto.randomUUID();
          const uploadedAt = Date.now();
          await kv.put(prefix + key, buf, {
            metadata: {
              contentType: options?.httpMetadata?.contentType || "image/webp",
              uploadedAt,
              etag,
              customMetadata: options?.customMetadata,
            },
          });
          return {
            key,
            size: buf.byteLength,
            etag,
            httpEtag: `"${etag}"`,
            uploaded: new Date(uploadedAt),
            httpMetadata: options?.httpMetadata,
            customMetadata: options?.customMetadata,
          };
        });
      locks.set(key, operation);
      try {
        return await operation;
      } finally {
        if (locks.get(key) === operation) locks.delete(key);
      }
    },
    async delete(key: string) {
      await kv.delete(prefix + key);
    },
  };
}
