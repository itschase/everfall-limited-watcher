const path = "/api/bot/discord-activity";
type RelayMethod = "GET" | "HEAD";

export async function authorizePresenceRelay(
  header: string | null,
  method: RelayMethod,
  env: { GATEWAY_TOKEN?: string; GATEWAY_TOKEN_PREVIOUS?: string; EF_PRESENCE_RELAY_KEY?: string; EF_PRESENCE_RELAY_PREVIOUS_KEY?: string; EF_PRESENCE_RELAY_LEGACY?: string; DISCORD_BOT_TOKEN?: string },
  now = Date.now(),
) {
  if (!header || header.length > 100) return false;
  const match = /^(PresenceRelayV2|PresenceRelay) (\d{10})\.([0-9a-f]{64})$/.exec(header);
  if (!match) return false;
  const [, scheme, issued, mac] = match;
  if (Math.abs(Math.floor(now / 1000) - Number(issued)) > 90) return false;
  const v2 = scheme === "PresenceRelayV2";
  const gatewayToken = env.GATEWAY_TOKEN?.trim();
  const secret = v2 ? gatewayToken || env.EF_PRESENCE_RELAY_KEY?.trim() :
    method === "GET" && !gatewayToken && env.EF_PRESENCE_RELAY_LEGACY !== "false" ? env.DISCORD_BOT_TOKEN?.trim() : undefined;
  if (!secret || (v2 && !/^[0-9a-f]{64}$/.test(secret))) return false;
  const encoder = new TextEncoder();
  const signature = Uint8Array.from(mac.match(/../g)!, byte => Number.parseInt(byte, 16));
  const previous = v2 ? env.GATEWAY_TOKEN_PREVIOUS?.trim() || env.EF_PRESENCE_RELAY_PREVIOUS_KEY?.trim() : undefined;
  const signed = encoder.encode(`ef-limited-presence:${v2 ? "v2" : "v1"}:${method}:${path}:${issued}`);
  for (const candidate of [secret, ...(previous && /^[0-9a-f]{64}$/.test(previous) ? [previous] : [])]) {
    try {
      const key = await crypto.subtle.importKey("raw", encoder.encode(candidate), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
      if (await crypto.subtle.verify("HMAC", key, signature, signed)) return true;
    } catch {
      return false;
    }
  }
  return false;
}
