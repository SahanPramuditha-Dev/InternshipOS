import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { Internship } from "../internship/internshipService";
import { InternshipHistoryView } from "./InternshipHistoryView";

const internship: Internship = {
  id: "history-entry",
  company: "Acme Robotics",
  logoURL: "",
  position: "Software Engineer Intern",
  department: "Platform",
  location: "Remote",
  type: "Internship",
  startDate: "2024-01-01",
  endDate: "2024-06-30",
  plannedEndDate: "2024-06-30",
  scheduledWeekdays: [1, 2, 3, 4, 5],
  workingHoursPerDay: 8,
  startTime: "09:00",
  endTime: "17:00",
  breakDurationMinutes: 0,
  timezone: "UTC",
  workArrangement: "remote",
  supervisor: { name: "", position: "", department: "", email: "", phone: "" },
  universityCoordinator: { name: "", position: "", department: "", email: "", phone: "" },
  objectives: "",
  description: "",
  status: "completed",
  revision: 1,
  actualEndDate: "2024-06-30"
};

describe("InternshipHistoryView", () => {
  afterEach(cleanup);

  it("keeps all history details accessible in the responsive table layout", () => {
    render(
      <MemoryRouter>
        <InternshipHistoryView
          internships={[internship]}
          selectedInternshipId={null}
          hasNextPage={false}
          isFetchingNextPage={false}
          onLoadMore={() => {}}
          onOpenDetails={() => {}}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Table" }));

    const table = screen.getByRole("table", { name: "Completed and archived internships" });
    expect(within(table).getByRole("columnheader", { name: /Company\s*\/\s*position/ })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: /Dates\s*\/\s*duration/ })).toBeInTheDocument();
    expect(within(table).getByText("Software Engineer Intern · Platform")).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "Open details for Acme Robotics" })).toBeInTheDocument();
  });
});
