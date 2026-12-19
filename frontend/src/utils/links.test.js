import { describe, expect, it } from "vitest";
import { safeInternalPath } from "./links";

describe("safeInternalPath", () => {
  it("accepts paths inside the app", () => {
    expect(safeInternalPath("/reports/12")).toBe("/reports/12");
    expect(safeInternalPath("/dashboard")).toBe("/dashboard");
    expect(safeInternalPath("  /history  ")).toBe("/history");
  });

  it("rejects other websites and tricks", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "javascript:alert(1)",
      "data:text/html,hi",
      "/\\evil.example",
      "/path with space",
      "/tab\there",
      "/new\nline",
      "reports/12",
      "",
    ]) {
      expect(safeInternalPath(value), JSON.stringify(value)).toBe("");
    }
  });

  it("rejects values that are not text", () => {
    for (const value of [null, undefined, 5, {}, ["/reports"]]) {
      expect(safeInternalPath(value)).toBe("");
    }
  });
});