import { sql } from "../config/db.js";
import {
    buildStatementCsv,
    buildStatementHtml,
    isValidTransactionId,
    parseStatementDateRange,
    parseTransactionPayload,
} from "../utils/transactionValidation.js";

async function fetchUserTransactions(userId, { from = null, to = null } = {}) {
    if (from && to) {
        return sql`
            SELECT * FROM transactions
            WHERE user_id = ${userId} AND created_at >= ${from}::date AND created_at <= ${to}::date
            ORDER BY created_at DESC, id DESC
        `;
    }
    if (from) {
        return sql`
            SELECT * FROM transactions
            WHERE user_id = ${userId} AND created_at >= ${from}::date
            ORDER BY created_at DESC, id DESC
        `;
    }
    if (to) {
        return sql`
            SELECT * FROM transactions
            WHERE user_id = ${userId} AND created_at <= ${to}::date
            ORDER BY created_at DESC, id DESC
        `;
    }
    return sql`
        SELECT * FROM transactions WHERE user_id = ${userId} ORDER BY created_at DESC, id DESC
    `;
}

function summarizeTransactions(transactions) {
    let income = 0;
    let expenses = 0;
    for (const item of transactions) {
        const amt = Number(item?.amount) || 0;
        if (amt > 0) income += amt;
        else if (amt < 0) expenses += amt;
    }
    return {
        balance: Number((income + expenses).toFixed(2)),
        income: Number(income.toFixed(2)),
        expenses: Number(expenses.toFixed(2)),
        count: transactions.length,
    };
}

async function fetchUserSummary(userId) {
    const rows = await sql`
        SELECT
            COALESCE(SUM(amount), 0) AS balance,
            COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0) AS income,
            COALESCE(SUM(amount) FILTER (WHERE amount < 0), 0) AS expenses
        FROM transactions
        WHERE user_id = ${userId}
    `;
    return rows[0] || { balance: 0, income: 0, expenses: 0 };
}

function resolveAuthorizedUserId(req, res) {
    const authUserId = req.auth?.userId;
    if (!authUserId) {
        res.status(401).json({ message: "Unauthorized" });
        return null;
    }
    const requestedUserId = req.params?.userId || req.body?.user_id;
    if (requestedUserId && requestedUserId !== authUserId) {
        res.status(403).json({ message: "Forbidden: access denied" });
        return null;
    }
    return authUserId;
}

export async function getTransactionsByUserId(req, res) {
    try{
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;
        const transactions = await fetchUserTransactions(userId);
        res.status(200).json(transactions);
    } catch (error) {
        console.log("Error in getting the transaction",error);
        return res.status(500).json({ message : "Internal server error"});
    }
}

export async function getDashboardByUserId(req, res) {
    try {
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;
        const [transactions, summary] = await Promise.all([
            fetchUserTransactions(userId),
            fetchUserSummary(userId),
        ]);
        res.status(200).json({ transactions, summary });
    } catch (error) {
        console.log("Error in getting dashboard data", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}

export async function createTransaction(req, res) {
    try {
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;

        const { error, data } = parseTransactionPayload({ ...req.body, user_id: userId });
        if (error) {
            return res.status(400).json({ message: error });
        }

        const transaction = data.created_at
            ? await sql`
                INSERT INTO transactions(user_id, title, amount, category, created_at)
                VALUES(${userId},${data.title},${data.amount},${data.category},${data.created_at}::date)
                RETURNING *
            `
            : await sql`
                INSERT INTO transactions(user_id, title, amount, category)
                VALUES(${userId},${data.title},${data.amount},${data.category})
                RETURNING *
            `;
        res.status(201).json(transaction[0]);
    } catch (error) {
        console.log("Error in creating the transaction",error);
        return res.status(500).json({ message : "Internal server error"});
    }
}

export async function updateTransaction(req, res) {
    try {
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;

        const { id } = req.params;
        if (!isValidTransactionId(id)) {
            return res.status(400).json({ message: "Invalid transaction id" });
        }

        const { error, data } = parseTransactionPayload(req.body, { requireUserId: false });
        if (error) {
            return res.status(400).json({ message: error });
        }

        const result = await sql`
            UPDATE transactions
            SET
                title = ${data.title},
                amount = ${data.amount},
                category = ${data.category},
                created_at = COALESCE(${data.created_at || null}::date, created_at)
            WHERE id = ${id} AND user_id = ${userId}
            RETURNING *
        `;

        if (result.length === 0) {
            return res.status(404).json({ message: "Transaction not found" });
        }
        res.status(200).json(result[0]);
    } catch (error) {
        console.log("Error in updating the transaction", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}

export async function deleteTransaction(req, res) {
    try{
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;

        const { id } = req.params;

        if(!isValidTransactionId(id)){
            return res.status(400).json({ message : "Invalid transaction id"});
        }
        const result = await sql`
        DELETE FROM transactions WHERE id = ${id} AND user_id = ${userId}
        RETURNING *
        `;
        if(result.length === 0){
            return res.status(404).json({ message : "Transaction not found"});
        }
        res.status(200).json({ message : "Transaction deleted successfully"});
    } catch(error){
        console.log("Error in deleting the transaction",error);
        return res.status(500).json({ message : "Internal server error"});   
    }
}

export async function getSummaryByUserId(req, res) {
    try{
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;
        const summary = await fetchUserSummary(userId);
        res.status(200).json(summary);
    } catch(error){
        console.log("Error in getting the transaction summary",error);
        return res.status(500).json({ message : "Internal server error"});   
    }
}

export async function getStatementByUserId(req, res) {
    try {
        const userId = resolveAuthorizedUserId(req, res);
        if (!userId) return;
        const { error, data: range } = parseStatementDateRange(req.query);
        if (error) {
            return res.status(400).json({ message: error });
        }

        const format = typeof req.query?.format === "string" ? req.query.format.trim().toLowerCase() : "json";
        if (!["json", "csv", "html"].includes(format)) {
            return res.status(400).json({ message: "Unsupported statement format. Use json, csv, or html." });
        }

        const transactions = await fetchUserTransactions(userId, range);
        const summary = summarizeTransactions(transactions);
        const fileSuffix = range.from && range.to ? `${range.from}_to_${range.to}` : range.from || range.to || "all-time";

        if (format === "csv") {
            const csv = buildStatementCsv(transactions, summary, range);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="wallet-statement-${fileSuffix}.csv"`);
            return res.status(200).send(csv);
        }

        if (format === "html") {
            const accountLabel = typeof req.query?.account === "string" ? req.query.account.trim() : "";
            const html = buildStatementHtml(transactions, summary, { ...range, accountLabel });
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            return res.status(200).send(html);
        }

        return res.status(200).json({
            period: range,
            currency: "INR",
            summary,
            transactions,
        });
    } catch (error) {
        console.log("Error in generating statement", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}