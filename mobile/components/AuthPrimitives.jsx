import React, { forwardRef, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createAuthStyles } from "../assets/styles/auth.styles";
import { useTheme } from "../context/ThemeContext";

/**
 * Primary auth action button with instant loading feedback and disabled state.
 */
export const AuthButton = ({
  title,
  loadingTitle,
  loading = false,
  disabled = false,
  onPress,
  style,
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createAuthStyles(colors), [colors]);
  const isDisabled = loading || disabled;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
      style={[styles.button, isDisabled && styles.buttonDisabled, style]}
    >
      {loading ? (
        <View style={styles.buttonLoadingContent}>
          <ActivityIndicator size="small" color={colors.white} />
          <Text style={styles.buttonText}>{loadingTitle || title}</Text>
        </View>
      ) : (
        <Text style={styles.buttonText}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};

/**
 * Styled auth input with leading icon, focus ring, error state, and optional password toggle.
 */
export const AuthInput = forwardRef(
  ({ iconName, hasError = false, isPassword = false, style, ...textInputProps }, ref) => {
    const { colors } = useTheme();
    const styles = useMemo(() => createAuthStyles(colors), [colors]);
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    return (
      <View
        style={[
          styles.inputWrapper,
          isFocused && styles.inputFocused,
          hasError && styles.errorInput,
          style,
        ]}
      >
        {iconName ? (
          <Ionicons
            name={iconName}
            size={20}
            color={hasError ? colors.expense : isFocused ? colors.primary : colors.textLight}
            style={styles.inputIcon}
          />
        ) : null}
        <TextInput
          ref={ref}
          style={styles.inputField}
          placeholderTextColor={colors.textLight}
          secureTextEntry={isPassword && !showPassword}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          {...textInputProps}
        />
        {isPassword ? (
          <TouchableOpacity
            onPress={() => setShowPassword((prev) => !prev)}
            hitSlop={8}
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
          >
            <Ionicons
              name={showPassword ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={colors.textLight}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }
);

AuthInput.displayName = "AuthInput";

const OTP_LENGTH = 6;

/**
 * 6-digit segmented OTP input backed by an accessible numeric/one-time-code TextInput.
 */
export const OtpCodeInput = ({ value, onChangeText, onComplete, hasError = false, editable = true }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createAuthStyles(colors), [colors]);
  const inputRef = useRef(null);
  const [isFocused, setIsFocused] = useState(false);
  const digits = value.replace(/\D/g, "").slice(0, OTP_LENGTH);

  const handleChange = (raw) => {
    const cleaned = raw.replace(/\D/g, "").slice(0, OTP_LENGTH);
    onChangeText(cleaned);
    if (cleaned.length === OTP_LENGTH && onComplete) {
      onComplete(cleaned);
    }
  };

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      style={styles.otpWrapper}
      accessibilityRole="none"
    >
      <TextInput
        ref={inputRef}
        value={digits}
        onChangeText={handleChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={OTP_LENGTH}
        editable={editable}
        caretHidden
        autoFocus
        style={styles.otpHiddenInput}
        accessibilityLabel="6-digit verification code"
      />
      <View style={styles.otpBoxesRow}>
        {Array.from({ length: OTP_LENGTH }, (_, index) => {
          const char = digits[index] || "";
          const isCurrent =
            isFocused && (index === digits.length || (digits.length === OTP_LENGTH && index === OTP_LENGTH - 1));
          return (
            <View
              key={index}
              style={[
                styles.otpCell,
                char ? styles.otpCellFilled : null,
                isCurrent ? styles.otpCellActive : null,
                hasError ? styles.errorInput : null,
              ]}
            >
              <Text style={styles.otpCellText}>{char}</Text>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
};
