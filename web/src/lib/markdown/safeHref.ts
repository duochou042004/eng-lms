const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** The normalised URL when it is an absolute `http:`, `https:` or `mailto:` URL, else `null` (rendered as plain text). */
export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url)
    return SAFE_PROTOCOLS.has(parsed.protocol) ? parsed.href : null
  } catch {
    return null
  }
}
