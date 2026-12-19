import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import TitleManager from "./TitleManager";

function titleAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <TitleManager />
    </MemoryRouter>,
  );
  return document.title;
}

describe("TitleManager", () => {
  it("sets the tab title for known pages", () => {
    expect(titleAt("/dashboard")).toBe("Dashboard | OfferShield");
  });

  it("tells /reports/new apart from /reports/:id", () => {
    expect(titleAt("/reports/new")).toBe("Report a posting | OfferShield");
  });

  it("handles pages with a dynamic part", () => {
    expect(titleAt("/reports/12")).toBe("Report | OfferShield");
  });

  it("handles the password reset link", () => {
    expect(titleAt("/reset-password/abc/def-123")).toBe("Choose a new password | OfferShield");
  });

  it("uses the full tagline on the landing page", () => {
    expect(titleAt("/")).toMatch(/^OfferShield - Find Opportunities/);
  });

  it("says when a page does not exist", () => {
    expect(titleAt("/does-not-exist")).toBe("Page not found | OfferShield");
  });
});