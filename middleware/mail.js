const nodemailer = require('nodemailer');

let transporter;

function escapeHtml(text) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(text).replace(/[&<>"']/g, (character) => entities[character]);
}

async function sendMail(recipient, subject, text, html) {
    const { EMAIL_USER, EMAIL_PASSWORD } = process.env;
    if (!EMAIL_USER || !EMAIL_PASSWORD) return;

    transporter ??= nodemailer.createTransport({
        host: 'smtp.dreamhost.com',
        port: 465,
        secure: true,
        auth: { user: EMAIL_USER, pass: EMAIL_PASSWORD },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
    });

    await transporter.sendMail({
        from: EMAIL_USER,
        to: { address: recipient },
        subject,
        text,
        html,
    });
}

module.exports = { sendMail, escapeHtml };
