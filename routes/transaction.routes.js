const { Router } = require("express");
const {
  createTransaction,
  createInitialFundsTransaction,
  getUserTransactions,
  getTransactionById
} = require("../controller/transaction.controller");
const {
  authMiddleware,
  authSystemUserMiddleware
} = require("../middleware/auth.middleware");

const transactionRoutes = Router();

transactionRoutes.post("/create", authMiddleware, createTransaction);
transactionRoutes.post(
  "/system/initial-funds",
  authSystemUserMiddleware,
  createInitialFundsTransaction
);
transactionRoutes.get("/", authMiddleware, getUserTransactions);
transactionRoutes.get("/:transactionId", authMiddleware, getTransactionById);

module.exports = transactionRoutes;
