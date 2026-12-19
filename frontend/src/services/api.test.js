import axios, { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api, { SESSION_EXPIRED_EVENT, tokenStore } from "./api";

const FRESH = "Bearer fresh-access";

function reply(config, status, data = {}) {
  const response = { data, status, statusText: String(status), headers: {}, config, request: {} };
  if (status >= 200 && status < 300) return Promise.resolve(response);
  return Promise.reject(
    new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", config, {}, response),
  );
}

let requests;

beforeEach(() => {
  requests = [];
  tokenStore.set("old-access", "old-refresh");

  // A pretend server: only the "fresh" token is accepted
  api.defaults.adapter = async (config) => {
    const auth = config.headers.get("Authorization");
    requests.push({ url: config.url, auth });
    return reply(config, auth === FRESH ? 200 : 401, { ok: true });
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("tokenStore", () => {
  it("saves, reads and clears both tokens", () => {
    tokenStore.set("a", "r");
    expect(tokenStore.getAccess()).toBe("a");
    expect(tokenStore.getRefresh()).toBe("r");
    tokenStore.clear();
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it("keeps the old refresh token when only an access token is given", () => {
    tokenStore.set("new-access");
    expect(tokenStore.getAccess()).toBe("new-access");
    expect(tokenStore.getRefresh()).toBe("old-refresh");
  });
});

describe("api client", () => {
  it("sends the saved access token with every request", async () => {
    tokenStore.set("fresh-access", "r");
    const response = await api.get("/things/");
    expect(response.data).toEqual({ ok: true });
    expect(requests[0].auth).toBe(FRESH);
  });

  it("refreshes an expired token once and retries the request", async () => {
    const refresh = vi
      .spyOn(axios, "post")
      .mockResolvedValue({ data: { access: "fresh-access", refresh: "new-refresh" } });

    const response = await api.get("/things/");

    expect(response.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls[0][1]).toEqual({ refresh: "old-refresh" });
    expect(requests.map((request) => request.auth)).toEqual(["Bearer old-access", FRESH]);
    expect(tokenStore.getAccess()).toBe("fresh-access");
    expect(tokenStore.getRefresh()).toBe("new-refresh");
  });

  it("shares one refresh between requests that fail at the same time", async () => {
    const refresh = vi
      .spyOn(axios, "post")
      .mockResolvedValue({ data: { access: "fresh-access", refresh: "new-refresh" } });

    const [first, second] = await Promise.all([api.get("/a/"), api.get("/b/")]);

    expect(first.data).toEqual({ ok: true });
    expect(second.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("signs the person out when the refresh fails", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh rejected"));
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);

    await expect(api.get("/things/")).rejects.toMatchObject({ response: { status: 401 } });

    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
    expect(expired).toHaveBeenCalledTimes(1);
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it("does not try to refresh after a failed login", async () => {
    const refresh = vi.spyOn(axios, "post");

    await expect(
      api.post("/auth/login/", { email: "a@example.com", password: "wrong" }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(refresh).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
  });

  it("passes a 401 through when there is no refresh token", async () => {
    tokenStore.clear();
    tokenStore.set("old-access");
    const refresh = vi.spyOn(axios, "post");

    await expect(api.get("/things/")).rejects.toMatchObject({ response: { status: 401 } });

    expect(refresh).not.toHaveBeenCalled();
  });
});