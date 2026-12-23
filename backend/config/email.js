
const nodemailer = require('nodemailer');

const hasEmailCredentials =
    Boolean(process.env.EMAIL_USER) && Boolean(process.env.EMAIL_APP_PASSWORD);

const transporter = hasEmailCredentials
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_APP_PASSWORD
        }
    })
    : null;

// Send OTP email
const sendOtpEmail = async ({ email, otp, purpose }) => {
    if (!transporter) {
        throw new Error(
            'Email SMTP credentials are not configured. Set EMAIL_USER and EMAIL_APP_PASSWORD.'
        );
    }

    let subject;
    let heading;
    let description;

    if (purpose === 'email_verification') {
        subject = 'Verify Your LMS Account';
        heading = 'Email Verification';
        description = 'Use this OTP to verify your LMS account.';
    } else if (purpose === 'password_reset') {
        subject = 'Reset Your LMS Password';
        heading = 'Password Reset';
        description = 'Use this OTP to reset your LMS password.';
    } else {
        throw new Error('Invalid email purpose.');
    }

    const mailOptions = {
        from: `"LMS Support" <${process.env.EMAIL_USER}>`,
        to: email,
        subject,
        text: `${description}\n\nYour OTP is: ${otp}\n\nThis OTP expires in 5 minutes. Do not share it with anyone.`,
        html: `
            <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;">
                <h2>${heading}</h2>
                <p>${description}</p>
                <h1 style="letter-spacing:8px;">${otp}</h1>
                <p>This OTP expires in 5 minutes.</p>
                <p>Never share this OTP with anyone.</p>
                <p>If you did not request this, please ignore this email.</p>
            </div>
        `
    };

    const result = await transporter.sendMail(mailOptions);

    return result.messageId;
};

module.exports = {
    transporter,
    sendOtpEmail
};
