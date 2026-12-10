import { ClerkProvider } from "@clerk/clerk-expo";
import { Slot } from "expo-router";
import { tokenCache } from "@clerk/clerk-expo/token-cache";
import SafeScreen from "@/components/SafeScreen";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { COLORS } from "@/constants/colors";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

function AppShell() {
  const { colors } = useTheme();
  return (
    <>
      <SafeScreen>
        <Slot />
      </SafeScreen>
      <StatusBar style={colors.isDark ? "light" : "dark"} />
    </>
  );
}

export default function RootLayout() {
  if (!publishableKey) {
    return (
      <ThemeProvider>
        <SafeScreen>
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: COLORS.expense, textAlign: "center" }}>
              Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in environment configuration.
            </Text>
          </View>
        </SafeScreen>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
        <AppShell />
      </ClerkProvider>
    </ThemeProvider>
  );
}
