const mongoose = require("mongoose");

function connectToDb() {
  if (!process.env.MONGO_URI) {
    return Promise.reject(new Error("MONGO_URI is not defined in environment variables"));
  }

  return mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
      console.log("Server connected to DB");
    })
    .catch((err) => {
      console.error("Error connecting to DB:", err);
      process.exit(1);
    });
}

module.exports = connectToDb;
