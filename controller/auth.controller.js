const userModel = require("../models/user");
const jwt = require("jsonwebtoken");
const emailService = require("../services/email.services");

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 3 * 24 * 60 * 60 * 1000
};

function generateToken(userId) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not defined in environment variables");
  }
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "3d" });
}

async function userRegister(req, res) {
  const { email, name, password } = req.body || {};

  if (!email || !name || !password) {
    return res.status(400).json({
      message: "email, name, and password are required",
      status: "failed"
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const isExist = await userModel.findOne({ email: normalizedEmail });

  if (isExist) {
    return res.status(422).json({
      message: "Email already exists",
      status: "failed"
    });
  }

  const user = await userModel.create({
    email: normalizedEmail,
    name: String(name).trim(),
    password
  });

  const token = generateToken(user._id);
  res.cookie("token", token, COOKIE_OPTIONS);

  res.status(201).json({
    user: {
      userId: user._id,
      email: user.email,
      name: user.name
    },
    token
  });

  emailService.sendRegistrationEmail(user.email, user.name).catch((err) => {
    console.error("Email sending failed:", err);
  });
}

async function userLogin(req, res) {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({
      message: "email and password are required",
      status: "failed"
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await userModel.findOne({ email: normalizedEmail }).select("+password");

  if (!user) {
    return res.status(401).json({
      message: "Invalid email or password",
      status: "failed"
    });
  }

  const isValidPassword = await user.comparePassword(password);
  if (!isValidPassword) {
    return res.status(401).json({
      message: "Invalid email or password",
      status: "failed"
    });
  }

  const token = generateToken(user._id);
  res.cookie("token", token, COOKIE_OPTIONS);

  return res.status(200).json({
    user: {
      userId: user._id,
      email: user.email,
      name: user.name
    },
    token
  });
}

async function userLogout(req, res) {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });

  return res.status(200).json({
    message: "Logged out successfully",
    status: "success"
  });
}

async function getCurrentUser(req, res) {
  return res.status(200).json({
    user: {
      userId: req.user._id,
      email: req.user.email,
      name: req.user.name
    }
  });
}

module.exports = {
  userRegister,
  userLogin,
  userLogout,
  getCurrentUser
};
