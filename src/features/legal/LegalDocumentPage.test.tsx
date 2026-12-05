import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LegalDocumentPage } from "./LegalDocumentPage";

describe("public legal documents", () => {
  it("renders the effective version and navigable contents without authentication", () => {
    render(
      <MemoryRouter initialEntries={["/legal/privacy"]}>
        <Routes>
          <Route path="/legal/:documentId" element={<LegalDocumentPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByText("Version 0.1.0")).toBeInTheDocument();
    expect(screen.getByText("PUBLISHED · EFFECTIVE")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "At a glance" })).toBeInTheDocument();
    expect(screen.getByText("Summarizes account, internship and activity data the app may process.")).toBeInTheDocument();
    expect(screen.getAllByText("2026-12-05")).toHaveLength(3);
    expect(screen.queryByText("This document is a draft generated from the current application implementation.")).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Document contents" })).toHaveTextContent("Information handled");
    const relatedDocuments = document.querySelector<HTMLDetailsElement>(".legal-document__mobile-related");
    expect(relatedDocuments).toBeInstanceOf(HTMLDetailsElement);
    if (!relatedDocuments) throw new Error("Mobile related documents disclosure is missing");
    expect(relatedDocuments.open).toBe(false);
    expect(screen.getAllByRole("link", { name: "Cookies and Local Storage Policy" }).some(
      (link) => link.getAttribute("href") === "/legal/cookies"
    )).toBe(true);
  });
});
