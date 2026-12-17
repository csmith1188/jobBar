const { randomBytes } = require('node:crypto');

const trimUrl = value => value.replace(/\/+$/, '');
const clientUrl = trimUrl(process.env.FORMBAR_CLIENT_URL || process.env.AUTH_URL ||
    'https://formbeta.yorktechapps.com').replace(/\/oauth$/i, '');
const apiUrl = trimUrl(process.env.FORMBAR_API_URL ||
    'https://formbarapi.yorktechapps.com').replace(/\/api(?:\/v1)?$/i, '');
const apiBase = apiUrl + '/api/v1';
const appUrl = trimUrl(process.env.THIS_URL || `http://localhost:${process.env.PORT || 3000}`)
    .replace(/\/login$/i, '');
const oauth = new URL(clientUrl + '/oauth');
oauth.searchParams.set('redirectURL', appUrl + '/login');

async function verifyLogin(token) {
    if (typeof token !== 'string' || !token || /\s|[^\x21-\x7e]/.test(token)) return null;
    const response = await fetch(apiBase + '/user/me', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const profile = payload?.data;
    const name = profile?.displayName || profile?.username || profile?.name;
    if (payload?.success !== true || !/^[1-9]\d*$/.test(String(profile?.id)) ||
        !Number.isSafeInteger(Number(profile.id)) || typeof name !== 'string' || !name.trim()) return null;
    return { profile, name };
}

const header = 'X-Anonymous-Client-Id';
const validId = value => /^[a-f0-9]{32}$/i.test(value) ? value : null;
let anonymousId = validId(process.env.FORMBAR_ANONYMOUS_CLIENT_ID) || randomBytes(16).toString('hex');

async function transfer(body) {
    const api = process.env.API_KEY;
    if (!api) throw new Error('Formbar API_KEY is missing');
    for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch(apiBase + '/digipogs/transfer', {
            method: 'POST',
            headers: { api, [header]: anonymousId, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(body),
            redirect: 'error',
            signal: AbortSignal.timeout(15000)
        });
        const issued = validId(response.headers.get(header));
        if (issued) anonymousId = issued;
        const data = await response.json().catch(() => null);
        if (response.status === 428 && issued && attempt === 0) continue;
        if (!response.ok || data?.success !== true) throw new Error(`Formbar transfer failed (HTTP ${response.status})`);
        return data;
    }
}

module.exports = { appUrl, apiUrl, apiBase, oauthUrl: oauth.href, verifyLogin, transfer };
