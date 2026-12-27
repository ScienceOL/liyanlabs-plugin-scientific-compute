import type { ButtonHTMLAttributes, ReactNode } from "react";

export function getLocale(): string;

export function useTranslation(): {
  i18n: { resolvedLanguage?: string };
};

export type ButtonVariant =
  | "default"
  | "accent"
  | "destructive"
  | "warning"
  | "outline"
  | "secondary"
  | "soft"
  | "ghost"
  | "link";

export type ButtonSize =
  | "default"
  | "standard"
  | "xs"
  | "sm"
  | "sm-wide"
  | "md"
  | "lg"
  | "icon"
  | "icon-sm"
  | "icon-lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button(props: ButtonProps): ReactNode;

export interface StatefulButtonProps extends Omit<ButtonProps, "children"> {
  state?: "idle" | "loading" | "success" | "error";
  children: ReactNode;
  loadingText?: ReactNode;
  successText?: ReactNode;
  errorText?: ReactNode;
  icon?: ReactNode;
}

export function StatefulButton(props: StatefulButtonProps): ReactNode;

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children?: ReactNode;
}

export function Select(props: SelectProps): ReactNode;

export interface SelectTriggerProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "sm" | "default";
}

export function SelectTrigger(props: SelectTriggerProps): ReactNode;

export interface SelectContentProps {
  className?: string;
  children?: ReactNode;
}

export function SelectContent(props: SelectContentProps): ReactNode;

export interface SelectItemProps {
  value: string;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectItem(props: SelectItemProps): ReactNode;

export interface SelectValueProps {
  placeholder?: string;
}

export function SelectValue(props: SelectValueProps): ReactNode;
