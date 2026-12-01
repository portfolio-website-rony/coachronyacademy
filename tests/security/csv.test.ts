import { describe, expect, it } from "bun:test";
import { csvCell } from "../../src/lib/security/sanitize.ts";

describe("csvCell", () => {
  it("neutralizes formula prefixes, including after whitespace", () => {
    expect(csvCell("=1+1")).toBe('"\'=1+1"');
    expect(csvCell("  \t@SUM(A1:A2)")).toBe('"\'  \t@SUM(A1:A2)"');
    expect(csvCell("\n-1+2")).toBe('"\'\n-1+2"');
  });

  it("quotes and escapes ordinary CSV values", () => {
    expect(csvCell('name, "value"')).toBe('"name, ""value"""');
    expect(csvCell("plain text")).toBe('"plain text"');
  });
});