const nodemailer = require("nodemailer");

const isEmailConfigured = Boolean(
  process.env.EMAIL_USER &&
    process.env.CLIENT_ID &&
    process.env.CLIENT_SECRET &&
    process.env.REFRESH_TOKEN
);

const transporter = isEmailConfigured
  ? nodemailer.createTransport({
      service: "gmail",
      auth: {
        type: "OAuth2",
        user: process.env.EMAIL_USER,
        clientId: process.env.CLIENT_ID,
        clientSecret: process.env.CLIENT_SECRET,
        refreshToken: process.env.REFRESH_TOKEN
      }
    })
  : null;

if (transporter) {
  transporter.verify((error) => {
    if (error) {
      console.error("Error connecting to email server:", error.message);
    } else {
      console.log("Email server is ready to send messages");
    }
  });
}

async function sendEmail(to, subject, text, html) {
  if (!transporter) {
    console.warn("Email service not configured; skipping email to:", to);
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: `"backend-ledgers" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html
    });

    console.log("Email sent:", info.messageId);
  } catch (error) {
    console.error("Error sending email:", error.message);
  }
}

async function sendRegistrationEmail(userEmail, name) {
  const subject = "Welcome to Backend-Ledgers";
  const text = `Hello ${name},\n\nThank you for registering at Backend-Ledgers.`;
  const html = `<p>Hello ${name},</p><p>Thank you for registering at Backend-Ledgers.</p>`;

  await sendEmail(userEmail, subject, text, html);
}

async function sendTransactionEmail(userEmail, name, amount, fromAccount, toAccount) {
  const subject = "Transaction Notification";
  const text = `Hello ${name},\n\nA transaction of amount ${amount} has been completed from account ${fromAccount} to account ${toAccount}.`;
  const html = `<p>Hello ${name},</p><p>A transaction of amount <strong>${amount}</strong> has been completed from account <strong>${fromAccount}</strong> to account <strong>${toAccount}</strong>.</p>`;

  await sendEmail(userEmail, subject, text, html);
}

async function sendTransactionFailureEmail(userEmail, name, amount, toAccount) {
  const subject = "Transaction Failed";
  const text = `Hello ${name},\n\nWe regret to inform you that your transaction of amount ${amount} to account ${toAccount} could not be completed. Please try again later.`;
  const html = `<p>Hello ${name},</p><p>We regret to inform you that your transaction of amount <strong>${amount}</strong> to account <strong>${toAccount}</strong> could not be completed. Please try again later.</p>`;

  await sendEmail(userEmail, subject, text, html);
}

module.exports = {
  sendRegistrationEmail,
  sendTransactionEmail,
  sendTransactionFailureEmail
};
