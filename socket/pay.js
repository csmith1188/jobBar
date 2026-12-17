const io = require('socket.io-client');
const router = require('express').Router();
const isAuthenticated = require('../middleware/isAuthenticated');
const { apiUrl, transfer } = require('../modules/formbar');

if (process.env.API_KEY) {
    const socket = io(apiUrl, {
        extraHeaders: { api: process.env.API_KEY },
        reconnectionAttempts: 5
    });
    socket.on('connect', () => console.log('Connected to Formbar API'));
    socket.on('transferResponse', () => socket.disconnect());
    socket.on('connect_error', err => console.warn('Formbar socket warning:', err.message));
}

router.post('/api/digipogs/transfer', isAuthenticated, async (req, res) => {
    const { to, amount, reason, pin } = req.body;
    try {
        res.json(await transfer({ from: req.session.fb_id, to, amount, reason, pin }));
    } catch (err) {
        console.error('Transfer error:', err.message);
        res.status(502).json({ success: false, message: 'Transfer failed' });
    }
});

module.exports = router;
