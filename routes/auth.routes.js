const express = require("express");
const {
  userRegister,
  userLogin,
  userLogout,
  getCurrentUser
} = require("../controller/auth.controller");
const { authMiddleware } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/register", userRegister);
router.post("/login", userLogin);
router.post("/logout", userLogout);
router.get("/me", authMiddleware, getCurrentUser);

module.exports = router;
