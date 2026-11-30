export function databaseUnavailableReason(error: unknown): "quota" | "interrupted" | null {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("D1_ERROR") && /daily row (read|write) limit/i.test(message)) return "quota";
  if (message.includes("This promise was created by a request that has since ended")) return "interrupted";
  return null;
}
