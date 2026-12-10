import express from "express";
import {
  getTransactionsByUserId,
  getDashboardByUserId,
  getStatementByUserId,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getSummaryByUserId,
} from "../controllers/transactionController.js";

const router = express.Router();

router.get("/dashboard/:userId", getDashboardByUserId);

router.get("/summary/:userId", getSummaryByUserId);

router.get("/statement/:userId", getStatementByUserId);

router.get("/:userId", getTransactionsByUserId);

router.post("/", createTransaction);

router.put("/:id", updateTransaction);

router.patch("/:id", updateTransaction);

router.delete("/:id", deleteTransaction);

export default router;