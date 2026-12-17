/**
 * Turns an Axios error into { message, fields }.
 * - message: a general message to show above a form
 * - fields: { fieldName: "message" } for messages that belong to one input
 */
export function parseApiError(error, fallback = "Something went wrong. Please try again.") {
  if (!error?.response) {
    return {
      message: "Cannot reach the server. Check your internet connection and try again.",
      fields: {},
    };
  }

  const { status, data } = error.response;

  if (status === 429) {
    return { message: "Too many attempts. Please wait a while and try again.", fields: {} };
  }
  if (status >= 500) {
    return { message: "The server had a problem. Please try again later.", fields: {} };
  }

  const fields = {};
  let message = "";

  if (data && typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      const text = Array.isArray(value)
        ? value.filter((item) => typeof item === "string").join(" ")
        : typeof value === "string"
          ? value
          : "";
      if (!text) continue;

      if (key === "detail" || key === "non_field_errors") {
        message = message ? `${message} ${text}` : text;
      } else {
        fields[key] = text;
      }
    }
  }

  if (!message && Object.keys(fields).length === 0) {
    message = fallback;
  }
  return { message, fields };
}