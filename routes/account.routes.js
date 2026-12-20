const express = require("express");
const {
  createAccount,
  getUserAccounts,
  getAccountBalance,
  getAccountLedger
} = require("../controller/account.controller");
const { authMiddleware } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/", authMiddleware, createAccount);
router.get("/", authMiddleware, getUserAccounts);
router.get("/balance/:accountId", authMiddleware, getAccountBalance);
router.get("/:accountId/ledger", authMiddleware, getAccountLedger);

module.exports = router;
