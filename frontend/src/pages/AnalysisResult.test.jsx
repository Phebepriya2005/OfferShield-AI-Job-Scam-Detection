import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { analysisService } from "../services/analysisService";
import { makeUser, renderWithProviders } from "../test/utils";
import AnalysisResult from "./AnalysisResult";

vi.mock("../services/analysisService", () => ({
  analysisService: { get: vi.fn(), save: vi.fn(), remove: vi.fn() },
}));

const ANALYSIS = {
  id: 7,
  job_title: "Work From Home Data Entry",
  company_name: "Global Jobs Hub",
  description: "Pay Rs 1500 registration fee to confirm your seat.",
  salary: "",
  experience: "",
  application_url: "http://bit.ly/x",
  contact_email: "",
  contact_phone: "",
  fee_info: "Rs 1500",
  extra_details: "",
  source: "form",
  risk_score: 85,
  risk_level: "very_high",
  risk_label: "Very High Risk",
  warnings: [
    {
      category: "Payment request",
      message: "The posting asks for a fee.",
      severity: "high",
      source: "rule_based",
    },
    {
      category: "Suspicious link",
      message: "The application link is a shortened URL.",
      severity: "medium",
      source: "rule_based",
    },
  ],
  warning_signs: ["The posting asks for a fee.", "The application link is a shortened URL."],
  missing_information: ["Company name"],
  explanation: "The posting triggered two automated warning signs.",
  recommendations: Array.from({ length: 7 }, (_unused, index) => `Recommendation ${index + 1}`),
  confidence: "limited",
  analysis_method: "rule_based",
  disclaimer:
    "This score is a heuristic assessment. It is not a verified probability of fraud.",
  is_saved: false,
  saved_id: null,
  created_at: "2026-12-16T10:30:00Z",
};

function setup() {
  renderWithProviders(<AnalysisResult />, {
    route: "/analysis/7",
    path: "/analysis/:id",
    user: makeUser(),
    extraRoutes: <Route path="/dashboard" element={<p>Dashboard page</p>} />,
  });
  return userEvent.setup();
}

describe("AnalysisResult page", () => {
  it("shows the title, score, level and the cautious disclaimer", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    setup();

    expect(
      await screen.findByRole("heading", { name: "Work From Home Data Entry" }),
    ).toBeInTheDocument();
    expect(analysisService.get).toHaveBeenCalledWith("7");
    expect(screen.getByText("85")).toBeInTheDocument();
    expect(screen.getByText("Very High Risk")).toBeInTheDocument();
    expect(screen.getByText(/not a verified probability of fraud/i)).toBeInTheDocument();
  });

  it("lists the warning signs and what is missing", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    setup();

    expect(await screen.findByText("The posting asks for a fee.")).toBeInTheDocument();
    expect(screen.getByText("The application link is a shortened URL.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Warning signs (2)" })).toBeInTheDocument();
    expect(screen.getByText("Company name")).toBeInTheDocument();
  });

  it("shows five recommendations first and the rest on request", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    const user = setup();

    expect(await screen.findByText("Recommendation 5")).toBeInTheDocument();
    expect(screen.queryByText("Recommendation 6")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show 2 more" }));
    expect(screen.getByText("Recommendation 6")).toBeInTheDocument();
    expect(screen.getByText("Recommendation 7")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.queryByText("Recommendation 6")).not.toBeInTheDocument();
  });

  it("does not call a posting safe when no warning signs are found", async () => {
    analysisService.get.mockResolvedValue({
      ...ANALYSIS,
      warnings: [],
      warning_signs: [],
      risk_score: 0,
      risk_level: "lower",
      risk_label: "Lower Risk",
      explanation: "A short automated explanation.",
    });
    setup();

    expect(await screen.findByText(/no common warning signs were found/i)).toBeInTheDocument();
    expect(screen.getByText(/does not confirm/i)).toBeInTheDocument();
  });

  it("shows the submitted link as plain text, never as a clickable link", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    setup();

    const link = await screen.findByText("http://bit.ly/x");
    expect(link.closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: /bit\.ly/i })).not.toBeInTheDocument();
  });

  it("says when the analysis does not exist", async () => {
    analysisService.get.mockRejectedValue({ response: { status: 404 } });
    setup();
    expect(await screen.findByRole("heading", { name: "Analysis not found" })).toBeInTheDocument();
  });

  it("lets the user try again after a loading problem", async () => {
    analysisService.get
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(ANALYSIS);
    const user = setup();

    expect(
      await screen.findByRole("heading", { name: "Could not load this analysis" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: "Work From Home Data Entry" }),
    ).toBeInTheDocument();
    expect(analysisService.get).toHaveBeenCalledTimes(2);
  });

  it("saves the analysis", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    analysisService.save.mockResolvedValue({ id: 1 });
    const user = setup();

    await user.click(await screen.findByRole("button", { name: "Save" }));

    expect(analysisService.save).toHaveBeenCalledWith(7);
    const saved = await screen.findByRole("button", { name: "Saved" });
    expect(saved).toBeDisabled();
  });

  it("asks for confirmation before deleting, then returns to the dashboard", async () => {
    analysisService.get.mockResolvedValue(ANALYSIS);
    analysisService.remove.mockResolvedValue({});
    const user = setup();

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(analysisService.remove).not.toHaveBeenCalled();

    // Cancelling changes nothing
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));

    expect(analysisService.remove).toHaveBeenCalledWith(7);
    expect(await screen.findByText("Dashboard page")).toBeInTheDocument();
  });
});