/**
 * Returns the link only if it is a path inside this app (like "/reports/12").
 * Anything else (other websites, "//host", "javascript:", spaces or control
 * characters) becomes "", so it is never shown as a clickable link.
 */
export function safeInternalPath(value) {
  if (typeof value !== "string") return "";
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "";
  for (const character of path) {
    if (character === " " || character.charCodeAt(0) < 32) return "";
  }
  return path;
}