import { useAuth, useUser } from "@clerk/clerk-expo";
import { Redirect } from "expo-router";
import { Stack } from "expo-router/stack";
import PageLoader from "@/components/PageLoader";
import { TransactionsProvider } from "@/context/TransactionsContext";

export default function Layout() {
  const { user, isSignedIn, isLoaded } = useUser();
  const { getToken } = useAuth();

  if (!isLoaded) return <PageLoader />;
  if (!isSignedIn) return <Redirect href={"/sign-in"} />;

  return (
    <TransactionsProvider userId={user?.id} getToken={getToken}>
      <Stack screenOptions={{ headerShown: false }} />
    </TransactionsProvider>
  );
}