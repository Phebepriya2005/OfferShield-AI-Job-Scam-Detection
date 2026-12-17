import api from "./api";

export const dashboardService = {
  getUser: () => api.get("/dashboard/user/").then((response) => response.data),
};