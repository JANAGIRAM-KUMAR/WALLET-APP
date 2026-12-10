import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { API_URL } from "../constants/api.js";
import { extractTransactionDate, toIsoDateString } from "../lib/statement.js";
import { parseSafeAmount, showAlert, triggerHaptic } from "../lib/utils.js";

const INITIAL_SUMMARY = {
  balance: 0,
  income: 0,
  expenses: 0,
};

const REQUEST_TIMEOUT_MS = 15000;

const TransactionsContext = createContext(null);

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function adjustSummary(summary, previousAmount, nextAmount) {
  const prev = parseSafeAmount(previousAmount);
  const next = parseSafeAmount(nextAmount);
  const balance = parseSafeAmount(summary?.balance) - prev + next;
  const income =
    parseSafeAmount(summary?.income) - (prev > 0 ? prev : 0) + (next > 0 ? next : 0);
  const expenses =
    parseSafeAmount(summary?.expenses) - (prev < 0 ? prev : 0) + (next < 0 ? next : 0);
  return { balance, income, expenses };
}

function normalizeSummary(data) {
  return {
    balance: parseSafeAmount(data?.balance),
    income: parseSafeAmount(data?.income),
    expenses: parseSafeAmount(data?.expenses),
  };
}

function sortTransactionsByDateDesc(list) {
  return [...list].sort((a, b) => {
    const dateCmp = extractTransactionDate(b?.created_at).localeCompare(
      extractTransactionDate(a?.created_at)
    );
    if (dateCmp !== 0) return dateCmp;
    const aOpt = String(a?.id || "").startsWith("optimistic-");
    const bOpt = String(b?.id || "").startsWith("optimistic-");
    if (aOpt !== bOpt) return bOpt ? 1 : -1;
    return Number(b?.id || 0) - Number(a?.id || 0);
  });
}

/**
 * Shared transaction store providing instant optimistic create/delete and background server sync.
 */
