const scope = "ef-limited-presence:v1:GET:/api/bot/discord-activity";

export async function authorizePresenceRelay(header: string | null, botToken: string | undefined, now = Date.now()) {
  if (!botToken || !header || header.length > 100) return false;
  const match = /^PresenceRelay (\d{10})\.([0-9a-f]{64})$/.exec(header);
  if (!match) return false;
  const [, issued, mac] = match;
  if (Math.abs(Math.floor(now / 1000) - Number(issued)) > 90) return false;
  const encoder = new TextEncoder();
  const signature = Uint8Array.from(mac.match(/../g)!, byte => Number.parseInt(byte, 16));
  try {
    const key = await crypto.subtle.importKey("raw", encoder.encode(botToken.trim()), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("HMAC", key, signature, encoder.encode(scope + ":" + issued));
  } catch {
    return false;
  }
}
