import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthContext } from "../context/AuthContext";
import { makeUser } from "../test/utils";
import { ProtectedRoute, PublicOnlyRoute } from "./RouteGuards";

function setup({ user = null, loading = false, route = "/private", roles } = {}) {
  render(
    <AuthContext.Provider value={{ user, loading }}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route element={<ProtectedRoute roles={roles} />}>
            <Route path="/private" element={<p>Private page</p>} />
          </Route>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<p>Login page</p>} />
          </Route>
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("ProtectedRoute", () => {
  it("shows a loader while the saved login is being checked", () => {
    setup({ loading: true });
    expect(screen.getByRole("status")).toHaveTextContent("Loading OfferShield");
    expect(screen.queryByText("Private page")).not.toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("sends logged-out visitors to the login page", () => {
    setup({ user: null });
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Private page")).not.toBeInTheDocument();
  });

  it("shows the page to a logged-in user", () => {
    setup({ user: makeUser() });
    expect(screen.getByText("Private page")).toBeInTheDocument();
  });

  it("blocks a user whose role is not allowed", () => {
    setup({ user: makeUser({ role: "job_seeker" }), roles: ["admin"] });
    expect(
      screen.getByRole("heading", { name: /do not have access to this page/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Private page")).not.toBeInTheDocument();
  });

  it("allows a user whose role is on the list", () => {
    setup({ user: makeUser({ role: "admin" }), roles: ["moderator", "admin"] });
    expect(screen.getByText("Private page")).toBeInTheDocument();
  });
});

describe("PublicOnlyRoute", () => {
  it("sends a logged-in user from the login page to the dashboard", () => {
    setup({ user: makeUser(), route: "/login" });
    expect(screen.getByText("Dashboard page")).toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("returns a logged-in user to the page they were trying to open", () => {
    setup({
      user: makeUser(),
      route: { pathname: "/login", state: { from: { pathname: "/private" } } },
    });
    expect(screen.getByText("Private page")).toBeInTheDocument();
  });

  it("shows the login page to logged-out visitors", () => {
    setup({ user: null, route: "/login" });
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });
});