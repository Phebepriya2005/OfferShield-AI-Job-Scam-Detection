import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import FormField from "./FormField";

describe("FormField", () => {
  it("connects the label to the input", () => {
    render(<FormField label="Email address" name="email" />);
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
  });

  it("announces an error and links it to the input", () => {
    render(<FormField label="Email address" name="email" error="Enter your email." />);
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email.");
    expect(input).toHaveAccessibleDescription("Enter your email.");
  });

  it("shows a hint when there is no error", () => {
    render(<FormField label="Password" name="password" hint="At least 8 characters." />);
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("At least 8 characters.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets a password be shown and hidden", async () => {
    const user = userEvent.setup();
    render(<FormField label="Password" type="password" name="password" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });
});