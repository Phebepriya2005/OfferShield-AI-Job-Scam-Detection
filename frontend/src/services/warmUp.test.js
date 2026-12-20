import { afterEach, describe, expect, it, vi } from "vitest";
import { warmUpBackend } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("warmUpBackend", () => {
  it("sends one quiet request to the health address", () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", fetchMock);

    warmUpBackend();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/health\/$/);
  });

  it("never throws when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(() => warmUpBackend()).not.toThrow();
    await Promise.resolve(); // lets the failed request settle without an unhandled error
  });
});