import { describe, expect, it } from "vitest";
import { parseApiError } from "./errors";

const failure = (status, data) => ({ response: { status, data } });

describe("parseApiError", () => {
  it("explains a network failure", () => {
    const result = parseApiError(new Error("Network Error"));
    expect(result.message).toMatch(/cannot reach the server/i);
    expect(result.fields).toEqual({});
  });

  it("explains rate limiting", () => {
    expect(parseApiError(failure(429, {})).message).toMatch(/too many attempts/i);
  });

  it("hides server error details", () => {
    const result = parseApiError(failure(500, { detail: "Traceback: secret internals" }));
    expect(result.message).toMatch(/server had a problem/i);
    expect(result.message).not.toMatch(/traceback/i);
  });

  it("separates field errors from general messages", () => {
    const result = parseApiError(
      failure(400, {
        email: ["Already exists."],
        non_field_errors: ["Passwords differ."],
        detail: "Bad.",
      }),
    );
    expect(result.fields).toEqual({ email: "Already exists." });
    expect(result.message).toBe("Passwords differ. Bad.");
  });

  it("joins several messages for one field", () => {
    const result = parseApiError(failure(400, { password: ["Too short.", "Too common."] }));
    expect(result.fields.password).toBe("Too short. Too common.");
  });

  it("skips list items that are not text", () => {
    const result = parseApiError(failure(400, { password: [5, "Too short."] }));
    expect(result.fields.password).toBe("Too short.");
  });

  it("ignores nested error objects and uses the fallback message", () => {
    const result = parseApiError(failure(400, { profile: { phone: ["Bad."] } }));
    expect(result.fields).toEqual({});
    expect(result.message).toMatch(/something went wrong/i);
  });

  it("uses a custom fallback when there is nothing to show", () => {
    expect(parseApiError(failure(400, "weird"), "Custom fallback.").message).toBe("Custom fallback.");
  });
});