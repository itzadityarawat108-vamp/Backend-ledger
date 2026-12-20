const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    fromAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "account",
      required: [true, "Transaction must be associated with a fromAccount"],
      index: true
    },
    toAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "account",
      required: [true, "Transaction must be associated with a toAccount"],
      index: true
    },
    status: {
      type: String,
      enum: {
        values: ["PENDING", "COMPLETED", "REVERSED", "FAILED"],
        message: "Status can be either PENDING, COMPLETED, FAILED, or REVERSED"
      },
      default: "PENDING"
    },
    amount: {
      type: Number,
      required: [true, "Amount is required for creating a transaction"],
      validate: {
        validator: (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
        message: "Transaction amount must be greater than 0"
      }
    },
    idempotencyKey: {
      type: String,
      required: [true, "idempotencyKey is required for creating a transaction"],
      index: true,
      unique: true,
      trim: true
    }
  },
  { timestamps: true }
);

const transactionModel = mongoose.model("transaction", transactionSchema);

module.exports = transactionModel;
