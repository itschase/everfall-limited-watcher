/** Browser provenance checks for cookie-authenticated mutations. */
export function isSameOriginMutation(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && !["same-origin", "same-site", "none"].includes(site)) return false;

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const provenance = origin ?? referer;
  if (provenance !== null) {
    try {
      return new URL(provenance).origin === new URL(request.url).origin;
    } catch {
      return false;
    }
  }

  // Sibling sites are not trusted merely because they share a registrable domain.
  // Preserve non-browser clients which do not send browser provenance headers.
  return site !== "same-site";
}
