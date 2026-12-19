import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { analysisService } from "../services/analysisService";
import { makeUser, renderWithProviders } from "../test/utils";
import AnalyzePosting from "./AnalyzePosting";

vi.mock("../services/analysisService", () => ({
  analysisService: { create: vi.fn() },
}));

function setup() {
  renderWithProviders(<AnalyzePosting />, {
    route: "/analyze",
    path: "/analyze",
    user: makeUser(),
    extraRoutes: <Route path="/analysis/:id" element={<p>Result page</p>} />,
  });
  return userEvent.setup();
}

const analyzeButton = () => screen.getByRole("button", { name: "Analyze posting" });
const descriptionBox = () => screen.getByLabelText(/job description or message/i);

describe("AnalyzePosting page", () => {
  it("keeps the button disabled until the description is long enough", () => {
    setup();
    expect(analyzeButton()).toBeDisabled();

    fireEvent.change(descriptionBox(), { target: { value: "Too short" } });
    expect(analyzeButton()).toBeDisabled();

    fireEvent.change(descriptionBox(), {
      target: { value: "Hiring a data entry operator for our office, apply soon." },
    });
    expect(analyzeButton()).toBeEnabled();
  });

  it("fills in the form with the example posting", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Try an example" }));

    expect(screen.getByLabelText("Job title")).toHaveValue("Work From Home Data Entry");
    expect(screen.getByLabelText("Company name")).toHaveValue("Global Jobs Hub");
    expect(analyzeButton()).toBeEnabled();
  });

  it("sends the posting and opens the result", async () => {
    analysisService.create.mockResolvedValue({ id: 42 });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Try an example" }));
    await user.click(analyzeButton());

    expect(analysisService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        job_title: "Work From Home Data Entry",
        company_name: "Global Jobs Hub",
        fee_info: "Rs 1500",
        contact_phone: "",
      }),
    );
    expect(await screen.findByText("Result page")).toBeInTheDocument();
  });

  it("shows a server error next to the field and stays on the form", async () => {
    analysisService.create.mockRejectedValue({
      response: { status: 400, data: { application_url: ["Enter a valid web address."] } },
    });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Try an example" }));
    await user.click(analyzeButton());

    expect(await screen.findByText("Enter a valid web address.")).toBeInTheDocument();
    expect(screen.queryByText("Result page")).not.toBeInTheDocument();
    expect(analyzeButton()).toBeEnabled();
  });

  it("explains the hourly limit", async () => {
    analysisService.create.mockRejectedValue({ response: { status: 429, data: {} } });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Try an example" }));
    await user.click(analyzeButton());

    expect(await screen.findByText(/limit of 30 analyses per hour/i)).toBeInTheDocument();
  });

  it("tells the user the application link is never opened", () => {
    setup();
    expect(screen.getByText(/never opens it/i)).toBeInTheDocument();
  });
});