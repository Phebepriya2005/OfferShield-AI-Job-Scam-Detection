import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { SESSION_EXPIRED_EVENT, tokenStore } from "../services/api";
import { authService } from "../services/authService";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // While we check a saved login, show a loader instead of flashing the login page
  const [loading, setLoading] = useState(() =>
    Boolean(tokenStore.getAccess() || tokenStore.getRefresh()),
  );

  // On first load: if tokens are saved, fetch the profile to restore the session
  useEffect(() => {
    if (!tokenStore.getAccess() && !tokenStore.getRefresh()) {
      return undefined;
    }

    let cancelled = false;
    authService
      .getProfile()
      .then((profile) => {
        if (!cancelled) setUser(profile);
      })
      .catch((error) => {
        // Only forget the login if the server says it is invalid, not on network errors
        if (error.response?.status === 401) tokenStore.clear();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // The API layer announces when the session can no longer be refreshed
  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await authService.login(email, password);
    tokenStore.set(data.access, data.refresh);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    tokenStore.set(data.access, data.refresh);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStore.getRefresh();
    try {
      if (refresh) await authService.logout(refresh);
    } catch {
      // Even if the server call fails, the person is signed out on this device
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, setUser }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}