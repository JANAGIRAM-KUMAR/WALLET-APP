import Constants from "expo-constants";
import { Platform } from "react-native";

const PRODUCTION_FALLBACK_URL = "https://wallet-app-x8zf.onrender.com/api";

function resolveApiUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured && configured !== "auto") {
    return configured;
  }

  if (__DEV__) {
    const hostUri =
      Constants.expoConfig?.hostUri ||
      Constants.manifest2?.extra?.expoGo?.debuggerHost;
    if (hostUri) {
      const host = hostUri.split(":")[0];
      if (host) {
        return `http://${host}:5001/api`;
      }
    }
    if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.hostname) {
      return `http://${window.location.hostname}:5001/api`;
    }
    return Platform.OS === "android"
      ? "http://10.0.2.2:5001/api"
      : "http://localhost:5001/api";
  }

  return PRODUCTION_FALLBACK_URL;
}

export const API_URL = resolveApiUrl();