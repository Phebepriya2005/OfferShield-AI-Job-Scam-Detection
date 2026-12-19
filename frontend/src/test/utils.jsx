import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import { AuthContext } from "../context/AuthContext";

export function makeUser(overrides = {}) {
  return {
    id: 1,
    email: "seeker@example.com",
    first_name: "Priya",
    last_name: "",
    role: "job_seeker",
    date_joined: "2026-12-01T10:00:00Z",
    profile: {},
    ...overrides,
  };
}

/**
 * Renders a page inside a fake router and a fake login state, so no network
 * or real AuthProvider is involved. `auth` overrides any part of the login state.
 * `extraRoutes` can hold <Route> elements, to check where the page navigates to.
 */
export function renderWithProviders(
  ui,
  { route = "/", path = "*", user = null, loading = false, auth = {}, extraRoutes = null } = {},
) {
  const authValue = {
    user,
    loading,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setUser: vi.fn(),
    ...auth,
  };

  const result = render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

  return { ...result, authValue };
}