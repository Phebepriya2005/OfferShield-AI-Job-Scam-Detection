import api from "./api";

export const companyService = {
  check: (payload) => api.post("/company/check/", payload).then((response) => response.data),
};