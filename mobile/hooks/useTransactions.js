import { useState, useCallback } from "react";
import { API_URL } from "../constants/api.js";
import { parseSafeAmount, showAlert, triggerHaptic } from "../lib/utils.js";

const INITIAL_SUMMARY = {
  balance: 0,
  income: 0,
  expenses: 0,
};

const REQUEST_TIMEOUT_MS = 15000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Manage transaction list, balance summary, error state, and CRUD actions for a signed-in user.
 */
export const useTransactions = (userId) => {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(INITIAL_SUMMARY);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  const fetchTransactions = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/transactions/${userId}`);
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data)) {
      throw new Error(data?.message || "Failed to load transactions");
    }
    setTransactions(data);
  }, [userId]);

  const fetchSummary = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/transactions/summary/${userId}`);
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || typeof data !== "object") {
      throw new Error(data?.message || "Failed to load transaction summary");
    }
    setSummary({
      balance: parseSafeAmount(data.balance),
      income: parseSafeAmount(data.income),
      expenses: parseSafeAmount(data.expenses),
    });
  }, [userId]);

  const loadData = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await Promise.all([fetchTransactions(), fetchSummary()]);
    } catch (err) {
      const message =
        err?.name === "AbortError"
          ? "Request timed out while contacting the server."
          : err?.message || "Unable to load transactions. Please try again.";
      setError(message);
      console.error("Error loading data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [fetchTransactions, fetchSummary, userId]);

  const deleteTransaction = async (transactionId) => {
    if (deletingId) return;
    setDeletingId(transactionId);
    triggerHaptic("light");

    try {
      const response = await fetchWithTimeout(`${API_URL}/transactions/${transactionId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to delete transaction");
      }
      await loadData();
      triggerHaptic("success");
      showAlert("Success", "Transaction deleted successfully");
    } catch (err) {
      const message =
        err?.name === "AbortError"
          ? "Request timed out while deleting transaction."
          : err?.message || "Failed to delete transaction";
      triggerHaptic("error");
      showAlert("Error", message);
      console.error("Error deleting transaction:", err);
    } finally {
      setDeletingId(null);
    }
  };

  return { transactions, summary, isLoading, deletingId, error, loadData, deleteTransaction };
};