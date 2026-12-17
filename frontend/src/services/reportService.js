import api from "./api";

export const reportService = {
  list: (params) => api.get("/reports/", { params }).then((response) => response.data),

  get: (id) => api.get(`/reports/${id}/`).then((response) => response.data),

  // `formData` is a FormData object, so files can be uploaded
  create: (formData) => api.post("/reports/", formData).then((response) => response.data),

  // The download link comes from the API as "/api/reports/..."; our client already adds "/api"
  downloadEvidence: (downloadUrl) =>
    api
      .get(downloadUrl.replace(/^\/api/, ""), { responseType: "blob" })
      .then((response) => response.data),
};