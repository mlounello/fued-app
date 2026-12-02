import { describe, expect, it } from "vitest";

import { cleanLookup, formatCode, looksLikeCode, normalizeCode, validateAlias } from "@/lib/feud/codes";

describe("codes", () => {
  it("normalizes case, dashes, and spaces", () => {
    expect(normalizeCode(" abcd-efgh jkmn ")).toBe("ABCDEFGHJKMN");
  });
  it("formats 12-char codes in groups of four", () => {
    expect(formatCode("abcdefghjkmn")).toBe("ABCD-EFGH-JKMN");
    expect(formatCode("short")).toBe("short");
  });
  it("recognizes code shapes and rejects look-alike characters", () => {
    expect(looksLikeCode("ABCD-EFGH-JKMN")).toBe(true);
    expect(looksLikeCode("ABCD-EFGH-JKM0")).toBe(false); // 0 not in alphabet
    expect(looksLikeCode("ABCD-EFGH-JKMI")).toBe(false); // I not in alphabet
    expect(looksLikeCode("siena-trivia")).toBe(false);
  });
  it("cleans lookups: codes uppercased, names lowercased", () => {
    expect(cleanLookup("abcd-efgh-jkmn")).toBe("ABCDEFGHJKMN");
    expect(cleanLookup("  Siena-Trivia ")).toBe("siena-trivia");
  });
  it("validates friendly names like the database does", () => {
    expect(validateAlias("")).toBeNull();
    expect(validateAlias("siena-trivia")).toBeNull();
    expect(validateAlias("a")).not.toBeNull();
    expect(validateAlias("-bad-")).not.toBeNull();
    expect(validateAlias("two--hyphens")).not.toBeNull();
    expect(validateAlias("abcd-efgh-jkmn")).toMatch(/look like a game code/);
  });
});
