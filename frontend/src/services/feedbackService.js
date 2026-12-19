import api from "./api";

export const feedbackService = {
  create: (payload) => api.post("/feedback/", payload).then((response) => response.data),
};