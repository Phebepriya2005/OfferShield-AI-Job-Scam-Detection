import api from "./api";

export const notificationService = {
  list: (params) => api.get("/notifications/", { params }).then((response) => response.data),

  unreadCount: () =>
    api.get("/notifications/unread-count/").then((response) => response.data.count),

  setRead: (id, isRead) =>
    api.patch(`/notifications/${id}/`, { is_read: isRead }).then((response) => response.data),

  markAllRead: () => api.post("/notifications/mark-all-read/").then((response) => response.data),

  remove: (id) => api.delete(`/notifications/${id}/`),
};