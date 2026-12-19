import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../test/utils";
import Login from "./Login";

function setup(login = vi.fn().mockResolvedValue({})) {
  renderWithProviders(<Login />, { route: "/login", path: "/login", auth: { login } });
  return { login, user: userEvent.setup() };
}

async function fillAndSubmit(user, email = "priya@example.com", password = "Secret#123") {
  await user.type(screen.getByLabelText("Email address"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

describe("Login page", () => {
  it("keeps the button disabled until both fields are filled", async () => {
    const { user } = setup();
    const button = screen.getByRole("button", { name: "Log in" });
    expect(button).toBeDisabled();

    await user.type(screen.getByLabelText("Email address"), "priya@example.com");
    expect(button).toBeDisabled();

    await user.type(screen.getByLabelText("Password"), "Secret#123");
    expect(button).toBeEnabled();
  });

  it("logs in with a trimmed, lower-case email", async () => {
    const { login, user } = setup();
    await fillAndSubmit(user, "  Priya@Example.com ");
    expect(login).toHaveBeenCalledWith("priya@example.com", "Secret#123");
  });

  it("says so when the email or password is wrong", async () => {
    const { user } = setup(vi.fn().mockRejectedValue({ response: { status: 401, data: {} } }));
    await fillAndSubmit(user);
    expect(await screen.findByText("Incorrect email or password.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  it("explains a network problem", async () => {
    const { user } = setup(vi.fn().mockRejectedValue(new Error("Network Error")));
    await fillAndSubmit(user);
    expect(await screen.findByText(/cannot reach the server/i)).toBeInTheDocument();
  });

  it("explains rate limiting", async () => {
    const { user } = setup(vi.fn().mockRejectedValue({ response: { status: 429, data: {} } }));
    await fillAndSubmit(user);
    expect(await screen.findByText(/too many attempts/i)).toBeInTheDocument();
  });

  it("links to registration and password reset", () => {
    setup();
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});