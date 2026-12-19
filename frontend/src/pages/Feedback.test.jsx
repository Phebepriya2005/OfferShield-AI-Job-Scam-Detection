import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { feedbackService } from "../services/feedbackService";
import { makeUser, renderWithProviders } from "../test/utils";
import Feedback from "./Feedback";

vi.mock("../services/feedbackService", () => ({
  feedbackService: { create: vi.fn() },
}));

function setup() {
  renderWithProviders(<Feedback />, { route: "/feedback", path: "/feedback", user: makeUser() });
  return userEvent.setup();
}

const sendButton = () => screen.getByRole("button", { name: "Send feedback" });
const messageBox = () => screen.getByLabelText(/your feedback/i);

describe("Feedback page", () => {
  it("keeps the button disabled until the message is long enough", async () => {
    const user = setup();
    expect(sendButton()).toBeDisabled();

    await user.type(messageBox(), "Too short");
    expect(sendButton()).toBeDisabled();

    await user.type(messageBox(), "!");
    expect(sendButton()).toBeEnabled();
  });

  it("sends the chosen category, rating and message", async () => {
    feedbackService.create.mockResolvedValue({ id: 1 });
    const user = setup();

    await user.selectOptions(screen.getByLabelText("Type of feedback"), "bug");
    await user.click(screen.getByRole("radio", { name: "4" }));
    await user.type(messageBox(), "The score page was confusing to read.");
    await user.click(sendButton());

    expect(feedbackService.create).toHaveBeenCalledWith({
      category: "bug",
      message: "The score page was confusing to read.",
      rating: 4,
    });
    expect(
      await screen.findByRole("heading", { name: "Thank you for your feedback" }),
    ).toBeInTheDocument();
  });

  it("leaves the rating out when none was chosen", async () => {
    feedbackService.create.mockResolvedValue({ id: 1 });
    const user = setup();

    await user.type(messageBox(), "A suggestion that is long enough.");
    await user.click(sendButton());

    expect(feedbackService.create).toHaveBeenCalledWith({
      category: "general",
      message: "A suggestion that is long enough.",
    });
  });

  it("lets the rating be cleared", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: "3" }));
    expect(screen.getByRole("radio", { name: "3" })).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Clear rating" }));
    expect(screen.getByRole("radio", { name: "3" })).not.toBeChecked();
  });

  it("shows a server error under the message box", async () => {
    feedbackService.create.mockRejectedValue({
      response: {
        status: 400,
        data: { message: ["Ensure this field has at least 10 characters."] },
      },
    });
    const user = setup();

    await user.type(messageBox(), "A message that is long enough.");
    await user.click(sendButton());

    expect(
      await screen.findByText("Ensure this field has at least 10 characters."),
    ).toBeInTheDocument();
  });

  it("explains the hourly limit", async () => {
    feedbackService.create.mockRejectedValue({ response: { status: 429, data: {} } });
    const user = setup();

    await user.type(messageBox(), "A message that is long enough.");
    await user.click(sendButton());

    expect(await screen.findByText(/limit of 5 feedback messages per hour/i)).toBeInTheDocument();
  });

  it("offers a fresh form after sending", async () => {
    feedbackService.create.mockResolvedValue({ id: 1 });
    const user = setup();

    await user.type(messageBox(), "A message that is long enough.");
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Send more feedback" }));

    expect(messageBox()).toHaveValue("");
  });
});