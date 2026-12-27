import type { ReactNode } from "react";

export function getLocale(): string;

export function useTranslation(): {
  i18n: { resolvedLanguage?: string };
};

export type StyleValue =
  | Record<string, unknown>
  | false
  | null
  | undefined
  | ReadonlyArray<StyleValue>;

export interface LayoutChangeEvent {
  nativeEvent: {
    layout: {
      width: number;
      height: number;
      x: number;
      y: number;
    };
  };
}

export interface ViewProps {
  style?: StyleValue;
  children?: ReactNode;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  accessibilityRole?: string;
  accessibilityLabel?: string;
}

export function View(props: ViewProps): ReactNode;

export interface TextProps {
  style?: StyleValue;
  children?: ReactNode;
  numberOfLines?: number;
  selectable?: boolean;
  accessibilityRole?: string;
}

export function Text(props: TextProps): ReactNode;

export interface ScrollViewProps {
  style?: StyleValue;
  contentContainerStyle?: StyleValue;
  horizontal?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  keyboardShouldPersistTaps?: "always" | "never" | "handled";
  automaticallyAdjustKeyboardInsets?: boolean;
  children?: ReactNode;
}

export function ScrollView(props: ScrollViewProps): ReactNode;

export interface PressableProps {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleValue;
  testID?: string;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  accessibilityState?: {
    selected?: boolean;
    disabled?: boolean;
    busy?: boolean;
    expanded?: boolean;
  };
  children?: ReactNode;
}

export function Pressable(props: PressableProps): ReactNode;

export const StyleSheet: {
  create<Styles extends Record<string, Record<string, unknown>>>(
    styles: Styles,
  ): Styles;
  hairlineWidth: number;
};

export interface NativeColors {
  surface: string;
  surfaceRaised: string;
  text: string;
  textSecondary: string;
  success: string;
  error: string;
  warning: string;
  separator: string;
  accent: string;
  accentForeground: string;
}

export function useThemeColors(): {
  colors: NativeColors;
  isDark: boolean;
};

export function useWindowDimensions(): {
  width: number;
  height: number;
  scale: number;
  fontScale: number;
};
