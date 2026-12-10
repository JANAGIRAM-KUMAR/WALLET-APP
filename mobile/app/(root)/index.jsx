import { useAuth, useUser } from "@clerk/clerk-expo";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Text,
  View,
  Image,
  TouchableOpacity,
  FlatList,
  RefreshControl,
} from "react-native";
import { SignOutButton } from "@/components/SignOutButton";
import { useTransactions } from "@/hooks/useTransactions.js";
import { useCallback, useMemo, useState } from "react";
import PageLoader from "../../components/PageLoader";
import { createHomeStyles } from "../../assets/styles/home.styles";
import { useTheme } from "../../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { BalanceCard } from "../../components/BalanceCard";
import { TransactionItem } from "../../components/TransactionItem";
import { NoTransactionsFound } from "../../components/NoTransactionFound";
import { ThemeToggleButton } from "../../components/ThemeToggleButton";
import { StatementModal } from "../../components/StatementModal";
import { confirmAction, triggerHaptic } from "../../lib/utils";
import { extractTransactionDate } from "../../lib/statement";

export default function Page() {
  const { user } = useUser();
  const { getToken } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createHomeStyles(colors), [colors]);
  const [refreshing, setRefreshing] = useState(false);
  const [statementVisible, setStatementVisible] = useState(false);

  const {
    transactions,
    summary,
    isLoading,
    isSyncing,
    deletingId,
    error,
    loadData,
    deleteTransaction,
  } = useTransactions();

  const onRefresh = async () => {
    setRefreshing(true);
    triggerHaptic("light");
    await loadData({ silent: true });
    setRefreshing(false);
  };

  useFocusEffect(
    useCallback(() => {
      loadData({ silent: true });
    }, [loadData])
  );

  const handleEdit = (item) => {
    router.push({
      pathname: "/create",
      params: {
        id: String(item.id),
        title: item.title,
        amount: String(item.amount),
        category: item.category,
        created_at: extractTransactionDate(item.created_at),
      },
    });
  };

  const handleDelete = (id) => {
    confirmAction(
      "Delete Transaction",
      "Are you sure you want to delete this transaction?",
      "Delete",
      () => deleteTransaction(id)
    );
  };

  if (!user || (isLoading && !refreshing && transactions.length === 0 && !error)) {
    return <PageLoader />;
  }

  const rawMetadataUsername =
    typeof user?.unsafeMetadata?.username === "string" ? user.unsafeMetadata.username.trim() : "";
  const username =
    user?.username ||
    rawMetadataUsername ||
    user?.firstName ||
    user?.emailAddresses?.[0]?.emailAddress?.split("@")?.[0] ||
    "User";

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.headerLogo}
              resizeMode="contain"
            />
            <View style={styles.welcomeContainer}>
              <Text style={styles.welcomeText}>Welcome,</Text>
              <Text style={styles.usernameText} numberOfLines={1} ellipsizeMode="tail">
                {username}
              </Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.addButton} onPress={() => router.push("/create")}>
              <Ionicons name="add" size={20} color={colors.white} />
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
            <ThemeToggleButton />
            <SignOutButton />
          </View>
        </View>
        <BalanceCard summary={summary} />

        {error ? (
          <View style={styles.errorCard}>
            <View style={styles.errorCardLeft}>
              <Ionicons name="cloud-offline-outline" size={20} color={colors.expense} />
              <Text style={styles.errorCardText}>{error}</Text>
            </View>
            <TouchableOpacity style={styles.retryButton} onPress={() => loadData()}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.transactionsHeaderContainer}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            {isSyncing && !refreshing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : null}
          </View>
          <TouchableOpacity
            style={styles.statementButton}
            onPress={() => {
              triggerHaptic("light");
              setStatementVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Download account statement"
          >
            <Ionicons name="document-text-outline" size={15} color={colors.primary} />
            <Text style={styles.statementButtonText}>Statement</Text>
          </TouchableOpacity>
        </View>
      </View>
      <FlatList
        style={styles.transactionsList}
        contentContainerStyle={styles.transactionsListContent}
        data={transactions}
        keyExtractor={(item, index) => (item?.id != null ? String(item.id) : String(index))}
        renderItem={({ item }) => (
          <TransactionItem
            item={item}
            onEdit={handleEdit}
            onDelete={handleDelete}
            isDeleting={deletingId === item.id}
          />
        )}
        ListEmptyComponent={<NoTransactionsFound />}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      />
      <StatementModal
        visible={statementVisible}
        onClose={() => setStatementVisible(false)}
        userId={user?.id}
        getToken={getToken}
        accountLabel={username}
        transactions={transactions}
      />
    </View>
  );
}