import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notificationService } from "../services/notificationService";
import { makeUser, renderWithProviders } from "../test/utils";
import { NOTIFICATIONS_CHANGED_EVENT } from "../utils/events";
import Notifications from "./Notifications";

vi.mock("../services/notificationService", () => ({
  notificationService: {
    list: vi.fn(),
    setRead: vi.fn(),
    markAllRead: vi.fn(),
    remove: vi.fn(),
  },
}));

const ITEMS = [
  {
    id: 1,
    title: "Your report was reviewed",
    message: "Your report about Global Jobs Hub was approved by a moderator.",
    link: "/reports/12",
    is_read: false,
    created_at: "2026-12-16T10:30:00Z",
  },
  {
    id: 2,
    title: "Your role was changed",
    message: "An administrator changed your role to Moderator.",
    link: "/dashboard",
    is_read: true,
    created_at: "2026-12-15T09:00:00Z",
  },
];

const page = (results, count = results.length) => ({
  count,
  next: null,
  previous: null,
  results,
});

function setup(route = "/notifications") {
  renderWithProviders(<Notifications />, {
    route,
    path: "/notifications",
    user: makeUser(),
    extraRoutes: <Route path="/reports/:id" element={<p>Report page</p>} />,
  });
  return userEvent.setup();
}

let listener;
afterEach(() => {
  if (listener) window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
  listener = null;
});

describe("Notifications page", () => {
  it("lists notifications and marks the unread ones as new", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    setup();

    expect(await screen.findByText("Your report was reviewed")).toBeInTheDocument();
    expect(screen.getByText("Your role was changed")).toBeInTheDocument();
    expect(screen.getAllByText("New")).toHaveLength(1);
    expect(screen.getByText("2 notifications")).toBeInTheDocument();
    expect(notificationService.list).toHaveBeenCalledWith({ page: 1 });
  });

  it("explains an empty inbox", async () => {
    notificationService.list.mockResolvedValue(page([]));
    setup();
    expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
  });

  it("asks only for unread notifications when that tab is chosen", async () => {
    notificationService.list.mockResolvedValue(page([]));
    setup("/notifications?unread=true");

    expect(await screen.findByText("You are all caught up")).toBeInTheDocument();
    expect(notificationService.list).toHaveBeenCalledWith({ page: 1, unread: "true" });
  });

  it("marks a notification as read and tells the bell to refresh", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    notificationService.setRead.mockResolvedValue({ ...ITEMS[0], is_read: true });
    listener = vi.fn();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, listener);
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Mark as read: Your report was reviewed" }),
    );

    expect(notificationService.setRead).toHaveBeenCalledWith(1, true);
    expect(
      await screen.findByRole("button", { name: "Mark as unread: Your report was reviewed" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("New")).not.toBeInTheDocument();
    expect(listener).toHaveBeenCalled();
  });

  it("marks a read notification as unread again", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    notificationService.setRead.mockResolvedValue({ ...ITEMS[1], is_read: false });
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Mark as unread: Your role was changed" }),
    );

    expect(notificationService.setRead).toHaveBeenCalledWith(2, false);
    expect(await screen.findAllByText("New")).toHaveLength(2);
  });

  it("removes an item from the unread list once it is read", async () => {
    notificationService.list
      .mockResolvedValueOnce(page([ITEMS[0]]))
      .mockResolvedValueOnce(page([]));
    notificationService.setRead.mockResolvedValue({ ...ITEMS[0], is_read: true });
    const user = setup("/notifications?unread=true");

    await user.click(await screen.findByRole("button", { name: /^Mark as read/ }));

    expect(await screen.findByText("You are all caught up")).toBeInTheDocument();
    expect(notificationService.list).toHaveBeenCalledTimes(2);
  });

  it("marks everything as read and reloads the list", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    notificationService.markAllRead.mockResolvedValue({ updated: 1 });
    const user = setup();

    await user.click(await screen.findByRole("button", { name: "Mark all as read" }));

    expect(notificationService.markAllRead).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(notificationService.list).toHaveBeenCalledTimes(2));
  });

  it("deletes a notification and reloads the list", async () => {
    notificationService.list
      .mockResolvedValueOnce(page(ITEMS))
      .mockResolvedValueOnce(page([ITEMS[0]]));
    notificationService.remove.mockResolvedValue({});
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Delete notification: Your role was changed" }),
    );

    expect(notificationService.remove).toHaveBeenCalledWith(2);
    await waitFor(() =>
      expect(screen.queryByText("Your role was changed")).not.toBeInTheDocument(),
    );
    expect(notificationService.list).toHaveBeenCalledTimes(2);
  });

  it("opens the linked page and marks the notification as read", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    notificationService.setRead.mockResolvedValue({ ...ITEMS[0], is_read: true });
    const user = setup();

    await user.click(await screen.findByRole("link", { name: "Open: Your report was reviewed" }));

    expect(await screen.findByText("Report page")).toBeInTheDocument();
    expect(notificationService.setRead).toHaveBeenCalledWith(1, true);
  });

  it("never turns an unsafe link into a clickable link", async () => {
    notificationService.list.mockResolvedValue(
      page([{ ...ITEMS[0], link: "javascript:alert(1)" }]),
    );
    setup();

    expect(await screen.findByText("Your report was reviewed")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /open/i })).not.toBeInTheDocument();
  });

  it("shows a message when an action fails", async () => {
    notificationService.list.mockResolvedValue(page(ITEMS));
    notificationService.setRead.mockRejectedValue(new Error("Network Error"));
    const user = setup();

    await user.click(
      await screen.findByRole("button", { name: "Mark as read: Your report was reviewed" }),
    );

    expect(await screen.findByText(/cannot reach the server/i)).toBeInTheDocument();
  });

  it("lets the user try again after a loading problem", async () => {
    notificationService.list
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(page(ITEMS));
    const user = setup();

    expect(await screen.findByText("Could not load notifications")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Your report was reviewed")).toBeInTheDocument();
  });
});