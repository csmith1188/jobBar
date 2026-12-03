const { sendMail, escapeHtml } = require('../middleware/mail');
const { emailAddress } = require('./formbarEmail');

async function notifyCompanyApplication(db, { companyId, companyName, title }) {
    try {
        const isPosition = companyId != null;
        const companyFilter = isPosition ? 'c.id = ?' : 'c.name = ? COLLATE NOCASE';
        const company = await new Promise((resolve, reject) => {
            db.get(`
                SELECT c.name, u.email FROM companies c
                JOIN users u ON u.fb_id = CAST(c.owner_id AS TEXT)
                WHERE ${companyFilter} ORDER BY c.id LIMIT 1
            `, [companyId ?? companyName], (err, row) => err ? reject(err) : resolve(row));
        });
        if (!company?.email || !emailAddress.test(company.email)) return;

        const reviewPage = isPosition ? 'positionManager' : 'jobManager';
        const reviewUrl = new URL(`/${reviewPage}/${encodeURIComponent(company.name)}`, process.env.THIS_URL || 'http://localhost:3000/login');
        if (!['http:', 'https:'].includes(reviewUrl.protocol)) throw new Error('THIS_URL must use HTTP or HTTPS');

        const message = `A new application for ${title} was submitted to ${company.name}.`;
        await sendMail(
            company.email,
            'New application on JobBar',
            `${message}\n\nReview applications: ${reviewUrl.href}`,
            `<p>${escapeHtml(message)}</p><p><a href="${escapeHtml(reviewUrl.href)}">Review applications</a></p>`
        );
    } catch (err) {
        console.error('Could not send application notification:', err.code || err.message);
    }
}

module.exports = notifyCompanyApplication;
