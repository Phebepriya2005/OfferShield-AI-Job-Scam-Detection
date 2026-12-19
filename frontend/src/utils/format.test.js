import { describe, expect, it } from "vitest";
import { formatBytes, formatDate } from "./format";

describe("formatBytes", () => {
  it("formats bytes, kilobytes and megabytes", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(5 * 1024)).toBe("5 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });

  it("returns an empty string for values that are not numbers", () => {
    expect(formatBytes(Number.NaN)).toBe("");
  });
});

describe("formatDate", () => {
  it("returns an empty string for an empty value", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("")).toBe("");
  });

  it("formats a real date", () => {
    expect(formatDate("2026-12-16T10:30:00Z")).toContain("2026");
  });
});