const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const sqlite3 = require('sqlite3');
const { once } = require('node:events');
const { promisify } = require('node:util');

async function listen(t, app) {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    return 'http://127.0.0.1:' + server.address().port;
}

test('Formbar RC login and transfers', async t => {
    const api = express();
    const requests = [];
    const issued = 'a'.repeat(32);
    api.use(express.json(), (req, res, next) => {
        requests.push(req);
        next();
    });
    api.get('/api/v1/user/me', (req, res) => {
        if (req.headers.authorization !== 'Bearer valid') return res.sendStatus(401);
        res.json({ success: true, data: { id: 12, username: 'Sam', email: 'sam@example.org' } });
    });
    api.post('/api/v1/digipogs/transfer', (req, res) => {
        if (req.body.amount === 2) return res.json({ success: false });
        if (req.headers['x-anonymous-client-id'] !== issued || req.body.amount === 3) {
            return res.set('X-Anonymous-Client-Id', issued).sendStatus(428);
        }
        res.json({ success: true });
    });
    Object.assign(process.env, {
        FORMBAR_API_URL: await listen(t, api) + '/api/v1/',
        FORMBAR_CLIENT_URL: 'https://client.example/oauth/',
        FORMBAR_ANONYMOUS_CLIENT_ID: 'b'.repeat(32),
        THIS_URL: 'https://job.example/login/',
        API_KEY: 'server-key'
    });
    const app = express();
    const db = app.locals.db = new sqlite3.Database(':memory:');
    t.after(() => db.close());
    await promisify(db.exec.bind(db))('CREATE TABLE users (fb_id TEXT UNIQUE, username TEXT, email TEXT, email_token_issued_at INTEGER)');
    app.use(session({ secret: 'test', resave: false, saveUninitialized: false }));
    app.use(require('../routes/login'));
    app.get('/', require('../middleware/isAuthenticated'), (req, res) => res.send(req.session.user));
    const base = await listen(t, app);
    const get = (path, cookie = '') => fetch(base + path, { redirect: 'manual', headers: { cookie } });
    const start = await get('/login');
    assert.equal(start.headers.get('location'), 'https://client.example/oauth?redirectURL=https%3A%2F%2Fjob.example%2Flogin');
    const login = await get('/login?token=valid');
    assert.equal(login.headers.get('location'), '/');
    assert.equal(requests[0].headers.api, undefined);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal(await (await get('/', cookie)).text(), 'Sam');
    assert.equal((await get('/login', cookie)).headers.get('location'), '/');
    assert.equal((await promisify(db.get.bind(db))('SELECT email FROM users')).email, 'sam@example.org');
    assert.equal((await get('/login?token=invalid', cookie)).status, 401);
    assert.equal((await get('/', cookie)).status, 302);
    assert.equal((await get('/login?token=')).status, 401);

    const { transfer } = require('../modules/formbar');
    requests.length = 0;
    assert.deepEqual(await transfer({ amount: 1 }), { success: true });
    assert.equal(requests.length, 2);
    for (const req of requests) {
        assert.equal(req.headers.api, 'server-key');
        assert.equal(req.headers.authorization, undefined);
    }
    assert.equal(requests[1].headers['x-anonymous-client-id'], issued);
    await assert.rejects(transfer({ amount: 2 }), /failed/);
    await assert.rejects(transfer({ amount: 3 }), /428/);
    assert.equal(requests.length, 5);
});
