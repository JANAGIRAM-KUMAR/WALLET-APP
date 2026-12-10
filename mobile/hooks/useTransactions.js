import { useTransactionsContext } from "../context/TransactionsContext";

/**
 * Consume the shared optimistic transaction store.
 */
export const useTransactions = () => {
  return useTransactionsContext();
};