// Private Durable Object binding only. A status refresh must never turn a
// successfully recorded check into a failed store-check response.
export async function refreshPresenceAfterCheck(env: any): Promise<void> {
  const namespace = env.RICH_PRESENCE_GATEWAY;
  if (!namespace || typeof namespace.idFromName !== "function" || typeof namespace.get !== "function") return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const stub = namespace.get(namespace.idFromName("everfall-bot-presence"));
    const response = await stub.fetch(new Request("https://presence.internal/sync", { method: "POST", signal: controller.signal }));
    if (!response.ok) console.warn("Rich Presence refresh was not accepted.");
    await response.body?.cancel();
  } catch {
    console.warn("Rich Presence refresh unavailable; periodic refresh will retry.");
  } finally {
    clearTimeout(timer);
  }
}
