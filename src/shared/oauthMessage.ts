export function isOAuthSuccessMessage(
  event: { origin: string; source: unknown; data: unknown },
  expectedOrigin: string,
  popup: unknown,
): event is typeof event & { data: { type: "OAUTH_AUTH_SUCCESS"; handoff: string; destination: "/admin" | "/dashboard" } } {
  if (!popup || event.source !== popup || event.origin !== expectedOrigin) return false;
  const data = event.data as Record<string, unknown> | null;
  return Boolean(
    data && typeof data === "object" &&
    data.type === "OAUTH_AUTH_SUCCESS" &&
    typeof data.handoff === "string" && data.handoff.length > 0 &&
    (data.destination === "/admin" || data.destination === "/dashboard")
  );
}
