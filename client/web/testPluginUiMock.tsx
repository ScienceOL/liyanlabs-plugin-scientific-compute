import React, { createContext, useContext } from "react";

let currentLocale = "en";

export function setTestLocale(locale: string) {
  currentLocale = locale;
}

export function getLocale() {
  return currentLocale;
}

export function useTranslation() {
  return { i18n: { resolvedLanguage: currentLocale } };
}

export function Button({
  children,
  variant: _variant,
  size: _size,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: string;
  size?: string;
}) {
  return <button {...rest}>{children}</button>;
}

export function StatefulButton({
  children,
  state,
  loadingText,
  errorText,
  successText,
  variant: _variant,
  size: _size,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  state?: string;
  loadingText?: React.ReactNode;
  errorText?: React.ReactNode;
  successText?: React.ReactNode;
  variant?: string;
  size?: string;
}) {
  const label =
    state === "loading"
      ? (loadingText ?? children)
      : state === "error"
        ? (errorText ?? children)
        : state === "success"
          ? (successText ?? children)
          : children;
  return <button {...rest}>{label}</button>;
}

const SelectContext = createContext<{
  value?: string;
  onValueChange?: (value: string) => void;
}>({});

export function Select({
  value,
  onValueChange,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
}) {
  let triggerLabel: string | undefined;
  const items: Array<{ value: string; label: React.ReactNode }> = [];

  function collect(nodes: React.ReactNode) {
    React.Children.forEach(nodes, (child) => {
      if (!React.isValidElement(child)) return;
      const props = child.props as Record<string, unknown>;
      if (
        child.type === SelectTrigger &&
        typeof props["aria-label"] === "string"
      ) {
        triggerLabel = props["aria-label"];
      }
      if (child.type === SelectItem && typeof props.value === "string") {
        items.push({
          value: props.value,
          label: props.children as React.ReactNode,
        });
      }
      if (props.children) collect(props.children as React.ReactNode);
    });
  }
  collect(children);

  return (
    <SelectContext.Provider value={{ value, onValueChange }}>
      <select
        aria-label={triggerLabel}
        value={value ?? ""}
        onChange={(event) => onValueChange?.(event.target.value)}
      >
        {items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </SelectContext.Provider>
  );
}

export function SelectTrigger({
  children,
}: {
  children?: React.ReactNode;
  size?: string;
  "aria-label"?: string;
}) {
  return <>{children}</>;
}

export function SelectContent({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

export function SelectItem({
  children,
}: {
  value: string;
  children?: React.ReactNode;
}) {
  return <>{children}</>;
}

export function SelectValue({ placeholder }: { placeholder?: string }) {
  const ctx = useContext(SelectContext);
  return <>{ctx.value || placeholder}</>;
}
