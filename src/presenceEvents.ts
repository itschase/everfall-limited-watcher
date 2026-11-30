import type { StoreCheckTiming } from "./shared/storeMonitoring";

export const PRESENCE_GATEWAY_NAME = "everfall-bot-presence";

interface PresenceStub {
  fetch(request: Request): Promise<Response>;
}

interface PresenceBinding {
  RICH_PRESENCE_GATEWAY?: {
    idFromName(name: string): unknown;
    get(id: unknown): PresenceStub;
  };
}

export function getPresenceGateway(env: PresenceBinding): PresenceStub | null {
  const namespace = env.RICH_PRESENCE_GATEWAY;
  return namespace?.get(namespace.idFromName(PRESENCE_GATEWAY_NAME)) ?? null;
}

export interface SavedStoreMonitoring {
  timing: StoreCheckTiming | null;
  unavailableSince: number | null;
}

export async function readSavedStoreMonitoring(env: PresenceBinding): Promise<SavedStoreMonitoring | null> {
  try {
    const response = await getPresenceGateway(env)?.fetch(new Request("https://presence.internal/monitoring", {
      signal: AbortSignal.timeout(2_000),
    }));
    if (response?.ok) return await response.json() as SavedStoreMonitoring;
    await response?.body?.cancel();
  } catch {
    // The live API and website can still render an outage without saved timing.
  }
  return null;
}

// Private Durable Object binding only. A status refresh must never turn a
// successfully recorded check into a failed store-check response.
export async function refreshPresenceAfterCheck(env: any): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const stub = getPresenceGateway(env);
    if (!stub) return;
    const response = await stub.fetch(new Request("https://presence.internal/sync", { method: "POST", signal: controller.signal }));
    if (!response.ok) console.warn("Rich Presence refresh was not accepted.");
    await response.body?.cancel();
  } catch {
    console.warn("Rich Presence refresh unavailable; periodic refresh will retry.");
  } finally {
    clearTimeout(timer);
  }
}
