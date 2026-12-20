const mongoose = require("mongoose");
const transactionModel = require("../models/transaction.model");
const ledgerModel = require("../models/ledger.model");
const accountModel = require("../models/account.model");
const emailService = require("../services/email.services");

function isPositiveFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function handleExistingTransaction(res, existing) {
  if (existing.status === "COMPLETED") {
    return res.status(200).json({
      message: "Transaction already completed",
      transaction: existing
    });
  }

  if (existing.status === "PENDING") {
    return res.status(409).json({
      message: "Transaction is already in progress",
      transaction: existing
    });
  }

  if (existing.status === "FAILED") {
    return res.status(409).json({
      message: "Transaction already failed",
      transaction: existing
    });
  }

  if (existing.status === "REVERSED") {
    return res.status(409).json({
      message: "Transaction was already reversed",
      transaction: existing
    });
  }

  return res.status(409).json({
    message: "Transaction with this idempotencyKey already exists",
    transaction: existing
  });
}

async function createTransaction(req, res) {
  const { fromAccount, toAccount, amount, idempotencyKey } = req.body || {};

  if (!fromAccount || !toAccount || amount === undefined || !idempotencyKey) {
    return res.status(400).json({
      message: "fromAccount, toAccount, amount, and idempotencyKey are required",
      status: "failed"
    });
  }

  if (!isPositiveFiniteNumber(amount)) {
    return res.status(400).json({
      message: "amount must be a positive finite number",
      status: "failed"
    });
  }

  if (
    !mongoose.Types.ObjectId.isValid(fromAccount) ||
    !mongoose.Types.ObjectId.isValid(toAccount)
  ) {
    return res.status(400).json({
      message: "Invalid fromAccount or toAccount ID",
      status: "failed"
    });
  }

  if (String(fromAccount) === String(toAccount)) {
    return res.status(400).json({
      message: "fromAccount and toAccount cannot be the same",
      status: "failed"
    });
  }

  const normalizedKey = String(idempotencyKey).trim();
  if (!normalizedKey) {
    return res.status(400).json({
      message: "idempotencyKey cannot be empty",
      status: "failed"
    });
  }

  const existingTransaction = await transactionModel.findOne({ idempotencyKey: normalizedKey });
  if (existingTransaction) {
    return handleExistingTransaction(res, existingTransaction);
  }

  const [fromUserAccount, toUserAccount] = await Promise.all([
    accountModel.findById(fromAccount),
    accountModel.findById(toAccount)
  ]);

  if (!fromUserAccount || !toUserAccount) {
    return res.status(404).json({
      message: "fromAccount or toAccount not found",
      status: "failed"
    });
  }

  if (fromUserAccount.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      message: "You are not authorized to transfer from this account",
      status: "failed"
    });
  }

  if (fromUserAccount.status !== "ACTIVE" || toUserAccount.status !== "ACTIVE") {
    return res.status(400).json({
      message: "Both fromAccount and toAccount must be ACTIVE to process a transaction",
      status: "failed"
    });
  }

  if (fromUserAccount.currency !== toUserAccount.currency) {
    return res.status(400).json({
      message: `Currency mismatch: ${fromUserAccount.currency} vs ${toUserAccount.currency}`,
      status: "failed"
    });
  }

  const session = await mongoose.startSession();
  let completedTransaction;

  try {
    session.startTransaction();

    const balance = await fromUserAccount.getBalance(session);
    if (balance < amount) {
      await session.abortTransaction();
      return res.status(400).json({
        message: `Insufficient balance in fromAccount ${fromAccount}. Current balance is ${balance}`,
        status: "failed"
      });
    }

    const [transaction] = await transactionModel.create(
      [
        {
          fromAccount: fromUserAccount._id,
          toAccount: toUserAccount._id,
          amount,
          idempotencyKey: normalizedKey,
          status: "PENDING"
        }
      ],
      { session }
    );

    await ledgerModel.create(
      [
        {
          account: fromUserAccount._id,
          amount,
          transaction: transaction._id,
          type: "DEBIT"
        },
        {
          account: toUserAccount._id,
          amount,
          transaction: transaction._id,
          type: "CREDIT"
        }
      ],
      { session }
    );

    transaction.status = "COMPLETED";
    await transaction.save({ session });

    await session.commitTransaction();
    completedTransaction = transaction;
  } catch (err) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (err.code === 11000) {
      const duplicate = await transactionModel.findOne({ idempotencyKey: normalizedKey });
      if (duplicate) {
        return handleExistingTransaction(res, duplicate);
      }
    }

    emailService
      .sendTransactionFailureEmail(req.user.email, req.user.name, amount, toAccount)
      .catch((emailErr) => console.error("Failure email error:", emailErr));

    throw err;
  } finally {
    await session.endSession();
  }

  emailService
    .sendTransactionEmail(req.user.email, req.user.name, amount, fromAccount, toAccount)
    .catch((err) => console.error("Transaction email error:", err));

  return res.status(201).json({
    message: "Transaction completed successfully",
    transaction: completedTransaction
  });
}

