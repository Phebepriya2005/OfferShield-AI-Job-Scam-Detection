import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../test/utils";
import NotificationBell from "./NotificationBell";

describe("NotificationBell", () => {
  it("links to the inbox with no badge when nothing is unread", () => {
    renderWithProviders(<NotificationBell count={0} />);
    const link = screen.getByRole("link", { name: "Notifications" });
    expect(link).toHaveAttribute("href", "/notifications");
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("shows the unread number, and announces it to screen readers", () => {
    renderWithProviders(<NotificationBell count={3} />);
    expect(screen.getByRole("link", { name: "Notifications, 3 unread" })).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("caps large numbers", () => {
    renderWithProviders(<NotificationBell count={150} />);
    expect(screen.getByText("99+")).toBeInTheDocument();
  });
});