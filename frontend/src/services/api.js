import axios from "axios";

const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const ACCESS_KEY = "offershield_access";
const REFRESH_KEY = "offershield_refresh";

// Storage can be blocked (private mode, strict settings), so every access is guarded.
function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function remove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const tokenStore = {
  getAccess: () => read(ACCESS_KEY),
  getRefresh: () => read(REFRESH_KEY),
  set(access, refresh) {
    if (access) write(ACCESS_KEY, access);
    if (refresh) write(REFRESH_KEY, refresh);
  },
  clear() {
    remove(ACCESS_KEY);
    remove(REFRESH_KEY);
  },
};

export const SESSION_EXPIRED_EVENT = "offershield:session-expired";

/**
 * Free hosting puts the server to sleep when it is idle, and waking it takes
 * about a minute. One quiet request when the app loads starts the wake-up while
 * the visitor reads the page. Any failure is ignored on purpose.
 */
export function warmUpBackend() {
  fetch(`${API_URL}/api/health/`, { cache: "no-store", credentials: "omit" }).catch(() => {});
}

const api = axios.create({
  baseURL: `${API_URL}/api`,
  // Long enough for a sleeping server to wake up on the first request
  timeout: 45000,
});

// Attach the access token to every request
api.interceptors.request.use((config) => {
  const token = tokenStore.getAccess();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Calls where a 401 means "wrong details", not "your session expired"
const NO_REFRESH_PATHS = [
  "/auth/login/",
  "/auth/register/",
  "/auth/token/refresh/",
  "/auth/password-reset/",
];

let refreshPromise = null;

function refreshAccessToken() {
  // Many requests can fail at once; they all share ONE refresh call.
  if (!refreshPromise) {
    const refresh = tokenStore.getRefresh();
    if (!refresh) {
      return Promise.reject(new Error("No refresh token"));
    }
    refreshPromise = axios
      .post(`${API_URL}/api/auth/token/refresh/`, { refresh }, { timeout: 45000 })
      .then(({ data }) => {
        tokenStore.set(data.access, data.refresh);
        return data.access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// When the access token has expired, refresh it once and retry the request
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || "";

    const canRefresh =
      status === 401 &&
      original &&
      !original._retried &&
      tokenStore.getRefresh() &&
      !NO_REFRESH_PATHS.some((path) => url.includes(path));

    if (!canRefresh) {
      return Promise.reject(error);
    }

    original._retried = true;
    try {
      const newAccess = await refreshAccessToken();
      original.headers.Authorization = `Bearer ${newAccess}`;
      return api(original);
    } catch {
      tokenStore.clear();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      return Promise.reject(error);
    }
  },
);

export default api;