import api from "./api";

export const adminService = {
  getStats: () => api.get("/dashboard/admin/").then((response) => response.data),

  listUsers: (params) => api.get("/admin/users/", { params }).then((response) => response.data),

  updateUser: (id, payload) =>
    api.patch(`/admin/users/${id}/`, payload).then((response) => response.data),
};