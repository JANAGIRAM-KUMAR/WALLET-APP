import { useMemo } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createAuthStyles } from "../assets/styles/auth.styles";
import { useTheme } from "../context/ThemeContext";

/**
 * Dismissible inline feedback banner for authentication forms (error or success).
 */
export const ErrorBanner = ({ message, variant = "error", onDismiss }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createAuthStyles(colors), [colors]);

  if (!message) return null;

  const isSuccess = variant === "success";

  return (
    <View style={[styles.errorBox, isSuccess && styles.successBox]}>
      <Ionicons
        name={isSuccess ? "checkmark-circle" : "alert-circle"}
        size={20}
        color={isSuccess ? colors.income : colors.expense}
      />
      <Text style={styles.errorText}>{message}</Text>
      {onDismiss ? (
        <TouchableOpacity onPress={onDismiss} hitSlop={8}>
          <Ionicons name="close" size={20} color={colors.textLight} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};
