import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { AppSelect } from "./AppSelect";

beforeAll(() => {
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: { configurable: true, value: () => false },
    releasePointerCapture: { configurable: true, value: () => {} },
    scrollIntoView: { configurable: true, value: vi.fn() },
    setPointerCapture: { configurable: true, value: () => {} }
  });
});

describe("AppSelect", () => {
  afterEach(cleanup);

  it("supports keyboard selection and controlled change events", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    function ControlledSelect() {
      const [value, setValue] = useState("open");
      return (
        <>
          <AppSelect
            aria-label="Task status"
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setValue(event.target.value);
            }}
          >
            <option value="open">Open</option>
            <option value="done">Done</option>
          </AppSelect>
          <output>{value}</output>
        </>
      );
    }

    render(<ControlledSelect />);

    const trigger = screen.getByRole("combobox", { name: "Task status" });
    await user.click(trigger);
    await user.keyboard("{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalledWith("done");
    expect(screen.getByText("done")).toBeInTheDocument();
    expect(trigger).toHaveTextContent("Done");
  });

  it("closes on Escape without changing the selection", async () => {
    const user = userEvent.setup();
    render(
      <AppSelect aria-label="Priority" defaultValue="medium">
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </AppSelect>
    );

    const trigger = screen.getByRole("combobox", { name: "Priority" });
    await user.click(trigger);
    expect(screen.getByRole("option", { name: "High" })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("option", { name: "High" })).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("Medium");
  });

  it("preserves empty-string options and native form data", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <form aria-label="Milestone form">
        <AppSelect name="goalId" defaultValue="goal-1" onChange={(event) => onChange(event.target.value)}>
          <option value="">No linked goal</option>
          <option value="goal-1">First goal</option>
        </AppSelect>
      </form>
    );

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "No linked goal" }));

    expect(onChange).toHaveBeenCalledWith("");
    const form = screen.getByRole("form", { name: "Milestone form" }) as HTMLFormElement;
    expect(new FormData(form).get("goalId")).toBe("");
  });
});
