const router = require('express').Router();
const { promisify } = require('node:util');
const { oauthUrl, verifyLogin } = require('../modules/formbar');
const { saveFormbarEmail } = require('../modules/formbarEmail');

router.get('/login', async (req, res) => {
    const { token } = req.query;
    if (token === undefined) {
        return res.redirect(req.session.formbarToken && req.session.user ? '/' : oauthUrl);
    }

    try {
        const verified = await verifyLogin(token);
        if (!verified) {
            return req.session.destroy(() => res.status(401).send('Invalid or expired Formbar login token.'));
        }

        const { name, profile } = verified;
        const db = req.app.locals.db;
        await promisify(db.run.bind(db))(
            'INSERT INTO users (username, fb_id) VALUES (?, ?) ON CONFLICT(fb_id) DO NOTHING',
            [name, String(profile.id)]
        );
        await saveFormbarEmail(db, token, profile);
        await promisify(req.session.regenerate.bind(req.session))();
        req.session.formbarToken = token;
        req.session.token = profile;
        req.session.user = name;
        req.session.fb_id = Number(profile.id);
        await promisify(req.session.save.bind(req.session))();
        return res.redirect('/');
    } catch (err) {
        console.error('Formbar login failed', err.code || err.name);
        return req.session.destroy(() => res.status(500).send('Unable to complete Formbar login.'));
    }
});

router.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));

module.exports = router;
