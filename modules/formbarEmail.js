const jwt = require('jsonwebtoken');

const emailAddress = /^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/;

async function saveFormbarEmail(db, token) {
    const { AUTH_URL } = process.env;
    if (!AUTH_URL || typeof token !== 'string') return;

    try {
        const decoded = jwt.decode(token, { complete: true });
        const claimedEmail = decoded?.payload?.email;
        if (decoded?.header?.alg !== 'RS256' || typeof claimedEmail !== 'string' || !emailAddress.test(claimedEmail)) return;

        // The legacy Formbar OAuth service publishes its RSA public key at /certs.
        const response = await fetch(`${AUTH_URL.replace(/\/+$/, '')}/certs`, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(3000),
        });
        if (!response.ok) throw new Error(`Formbar certs returned HTTP ${response.status}`);
        const certs = await response.json();
        const { id, email, iat } = jwt.verify(token, certs.publicKey || certs.data?.publicKey, { algorithms: ['RS256'] });
        if (id == null || typeof email !== 'string' || !emailAddress.test(email) || !Number.isSafeInteger(iat)) return;

        await new Promise((resolve, reject) => db.run(`
            UPDATE users SET email = ?, email_token_issued_at = ?
            WHERE fb_id = ? AND (email_token_issued_at IS NULL OR email_token_issued_at <= ?)
        `, [email, iat, String(id), iat], err => err ? reject(err) : resolve()));
    } catch (err) {
        console.warn('Could not save Formbar account email:', err.code || err.message);
    }
}

module.exports = { saveFormbarEmail, emailAddress };
