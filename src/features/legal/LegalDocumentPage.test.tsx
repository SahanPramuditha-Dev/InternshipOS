import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LegalDocumentPage } from "./LegalDocumentPage";

describe("public legal documents", () => {
  it("renders a versioned draft and navigable contents without authentication", () => {
    render(
      <MemoryRouter initialEntries={["/legal/privacy"]}>
        <Routes>
          <Route path="/legal/:documentId" element={<LegalDocumentPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByText("Version 0.1.0")).toBeInTheDocument();
    expect(screen.getByText("DRAFT - NOT EFFECTIVE")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Document contents" })).toHaveTextContent("Information handled");
    expect(screen.getAllByRole("link", { name: "Cookies and Local Storage Policy" }).some(
      (link) => link.getAttribute("href") === "/legal/cookies"
    )).toBe(true);
  });
});
