// Mirrors the database rules in supabase/siena (alphabet, normalization, alias format).
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const CODE_RE = /^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{12}$/;
const ALIAS_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function normalizeCode(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function looksLikeCode(input: string): boolean {
  return CODE_RE.test(normalizeCode(input));
}

/** "ABCDEFGHJKMN" -> "ABCD-EFGH-JKMN" (anything else is returned unchanged). */
export function formatCode(code: string): string {
  const n = normalizeCode(code);
  return n.length === 12 ? `${n.slice(0, 4)}-${n.slice(4, 8)}-${n.slice(8)}` : code;
}

/** What to send to the API: a code is normalized, a friendly name is lowercased. */
export function cleanLookup(input: string): string {
  const trimmed = input.trim();
  return looksLikeCode(trimmed) ? normalizeCode(trimmed) : trimmed.toLowerCase();
}

export function validateAlias(input: string): string | null {
  const alias = input.trim().toLowerCase();
  if (!alias) return null; // clearing is allowed
  if (alias.length < 3 || alias.length > 40 || !ALIAS_RE.test(alias)) {
    return "Use 3–40 lowercase letters, numbers, and single hyphens (for example: siena-trivia).";
  }
  if (looksLikeCode(alias)) return "Pick a friendly name that does not look like a game code.";
  return null;
}
