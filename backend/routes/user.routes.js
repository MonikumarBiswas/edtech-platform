const express = require('express') ;
const {checkEmail , getProfile , updateUserProfile , changeUserPassword} = require('../controllers/user.controller') ;
const { authenticateUser } = require('../middlewares/auth.middleware');


const router = express.Router() ;

router.get('/check-email', checkEmail) ;


// Protected profile route
router.get('/profile', authenticateUser, getProfile);
router.put('/profile', authenticateUser, updateUserProfile);
router.put('/change-password',authenticateUser,changeUserPassword);


module.exports = router ;