import api from "./api";

export const authService = {
  login: (email, password) =>
    api.post("/auth/login/", { email, password }).then((response) => response.data),

  register: (payload) =>
    api.post("/auth/register/", payload).then((response) => response.data),

  logout: (refresh) => api.post("/auth/logout/", { refresh }),

  getProfile: () => api.get("/auth/profile/").then((response) => response.data),

  updateProfile: (payload) =>
    api.patch("/auth/profile/", payload).then((response) => response.data),

  requestPasswordReset: (email) =>
    api.post("/auth/password-reset/", { email }).then((response) => response.data),

  confirmPasswordReset: (payload) =>
    api.post("/auth/password-reset/confirm/", payload).then((response) => response.data),
};