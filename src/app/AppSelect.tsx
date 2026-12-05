import { Children, isValidElement, useEffect, useRef, useState, type ChangeEventHandler, type OptionHTMLAttributes, type ReactNode } from "react";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

type AppSelectProps = {
  children: ReactNode;
  className?: string;
  defaultValue?: string | number;
  disabled?: boolean;
  form?: string;
  id?: string;
  name?: string;
  onChange?: ChangeEventHandler<HTMLSelectElement>;
  required?: boolean;
  value?: string | number;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  title?: string;
};

type OptionProps = OptionHTMLAttributes<HTMLOptionElement>;

function optionText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(optionText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return optionText(node.props.children);
  return "";
}

export function AppSelect({
  children,
  className,
  defaultValue,
  disabled = false,
  form,
  id,
  name,
  onChange,
  required = false,
  value,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  title
}: AppSelectProps) {
  const nativeSelectRef = useRef<HTMLSelectElement>(null);
  const options = Children.toArray(children).flatMap((child, index) => {
    if (!isValidElement<OptionProps>(child) || child.type !== "option") return [];
    const label = child.props.children;
    const text = optionText(label);
    return [{
      key: `option-${index}`,
      value: String(child.props.value ?? text),
      label,
      text,
      disabled: child.props.disabled ?? false
    }];
  });
  const initialValue = defaultValue === undefined
    ? options.find((option) => !option.disabled)?.value ?? ""
    : String(defaultValue);
  const [uncontrolledValue, setUncontrolledValue] = useState(initialValue);
  const selectedValue = value === undefined ? uncontrolledValue : String(value);
  const selectedIndex = options.findIndex((option) => option.value === selectedValue);
  const radixValue = selectedIndex < 0 ? "" : options[selectedIndex].key;

  useEffect(() => {
    if (value !== undefined) return;
    const formElement = nativeSelectRef.current?.form;
    if (!formElement) return;
    const resetValue = initialValue;
    const handleReset = () => setUncontrolledValue(resetValue);
    formElement.addEventListener("reset", handleReset);
    return () => formElement.removeEventListener("reset", handleReset);
  }, [initialValue, value]);

  const handleValueChange = (key: string) => {
    const selectedOption = options.find((option) => option.key === key);
    if (!selectedOption || selectedOption.disabled || disabled || selectedOption.value === selectedValue) return;
    if (value === undefined) setUncontrolledValue(selectedOption.value);

    const nativeSelect = nativeSelectRef.current;
    if (!nativeSelect) throw new Error("AppSelect form control is unavailable.");
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    if (!valueSetter) throw new Error("The browser does not support select value updates.");
    valueSetter.call(nativeSelect, selectedOption.value);
    nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    <div className="app-select">
      <Select.Root value={radixValue} onValueChange={handleValueChange} disabled={disabled}>
        <Select.Trigger
          id={id}
          className={`app-select__trigger${className ? ` ${className}` : ""}`}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid}
          aria-required={required || undefined}
          title={title}
        >
          <Select.Value className="app-select__value" />
          <Select.Icon className="app-select__icon" aria-hidden="true"><ChevronDown size={16} /></Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            className="app-select__content"
            position="popper"
            align="start"
            sideOffset={5}
            collisionPadding={8}
          >
            <Select.ScrollUpButton className="app-select__scroll-button" aria-hidden="true">
              <ChevronUp size={16} />
            </Select.ScrollUpButton>
            <Select.Viewport className="app-select__viewport">
              {options.map((option) => (
                <Select.Item
                  key={option.key}
                  className="app-select__item"
                  value={option.key}
                  disabled={option.disabled}
                  textValue={option.text}
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="app-select__indicator" aria-hidden="true">
                    <Check size={16} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="app-select__scroll-button" aria-hidden="true">
              <ChevronDown size={16} />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
      <select
        ref={nativeSelectRef}
        className="app-select__native"
        id={id ? `${id}-value` : undefined}
        name={name}
        form={form}
        value={selectedValue}
        disabled={disabled}
        required={required}
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => onChange?.(event)}
      >
        {children}
      </select>
    </div>
  );
}
