import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { MobileBottomNavigation } from "./MobileBottomNavigation";

function CurrentPath() {
  const { pathname } = useLocation();
  return <output aria-label="Current path">{pathname}</output>;
}

function renderNavigation(pathname: string) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <MobileBottomNavigation />
      <CurrentPath />
    </MemoryRouter>
  );
}

describe("MobileBottomNavigation", () => {
  afterEach(cleanup);

  it("uses the primary destinations and keeps Internship active on history", () => {
    renderNavigation("/internships/history");

    const navigation = within(screen.getByRole("navigation", { name: "Primary mobile navigation" }));
    expect(navigation.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(navigation.getByRole("link", { name: "Internship" })).toHaveAttribute("aria-current", "page");
    expect(navigation.getByRole("link", { name: "Tasks" })).toHaveAttribute("href", "/tasks");
    expect(navigation.getByRole("link", { name: "Calendar" })).toHaveAttribute("href", "/calendar");
    expect(navigation.getByRole("button", { name: "More navigation options" })).toBeInTheDocument();
  });

  it("opens More destinations and closes the panel with Escape", () => {
    renderNavigation("/dashboard");

    fireEvent.click(screen.getByRole("button", { name: "More navigation options" }));
    expect(screen.getByRole("dialog", { name: "More" })).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");
    expect(screen.getByRole("button", { name: "Close more navigation" })).toHaveFocus();
    const moreNavigation = screen.getByRole("navigation", { name: "More navigation" });
    expect(within(moreNavigation).getByRole("link", { name: "Daily journal" })).toHaveAttribute("href", "/journal");
    expect(within(moreNavigation).getByRole("link", { name: "Attendance" })).toHaveAttribute("href", "/attendance");
    expect(within(moreNavigation).getByRole("link", { name: "Internship history" })).toHaveAttribute("href", "/internships/history");
    expect(within(moreNavigation).getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "More navigation options" })).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("mobile-more-panel")).toHaveAttribute("hidden");
    expect(document.body.style.overflow).toBe("");
    expect(screen.getByRole("button", { name: "More navigation options" })).toHaveFocus();
  });

  it("traps keyboard focus and closes from the backdrop", () => {
    renderNavigation("/dashboard");

    fireEvent.click(screen.getByRole("button", { name: "More navigation options" }));
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(screen.getByRole("link", { name: "Achievements" })).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Close more navigation" })).toHaveFocus();

    fireEvent.click(screen.getByTestId("mobile-more-backdrop"));
    expect(screen.getByRole("button", { name: "More navigation options" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "More navigation options" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("returns from the More menu to Internship History without making History a self-link", () => {
    renderNavigation("/dashboard");

    fireEvent.click(screen.getByRole("button", { name: "More navigation options" }));
    fireEvent.click(screen.getByRole("link", { name: "Internship history" }));

    expect(screen.getByLabelText("Current path")).toHaveTextContent("/internships/history");
    expect(screen.getByRole("link", { name: "Internship" })).toHaveAttribute("aria-current", "page");
  });

  it("marks Skills & Learning as the current More destination", () => {
    renderNavigation("/skills");

    expect(screen.getByRole("button", { name: "More navigation options, current section" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "More navigation options, current section" }));
    expect(within(screen.getByRole("navigation", { name: "More navigation" })).getByRole("link", { name: "Skills & Learning" })).toHaveAttribute("aria-current", "page");
  });

  it("marks Goals & Milestones as the current More destination", () => {
    renderNavigation("/goals");

    expect(screen.getByRole("button", { name: "More navigation options, current section" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "More navigation options, current section" }));
    expect(within(screen.getByRole("navigation", { name: "More navigation" })).getByRole("link", { name: "Goals & Milestones" })).toHaveAttribute("aria-current", "page");
  });
});
