import api from "./api";

export const analysisService = {
  create: (payload) => api.post("/analysis/", payload).then((response) => response.data),

  get: (id) => api.get(`/analysis/${id}/`).then((response) => response.data),

  remove: (id) => api.delete(`/analysis/${id}/`),

  save: (analysisId, note = "") =>
    api.post("/saved/", { analysis: analysisId, note }).then((response) => response.data),
};