import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ConfirmProvider, useConfirm } from "./ConfirmProvider";

function ConfirmationTrigger() {
  const confirm = useConfirm();
  const [result, setResult] = useState("pending");

  return (
    <>
      <button type="button" onClick={async () => {
        setResult((await confirm({
          title: "Delete this record?",
          message: "This action cannot be undone.",
          confirmLabel: "Delete",
          tone: "danger"
        })) ? "confirmed" : "cancelled");
      }}>
        Open confirmation
      </button>
      <output>{result}</output>
    </>
  );
}

describe("ConfirmProvider", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders a labelled dialog and resolves false when cancelled with Escape", async () => {
    render(<ConfirmProvider><ConfirmationTrigger /></ConfirmProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open confirmation" }));

    const dialog = screen.getByRole("alertdialog", { name: "Delete this record?" });
    expect(dialog).toHaveAttribute("aria-describedby");
    fireEvent(dialog, new Event("cancel", { cancelable: true }));

    await waitFor(() => expect(screen.getByText("cancelled")).toBeInTheDocument());
  });

  it("resolves true when the destructive action is confirmed", async () => {
    render(<ConfirmProvider><ConfirmationTrigger /></ConfirmProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open confirmation" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.getByText("confirmed")).toBeInTheDocument());
  });
});
