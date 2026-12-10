import { useMemo } from "react";
import { ActivityIndicator, View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createHomeStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { formatDate, formatINR, parseSafeAmount } from "../lib/utils";

// Map categories to their respective icons
const CATEGORY_ICONS = {
  "Food & Drinks": "fast-food",
  Shopping: "cart",
  Transportation: "car",
  Entertainment: "film",
  Bills: "receipt",
  Income: "cash",
  Other: "ellipsis-horizontal",
};

export const TransactionItem = ({ item, onEdit, onDelete, isDeleting = false }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createHomeStyles(colors), [colors]);
  const numericAmount = parseSafeAmount(item.amount);
  const isIncome = numericAmount > 0;
  const isOptimistic = String(item.id).startsWith("optimistic-");
  const iconName = CATEGORY_ICONS[item.category] || "pricetag-outline";

  return (
    <View style={styles.transactionCard}>
      <TouchableOpacity
        style={styles.transactionContent}
        onPress={() => onEdit?.(item)}
        disabled={!onEdit || isOptimistic || isDeleting}
        activeOpacity={0.7}
        accessibilityLabel={`Edit ${item.title}`}
      >
        <View style={styles.categoryIconContainer}>
          <Ionicons name={iconName} size={22} color={isIncome ? colors.income : colors.expense} />
        </View>
        <View style={styles.transactionLeft}>
          <Text style={styles.transactionTitle} numberOfLines={1} ellipsizeMode="tail">
            {item.title}
          </Text>
          <Text style={styles.transactionCategory} numberOfLines={1}>
            {item.category}
          </Text>
        </View>
        <View style={styles.transactionRight}>
          <Text
            style={[styles.transactionAmount, { color: isIncome ? colors.income : colors.expense }]}
            numberOfLines={1}
          >
            {isIncome ? "+" : "-"}{formatINR(Math.abs(numericAmount))}
          </Text>
          <Text style={styles.transactionDate}>
            {isOptimistic ? "Syncing..." : formatDate(item.created_at)}
          </Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.deleteButton, (isDeleting || isOptimistic) && styles.deleteButtonDisabled]}
        onPress={() => onDelete(item.id)}
        disabled={isDeleting || isOptimistic}
        accessibilityLabel={`Delete ${item.title}`}
      >
        {isDeleting ? (
          <ActivityIndicator size="small" color={colors.expense} />
        ) : (
          <Ionicons name="trash-outline" size={20} color={colors.expense} />
        )}
      </TouchableOpacity>
    </View>
  );
};