import api from "./api";

export const moderationService = {
  list: (params) => api.get("/admin/reports/", { params }).then((response) => response.data),

  get: (id) => api.get(`/admin/reports/${id}/`).then((response) => response.data),

  review: (id, payload) =>
    api.patch(`/admin/reports/${id}/`, payload).then((response) => response.data),
};