const mongoose = require("mongoose");

const ledgerSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "account",
      required: [true, "Ledger entry must be associated with an account"],
      index: true,
      immutable: true
    },
    amount: {
      type: Number,
      required: [true, "Amount is required for creating a ledger entry"],
      validate: {
        validator: (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
        message: "Ledger amount must be greater than 0"
      },
      immutable: true
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "transaction",
      required: [true, "Ledger entry must be associated with a transaction"],
      index: true,
      immutable: true
    },
    type: {
      type: String,
      enum: {
        values: ["CREDIT", "DEBIT"],
        message: "Type can be either CREDIT or DEBIT"
      },
      required: [true, "Ledger type is required"],
      immutable: true
    }
  },
  { timestamps: true }
);

function preventLedgerModification() {
  throw new Error("Ledger entries are immutable and cannot be modified or deleted");
}

ledgerSchema.pre("save", function () {
  if (!this.isNew) {
    preventLedgerModification();
  }
});

ledgerSchema.pre("findOneAndUpdate", preventLedgerModification);
ledgerSchema.pre("updateOne", preventLedgerModification);
ledgerSchema.pre("updateMany", preventLedgerModification);
ledgerSchema.pre("replaceOne", preventLedgerModification);
ledgerSchema.pre("findOneAndReplace", preventLedgerModification);
ledgerSchema.pre("deleteOne", { query: true, document: true }, preventLedgerModification);
ledgerSchema.pre("deleteMany", preventLedgerModification);
ledgerSchema.pre("findOneAndDelete", preventLedgerModification);

const ledgerModel = mongoose.model("ledger", ledgerSchema);

module.exports = ledgerModel;