async function createInitialFundsTransaction(req, res) {
  const { toAccount, amount, idempotencyKey } = req.body || {};

  if (!toAccount || amount === undefined || !idempotencyKey) {
    return res.status(400).json({
      message: "toAccount, amount, and idempotencyKey are required",
      status: "failed"
    });
  }

  if (!isPositiveFiniteNumber(amount)) {
    return res.status(400).json({
      message: "amount must be a positive finite number",
      status: "failed"
    });
  }

  if (!mongoose.Types.ObjectId.isValid(toAccount)) {
    return res.status(400).json({
      message: "Invalid toAccount ID",
      status: "failed"
    });
  }

  const normalizedKey = String(idempotencyKey).trim();
  if (!normalizedKey) {
    return res.status(400).json({
      message: "idempotencyKey cannot be empty",
      status: "failed"
    });
  }

  const existingTransaction = await transactionModel.findOne({ idempotencyKey: normalizedKey });
  if (existingTransaction) {
    return handleExistingTransaction(res, existingTransaction);
  }

  const toUserAccount = await accountModel.findById(toAccount);
  if (!toUserAccount) {
    return res.status(404).json({
      message: "toAccount not found",
      status: "failed"
    });
  }

  if (toUserAccount.status !== "ACTIVE") {
    return res.status(400).json({
      message: "toAccount must be ACTIVE to receive initial funds",
      status: "failed"
    });
  }

  const fromSystemAccount = await accountModel.findOne({
    user: req.user._id,
    currency: toUserAccount.currency,
    status: "ACTIVE"
  });

  if (!fromSystemAccount) {
    return res.status(404).json({
      message: `System account not found for currency ${toUserAccount.currency}`,
      status: "failed"
    });
  }

  if (fromSystemAccount._id.toString() === toUserAccount._id.toString()) {
    return res.status(400).json({
      message: "System account cannot transfer initial funds to itself",
      status: "failed"
    });
  }

  const session = await mongoose.startSession();
  let completedTransaction;

  try {
    session.startTransaction();

    const [transaction] = await transactionModel.create(
      [
        {
          fromAccount: fromSystemAccount._id,
          toAccount: toUserAccount._id,
          amount,
          idempotencyKey: normalizedKey,
          status: "PENDING"
        }
      ],
      { session }
    );

    await ledgerModel.create(
      [
        {
          account: fromSystemAccount._id,
          amount,
          transaction: transaction._id,
          type: "DEBIT"
        },
        {
          account: toUserAccount._id,
          amount,
          transaction: transaction._id,
          type: "CREDIT"
        }
      ],
      { session }
    );

    transaction.status = "COMPLETED";
    await transaction.save({ session });

    await session.commitTransaction();
    completedTransaction = transaction;
  } catch (err) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (err.code === 11000) {
      const duplicate = await transactionModel.findOne({ idempotencyKey: normalizedKey });
      if (duplicate) {
        return handleExistingTransaction(res, duplicate);
      }
    }

    throw err;
  } finally {
    await session.endSession();
  }

  return res.status(201).json({
    message: "Initial funds transaction completed successfully",
    transaction: completedTransaction
  });
}

async function getUserTransactions(req, res) {
  const userAccounts = await accountModel.find({ user: req.user._id }).select("_id");
  const accountIds = userAccounts.map((acc) => acc._id);

  if (accountIds.length === 0) {
    return res.status(200).json({ transactions: [] });
  }

  const transactions = await transactionModel
    .find({
      $or: [{ fromAccount: { $in: accountIds } }, { toAccount: { $in: accountIds } }]
    })
    .sort({ createdAt: -1 });

  return res.status(200).json({ transactions });
}

async function getTransactionById(req, res) {
  const { transactionId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(transactionId)) {
    return res.status(400).json({
      message: "Invalid transactionId",
      status: "failed"
    });
  }

  const transaction = await transactionModel.findById(transactionId);
  if (!transaction) {
    return res.status(404).json({
      message: "Transaction not found",
      status: "failed"
    });
  }

  const userAccounts = await accountModel
    .find({
      user: req.user._id,
      _id: { $in: [transaction.fromAccount, transaction.toAccount] }
    })
    .select("_id");

  if (userAccounts.length === 0) {
    return res.status(403).json({
      message: "You are not authorized to view this transaction",
      status: "failed"
    });
  }

  return res.status(200).json({ transaction });
}

module.exports = {
  createTransaction,
  createInitialFundsTransaction,
  getUserTransactions,
  getTransactionById
};
