import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { DEFAULT_THEME_KEY, THEMES } from "../constants/colors";
import { triggerHaptic } from "../lib/utils";

const THEME_STORAGE_KEY = "wallet_app_theme";
const LEGACY_LIGHT_THEMES = new Set(["sunset", "nordic", "coffee", "forest", "purple", "ocean"]);

function normalizeThemeKey(rawKey) {
  if (rawKey === "light" || LEGACY_LIGHT_THEMES.has(rawKey)) return "light";
  if (rawKey === "dark" || rawKey === "midnight" || rawKey === "aurora") return "dark";
  return DEFAULT_THEME_KEY;
}

const ThemeContext = createContext({
  themeKey: DEFAULT_THEME_KEY,
  colors: THEMES[DEFAULT_THEME_KEY],
  isDark: true,
  setTheme: () => {},
  toggleTheme: () => {},
  cycleTheme: () => {},
});

async function readStoredTheme() {
  try {
    if (Platform.OS === "web") {
      return typeof window !== "undefined" ? window.localStorage?.getItem(THEME_STORAGE_KEY) : null;
    }
    return await SecureStore.getItemAsync(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function writeStoredTheme(key) {
  try {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage?.setItem(THEME_STORAGE_KEY, key);
      }
      return;
    }
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, key);
  } catch {
    // Ignore storage persistence errors
  }
}

/**
 * Provide live-switchable Dark/Light mode colors persisted across sessions.
 */
export function ThemeProvider({ children }) {
  const [themeKey, setThemeKey] = useState(DEFAULT_THEME_KEY);

  useEffect(() => {
    let mounted = true;
    readStoredTheme().then((saved) => {
      if (!mounted || !saved) return;
      const normalized = normalizeThemeKey(saved);
      setThemeKey(normalized);
      if (normalized !== saved) {
        writeStoredTheme(normalized);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setTheme = useCallback((nextKey) => {
    if (!THEMES[nextKey]) return;
    setThemeKey(nextKey);
    triggerHaptic("light");
    writeStoredTheme(nextKey);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeKey((current) => {
      const next = current === "dark" ? "light" : "dark";
      triggerHaptic("light");
      writeStoredTheme(next);
      return next;
    });
  }, []);

  const activeColors = THEMES[themeKey] || THEMES[DEFAULT_THEME_KEY];

  return (
    <ThemeContext.Provider
      value={{
        themeKey,
        colors: activeColors,
        isDark: Boolean(activeColors.isDark),
        setTheme,
        toggleTheme,
        cycleTheme: toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
