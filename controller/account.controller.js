const mongoose = require("mongoose");
const accountModel = require("../models/account.model");
const ledgerModel = require("../models/ledger.model");

async function createAccount(req, res) {
  const user = req.user;
  const currency = req.body?.currency ? String(req.body.currency).trim().toUpperCase() : "INR";

  const account = await accountModel.create({
    user: user._id,
    currency
  });

  return res.status(201).json({
    account
  });
}

async function getUserAccounts(req, res) {
  const accounts = await accountModel.find({ user: req.user._id }).sort({ createdAt: -1 });

  return res.status(200).json({
    accounts
  });
}

async function getAccountBalance(req, res) {
  const { accountId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(accountId)) {
    return res.status(400).json({
      message: "Invalid accountId",
      status: "failed"
    });
  }

  const account = await accountModel.findOne({
    _id: accountId,
    user: req.user._id
  });

  if (!account) {
    return res.status(404).json({
      message: "Account not found",
      status: "failed"
    });
  }

  const balance = await account.getBalance();

  return res.status(200).json({
    accountId: account._id,
    status: account.status,
    currency: account.currency,
    balance
  });
}

async function getAccountLedger(req, res) {
  const { accountId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(accountId)) {
    return res.status(400).json({
      message: "Invalid accountId",
      status: "failed"
    });
  }

  const account = await accountModel.findOne({
    _id: accountId,
    user: req.user._id
  });

  if (!account) {
    return res.status(404).json({
      message: "Account not found",
      status: "failed"
    });
  }

  const entries = await ledgerModel
    .find({ account: account._id })
    .populate("transaction", "fromAccount toAccount status amount idempotencyKey createdAt")
    .sort({ createdAt: -1 });

  return res.status(200).json({
    accountId: account._id,
    currency: account.currency,
    entries
  });
}

module.exports = {
  createAccount,
  getUserAccounts,
  getAccountBalance,
  getAccountLedger
};
