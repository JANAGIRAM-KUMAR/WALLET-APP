import { sql } from "../config/db.js";
import {
    isValidTransactionId,
    parseTransactionPayload,
} from "../utils/transactionValidation.js";

export async function getTransactionsByUserId(req, res) {
    try{
        const { userId } = req.params;
        console.log(userId);

        const transactions = await sql`
        SELECT * FROM transactions WHERE user_id = ${userId} ORDER BY created_at DESC
        `;
        res.status(200).json(transactions);
    } catch (error) {
        console.log("Error in getting the transaction",error);
        return res.status(500).json({ message : "Internal server error"});
    }
}

export async function createTransaction(req, res) {
    try {
        const { error, data } = parseTransactionPayload(req.body);
        if (error) {
            return res.status(400).json({ message: error });
        }

        const transaction = await sql`
        INSERT INTO transactions(user_id, title, amount, category)
        VALUES(${data.user_id},${data.title},${data.amount},${data.category})
        RETURNING *
        `;
        console.log(transaction);
        res.status(201).json(transaction[0]);
    } catch (error) {
        console.log("Error in creating the transaction",error);
        return res.status(500).json({ message : "Internal server error"});
    }
}

export async function deleteTransaction(req, res) {
    try{
        const { id } = req.params;

        if(!isValidTransactionId(id)){
            return res.status(400).json({ message : "Invalid transaction id"});
        }
        const result = await sql`
        DELETE FROM transactions WHERE id = ${id}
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
        const {userId} = req.params;

        const balanceResult = await sql`
            SELECT COALESCE(SUM(amount),0) as balance FROM transactions WHERE user_id = ${userId}
        `;
        const incomeResult = await sql`
            SELECT COALESCE(SUM(amount),0) as income FROM transactions 
            WHERE user_id = ${userId} AND amount > 0
        `;
        const expensesResult = await sql`
            SELECT COALESCE(SUM(amount),0) as expenses FROM transactions 
            WHERE user_id = ${userId} AND amount < 0
        `;
        res.status(200).json({
            balance: balanceResult[0].balance,
            income: incomeResult[0].income,
            expenses: expensesResult[0].expenses
        })
    } catch(error){
        console.log("Error in getting the transaction summary",error);
        return res.status(500).json({ message : "Internal server error"});   
    }
}