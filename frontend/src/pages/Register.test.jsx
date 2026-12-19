import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../test/utils";
import Register from "./Register";

function setup(register = vi.fn().mockResolvedValue({})) {
  renderWithProviders(<Register />, { route: "/register", path: "/register", auth: { register } });
  return { register, user: userEvent.setup() };
}

async function fillForm(user, values = {}) {
  const data = {
    first: "Priya",
    last: "S",
    email: "new@example.com",
    password: "Shield#Test2026",
    confirm: "Shield#Test2026",
    ...values,
  };
  await user.type(screen.getByLabelText("First name"), data.first);
  await user.type(screen.getByLabelText("Last name"), data.last);
  await user.type(screen.getByLabelText("Email address"), data.email);
  await user.type(screen.getByLabelText("Password"), data.password);
  await user.type(screen.getByLabelText("Confirm password"), data.confirm);
}

describe("Register page", () => {
  it("shows messages and sends nothing when the form is empty", async () => {
    const { register, user } = setup();
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Enter your first name.")).toBeInTheDocument();
    expect(screen.getByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("catches a password that does not match its confirmation", async () => {
    const { register, user } = setup();
    await fillForm(user, { confirm: "Different#123" });
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("sends the cleaned details when the form is valid", async () => {
    const { register, user } = setup();
    await fillForm(user, { email: "  New@Example.com " });
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(register).toHaveBeenCalledWith({
      first_name: "Priya",
      last_name: "S",
      email: "new@example.com",
      password: "Shield#Test2026",
      confirm_password: "Shield#Test2026",
    });
  });

  it("shows a server error under the field it belongs to", async () => {
    const error = {
      response: {
        status: 400,
        data: { email: ["An account with this email already exists."] },
      },
    };
    const { user } = setup(vi.fn().mockRejectedValue(error));
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText("An account with this email already exists."),
    ).toBeInTheDocument();
  });
});