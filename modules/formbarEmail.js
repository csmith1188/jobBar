const { apiBase } = require('./formbar');
const jwt = require('jsonwebtoken');

const emailAddress = /^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/;

async function saveFormbarEmail(db, token, profile) {
    try {
        let email = profile.email;
        let iat = Math.floor(Date.now() / 1000);
        // Some Formbar deployments only include the email in the signed token.
        if (!email) {
            const decoded = jwt.decode(token, { complete: true });
            if (decoded?.header?.alg !== 'RS256' || !decoded.payload?.email) return;
            const response = await fetch(apiBase + '/certs', {
                headers: { accept: 'application/json' },
                signal: AbortSignal.timeout(3000),
            });
            if (!response.ok) throw new Error('Formbar certificate unavailable');
            const certs = await response.json();
            const claims = jwt.verify(token, certs.publicKey || certs.data?.publicKey, { algorithms: ['RS256'] });
            if (String(claims.id) !== String(profile.id)) return;
            email = claims.email;
            iat = claims.iat;
        }
        if (typeof email !== 'string' || !emailAddress.test(email) || !Number.isSafeInteger(iat)) return;

        await new Promise((resolve, reject) => db.run(`
            UPDATE users SET email = ?, email_token_issued_at = ?
            WHERE fb_id = ? AND (email_token_issued_at IS NULL OR email_token_issued_at <= ?)
        `, [email, iat, String(profile.id), iat], err => err ? reject(err) : resolve()));
    } catch (err) {
        console.warn('Could not save Formbar account email:', err.code || err.message);
    }
}

module.exports = { saveFormbarEmail, emailAddress };
