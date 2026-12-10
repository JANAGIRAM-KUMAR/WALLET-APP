// constants/colors.js

const darkTheme = {
  name: "Dark",
  isDark: true,
  primary: "#6366F1",
  background: "#0B0E1A",
  text: "#F8FAFC",
  border: "#252E4A",
  white: "#FFFFFF",
  surface: "#1B2238",
  surfaceMuted: "#1E2642",
  textLight: "#8B97B8",
  expense: "#FB7185",
  income: "#34D399",
  card: "#14192B",
  shadow: "#000000",
  dangerBg: "#2D1622",
  dangerBorder: "#7F293F",
  successBg: "#112D28",
};

const lightTheme = {
  name: "Light",
  isDark: false,
  primary: "#4F46E5",
  background: "#F4F6FB",
  text: "#0F172A",
  border: "#E2E8F0",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF2FF",
  textLight: "#64748B",
  expense: "#E11D48",
  income: "#059669",
  card: "#FFFFFF",
  shadow: "#0F172A",
  dangerBg: "#FFF1F2",
  dangerBorder: "#FECDD3",
  successBg: "#ECFDF5",
};

export const THEMES = {
  dark: darkTheme,
  light: lightTheme,
};

export const DEFAULT_THEME_KEY = "dark";

// Active default palette (Midnight Indigo dark fintech theme)
export const COLORS = THEMES[DEFAULT_THEME_KEY];
