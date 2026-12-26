const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

const { pool } = require("../config/db");
const {
  createUser,
  findUserByEmail,
  findUserById,
  assignDefaultRole,
} = require("../models/user.model");

const {
  sendVerificationOtp,
  verifyEmail,
  sendPasswordResetOtp,
  resetPassword,
} = require("./otp.service");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const validatePassword = (password) => {
  if (typeof password !== "string" || password.length < 8) {
    createError("Password must be at least 8 characters.", 400);
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    createError("Password must not exceed 72 bytes.", 400);
  }
};

// 1. Register user
const registerUser = async (userData) => {
  const { name, email, password, phone, profile_picture } = userData;

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    !name.trim() ||
    !email.trim()
  ) {
    createError("Name and email are required.", 400);
  }

  validatePassword(password);

  const normalizedEmail = email.trim().toLowerCase();

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(normalizedEmail)) {
    createError("Invalid email address.", 400);
  }

  const existingUser = await findUserByEmail(normalizedEmail);

  if (existingUser) {
    createError("Email already registered.", 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let userId;
  let assignedRole;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    userId = await createUser(
      {
        name: name.trim(),
        email: normalizedEmail,
        password_hash: passwordHash,
        phone: phone || null,
        profile_picture: profile_picture || null,
        status: "active",
      },
      connection,
    );

    // First user ever becomes ADMIN; every subsequent public signup becomes STUDENT.
    assignedRole = await assignDefaultRole(userId, connection);

    await connection.commit();
  } catch (error) {
    await connection.rollback();

    if (error.code === "ER_DUP_ENTRY") {
      createError("Email already registered.", 409);
    }

    throw error;
  } finally {
    connection.release();
  }
  const user = await findUserById(userId);

  if (!user) {
    throw new Error("Unable to retrieve registered user.");
  }

  // Send verification OTP
  try {
    await sendVerificationOtp(user);
  } catch (error) {
    // User is already created. They can use resend verification.
    const deliveryError = new Error(
      "Account created, but verification email could not be sent. Please request another OTP.",
    );

    deliveryError.statusCode = 503;
    throw deliveryError;
  }

  return {
    user: { ...user, roles: [assignedRole] },
    message: "Registration successful. Please verify your email.",
  };
};

// 2. Login
const loginUser = async (email, password) => {
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    createError("Email and password are required.", 400);
  }

  const user = await findUserByEmail(email.trim().toLowerCase());

  if (!user) {
    createError("Invalid email or password.", 401);
  }

  const passwordValid = await bcrypt.compare(password, user.password_hash);

  if (!passwordValid) {
    createError("Invalid email or password.", 401);
  }

  if (user.status !== "active") {
    createError("Your account is not active.", 403);
  }

  if (!user.email_verified_at) {
    createError("Please verify your email before logging in.", 403);
  }

  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  const token = jwt.sign(
    {
      sub: String(user.user_id),
      token_version: user.token_version,
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    },
  );

  const { password_hash, ...safeUser } = user;

  return {
    token,
    user: safeUser,
  };
};

// 3. Verify email
const verifyUserEmail = async (email, otp) => {
  if (
    typeof email !== "string" ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    createError("Valid email and six-digit OTP are required.", 400);
  }

  const user = await findUserByEmail(email.trim().toLowerCase());

  if (!user) {
    createError("Invalid or expired OTP.", 400);
  }

  if (user.email_verified_at) {
    return { message: "Email is already verified." };
  }

  const result = await verifyEmail(user, otp);

  if (result.status !== "verified") {
    createError("Invalid, expired or exhausted OTP.", 400);
  }

  return {
    message: "Email verified successfully. You can now log in.",
  };
};

// 4. Resend verification OTP
const resendVerificationOtp = async (email) => {
  if (typeof email !== "string" || !email.trim()) {
    createError("Email is required.", 400);
  }

  const user = await findUserByEmail(email.trim().toLowerCase());

  // Don't disclose whether an account exists
  if (!user || user.email_verified_at || user.status !== "active") {
    return {
      message: "If the account is eligible, a verification email will be sent.",
    };
  }

  await sendVerificationOtp(user);

  return {
    message: "If the account is eligible, a verification email will be sent.",
  };
};

// 5. Forgot password: request OTP
const forgotPassword = async (email) => {
  if (typeof email !== "string" || !email.trim()) {
    createError("Email is required.", 400);
  }

  const user = await findUserByEmail(email.trim().toLowerCase());

  if (user && user.status === "active") {
    await sendPasswordResetOtp(user);
  }

  // Same response whether account exists or not
  return {
    message:
      "If an eligible account exists, a password reset OTP will be sent.",
  };
};

// 6. Reset password using OTP
const resetUserPassword = async (email, otp, newPassword) => {
  if (
    typeof email !== "string" ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    createError("Valid email and six-digit OTP are required.", 400);
  }

  validatePassword(newPassword);

  const user = await findUserByEmail(email.trim().toLowerCase());

  if (!user || user.status !== "active") {
    createError("Invalid or expired OTP.", 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  const result = await resetPassword(user, otp, passwordHash);

  if (result.status !== "verified") {
    createError("Invalid, expired or exhausted OTP.", 400);
  }

  return {
    message: "Password reset successfully. Please log in again.",
  };
};

module.exports = {
  registerUser,
  loginUser,
  verifyUserEmail,
  resendVerificationOtp,
  forgotPassword,
  resetUserPassword,
};
