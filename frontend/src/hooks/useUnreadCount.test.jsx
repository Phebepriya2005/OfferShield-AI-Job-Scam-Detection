import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { notificationService } from "../services/notificationService";
import { NOTIFICATIONS_CHANGED_EVENT } from "../utils/events";
import { useUnreadCount } from "./useUnreadCount";

vi.mock("../services/notificationService", () => ({
  notificationService: { unreadCount: vi.fn() },
}));

describe("useUnreadCount", () => {
  it("loads the count when it starts", async () => {
    notificationService.unreadCount.mockResolvedValue(4);
    const { result } = renderHook(() => useUnreadCount());
    expect(result.current).toBe(0);
    await waitFor(() => expect(result.current).toBe(4));
  });

  it("refreshes when the inbox announces a change", async () => {
    notificationService.unreadCount.mockResolvedValueOnce(4).mockResolvedValueOnce(2);
    const { result } = renderHook(() => useUnreadCount());
    await waitFor(() => expect(result.current).toBe(4));

    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    });
    await waitFor(() => expect(result.current).toBe(2));
  });

  it("keeps the old number when a refresh fails", async () => {
    notificationService.unreadCount
      .mockResolvedValueOnce(4)
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useUnreadCount());
    await waitFor(() => expect(result.current).toBe(4));

    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    });
    await waitFor(() => expect(notificationService.unreadCount).toHaveBeenCalledTimes(2));
    expect(result.current).toBe(4);
  });
});