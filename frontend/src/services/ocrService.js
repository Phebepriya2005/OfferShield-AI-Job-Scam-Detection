import api from "./api";

export const ocrService = {
  // Reading an image can take up to 30 seconds on the server, so allow a longer wait
  read: (file) => {
    const body = new FormData();
    body.append("image", file);
    return api.post("/ocr/upload/", body, { timeout: 60000 }).then((response) => response.data);
  },
};