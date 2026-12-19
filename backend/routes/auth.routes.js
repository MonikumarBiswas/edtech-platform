
const express = require('express');
const { register , login } = require('../controllers/auth.controller');
const { authenticateUser } = require('../middlewares/auth.middleware'); 


const router = express.Router();

// User registration
router.post('/register', register);
router.post('/login' ,login)

router.get('/protected', authenticateUser, (req, res) => {
    res.status(200).json({
        success: true,
        message: 'You are authenticated!',
        user: req.user
    });
});


module.exports = router;
