function isAuthenticated(req, res, next) {
    if (req.session.formbarToken && req.session.user && req.session.fb_id) {
        next();
    } else {
        res.redirect('/login');
    }
} 

module.exports = isAuthenticated;