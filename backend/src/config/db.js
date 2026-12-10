import { neon } from "@neondatabase/serverless";
import "dotenv/config";

let client;

function getClient() {
  if (!client) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }
    client = neon(process.env.DATABASE_URL);
  }
  return client;
}

/**
 * Lazily initialize the Neon SQL tagged-template client so module imports don't crash in CI.
 */
export const sql = (strings, ...values) => getClient()(strings, ...values);

export async function initDB() {
  try {
    await sql`CREATE TABLE IF NOT EXISTS transactions (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(255) NOT NULL,
            title VARCHAR(255) NOT NULL,
            amount DECIMAL(10,2) NOT NULL,
            category VARCHAR(255) NOT NULL,
            created_at DATE NOT NULL DEFAULT CURRENT_DATE
        )`;
    await sql`CREATE INDEX IF NOT EXISTS idx_transactions_user_created ON transactions (user_id, created_at DESC, id DESC)`;
    console.log("Database Initialized Successfully");
  } catch (error) {
    console.log("Error Initializing DB:", error);
    process.exit(1);
  }
}