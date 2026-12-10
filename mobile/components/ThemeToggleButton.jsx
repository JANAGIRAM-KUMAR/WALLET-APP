import { useMemo } from "react";
import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { createHomeStyles } from "../assets/styles/home.styles";

/**
 * Header appearance button that switches strictly between Dark and Light modes.
 */
export const ThemeToggleButton = () => {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => createHomeStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.iconButton}
      onPress={toggleTheme}
      accessibilityRole="button"
      accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <Ionicons
        name={isDark ? "sunny-outline" : "moon-outline"}
        size={20}
        color={isDark ? "#FBBF24" : colors.primary}
      />
    </TouchableOpacity>
  );
};