export function TransactionsProvider({ userId, getToken, children }) {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(INITIAL_SUMMARY);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  const hasLoadedRef = useRef(false);
  const inFlightSyncRef = useRef(false);
  const pendingMutationsRef = useRef(0);
  const transactionsRef = useRef([]);
  const getTokenRef = useRef(getToken);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const authFetch = useCallback(async (url, options = {}) => {
    const token = getTokenRef.current ? await getTokenRef.current() : null;
    const headers = {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    return fetchWithTimeout(url, { ...options, headers });
  }, []);

  useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);

  // Reset cache cleanly when user switches or signs out
  useEffect(() => {
    hasLoadedRef.current = false;
    pendingMutationsRef.current = 0;
    transactionsRef.current = [];
    setTransactions([]);
    setSummary(INITIAL_SUMMARY);
    setError(null);
    setIsLoading(Boolean(userId));
  }, [userId]);

  const fetchLegacyDashboard = useCallback(async () => {
    const [txRes, sumRes] = await Promise.all([
      authFetch(`${API_URL}/transactions/${userId}`),
      authFetch(`${API_URL}/transactions/summary/${userId}`),
    ]);
    const [txData, sumData] = await Promise.all([
      txRes.json().catch(() => null),
      sumRes.json().catch(() => null),
    ]);
    if (!txRes.ok || !Array.isArray(txData)) {
      throw new Error(txData?.message || "Failed to load transactions");
    }
    if (!sumRes.ok || !sumData || typeof sumData !== "object") {
      throw new Error(sumData?.message || "Failed to load transaction summary");
    }
    return { transactions: txData, summary: normalizeSummary(sumData) };
  }, [authFetch, userId]);

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!userId) {
        setIsLoading(false);
        return;
      }
      if (silent && (inFlightSyncRef.current || pendingMutationsRef.current > 0)) return;
      inFlightSyncRef.current = true;

      if (!silent && !hasLoadedRef.current) {
        setIsLoading(true);
      } else {
        setIsSyncing(true);
      }
      setError(null);

      try {
        let payload;
        const dashRes = await authFetch(`${API_URL}/transactions/dashboard/${userId}`);
        if (dashRes.status === 404) {
          payload = await fetchLegacyDashboard();
        } else {
          const dashData = await dashRes.json().catch(() => null);
          if (!dashRes.ok || !dashData || !Array.isArray(dashData.transactions)) {
            throw new Error(dashData?.message || "Failed to load transactions");
          }
          payload = {
            transactions: dashData.transactions,
            summary: normalizeSummary(dashData.summary),
          };
        }

        // Skip overwriting UI if an optimistic mutation started while this GET was in flight
        if (pendingMutationsRef.current === 0) {
          setTransactions(payload.transactions);
          setSummary(payload.summary);
        }
        hasLoadedRef.current = true;
      } catch (err) {
        const message =
          err?.name === "AbortError"
            ? "Request timed out while contacting the server."
            : err?.message || "Unable to load transactions. Please try again.";
        setError(message);
        console.error("Error loading data:", err);
      } finally {
        inFlightSyncRef.current = false;
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [authFetch, fetchLegacyDashboard, userId]
  );

  const createTransaction = useCallback(
    ({ title, amount, category, created_at }) => {
      if (!userId) return;

      const numericAmount = parseSafeAmount(amount);
      const txDate = created_at || toIsoDateString(new Date());
      const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticItem = {
        id: optimisticId,
        user_id: userId,
        title,
        amount: numericAmount.toFixed(2),
        category,
        created_at: txDate,
      };

      // Update UI immediately (< 1ms) so navigation back to Home shows the new item at once
      pendingMutationsRef.current += 1;
      setError(null);
      setTransactions((prev) => sortTransactionsByDateDesc([optimisticItem, ...prev]));
      setSummary((prev) => adjustSummary(prev, 0, numericAmount));
      setIsSyncing(true);

      // Persist to PostgreSQL in the background with automatic rollback on failure
      authFetch(`${API_URL}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          title,
          amount: numericAmount,
          category,
          created_at: txDate,
        }),
      })
        .then(async (response) => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.message || data.error || "Failed to save transaction");
          }
          setTransactions((prev) =>
            sortTransactionsByDateDesc(
              prev.map((item) => (item.id === optimisticId ? data : item))
            )
          );
        })
        .catch((err) => {
          // Roll back optimistic state if the backend rejected or failed the request
          setTransactions((prev) => prev.filter((item) => item.id !== optimisticId));
          setSummary((prev) => adjustSummary(prev, numericAmount, 0));
          const message =
            err?.name === "AbortError"
              ? "Saving transaction timed out. Please try again."
              : err?.message || "Failed to save transaction.";
          setError(message);
          triggerHaptic("error");
          showAlert("Could Not Save Transaction", message);
        })
        .finally(() => {
          pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
          if (pendingMutationsRef.current === 0) {
            setIsSyncing(false);
          }
        });
    },
    [authFetch, userId]
  );

  const updateTransaction = useCallback(
    ({ id, title, amount, category, created_at }) => {
      if (!userId || !id || String(id).startsWith("optimistic-")) return;

      const previousItem = transactionsRef.current.find((item) => String(item.id) === String(id));
      if (!previousItem) return;

      const numericAmount = parseSafeAmount(amount);
      const previousAmount = parseSafeAmount(previousItem.amount);
      pendingMutationsRef.current += 1;
      setError(null);
      setTransactions((prev) =>
        sortTransactionsByDateDesc(
          prev.map((item) =>
            String(item.id) === String(id)
              ? {
                  ...item,
                  title,
                  amount: numericAmount.toFixed(2),
                  category,
                  ...(created_at ? { created_at } : {}),
                }
              : item
          )
        )
      );
      setSummary((prev) => adjustSummary(prev, previousAmount, numericAmount));
      setIsSyncing(true);

      authFetch(`${API_URL}/transactions/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          title,
          amount: numericAmount,
          category,
          ...(created_at ? { created_at } : {}),
        }),
      })
        .then(async (response) => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.message || data.error || "Failed to update transaction");
          }
          setTransactions((prev) =>
            sortTransactionsByDateDesc(
              prev.map((item) => (String(item.id) === String(id) ? data : item))
            )
          );
        })
        .catch((err) => {
          // Roll back to previous row and summary if update fails
          setTransactions((prev) =>
            prev.map((item) => (String(item.id) === String(id) ? previousItem : item))
          );
          setSummary((prev) => adjustSummary(prev, numericAmount, previousAmount));
          const message =
            err?.name === "AbortError"
              ? "Updating transaction timed out. Please try again."
              : err?.message || "Failed to update transaction.";
          setError(message);
          triggerHaptic("error");
          showAlert("Could Not Update Transaction", message);
        })
        .finally(() => {
          pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
          if (pendingMutationsRef.current === 0) {
            setIsSyncing(false);
          }
        });
    },
    [authFetch, userId]
  );

  const deleteTransaction = useCallback(
    async (transactionId) => {
      if (deletingId || String(transactionId).startsWith("optimistic-")) return;

      const removedIndex = transactionsRef.current.findIndex(
        (item) => String(item.id) === String(transactionId)
      );
      const removedItem = removedIndex >= 0 ? transactionsRef.current[removedIndex] : null;
      const numericAmount = removedItem ? parseSafeAmount(removedItem.amount) : 0;

      if (removedItem) {
        setTransactions((prev) => prev.filter((item) => String(item.id) !== String(transactionId)));
        setSummary((prev) => adjustSummary(prev, numericAmount, 0));
      }

      pendingMutationsRef.current += 1;
      setDeletingId(transactionId);
      triggerHaptic("light");

      try {
        const response = await authFetch(`${API_URL}/transactions/${transactionId}`, {
          method: "DELETE",
        });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.message || "Failed to delete transaction");
        }
        triggerHaptic("success");
      } catch (err) {
        // Restore deleted row and balance if server delete failed
        if (removedItem) {
          setTransactions((prev) => {
            const copy = [...prev];
            copy.splice(Math.min(removedIndex, copy.length), 0, removedItem);
            return copy;
          });
          setSummary((prev) => adjustSummary(prev, 0, numericAmount));
        }
        const message =
          err?.name === "AbortError"
            ? "Request timed out while deleting transaction."
            : err?.message || "Failed to delete transaction";
        triggerHaptic("error");
        showAlert("Error", message);
        console.error("Error deleting transaction:", err);
      } finally {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
        setDeletingId(null);
      }
    },
    [authFetch, deletingId]
  );

  return (
    <TransactionsContext.Provider
      value={{
        transactions,
        summary,
        isLoading,
        isSyncing,
        deletingId,
        error,
        loadData,
        createTransaction,
        updateTransaction,
        deleteTransaction,
      }}
    >
      {children}
    </TransactionsContext.Provider>
  );
}

export function useTransactionsContext() {
  const ctx = useContext(TransactionsContext);
  if (!ctx) {
    throw new Error("useTransactions must be used inside TransactionsProvider");
  }
  return ctx;
}
