const express = require('express') ;
const {checkEmail , getProfile , updateUserProfile , uploadProfilePicture , changeUserPassword} = require('../controllers/user.controller') ;
const { authenticateUser } = require('../middlewares/auth.middleware');
const { uploadProfilePictureMiddleware } = require('../middlewares/profileUpload.middleware');


const router = express.Router() ;

router.get('/check-email', checkEmail) ;


// Protected profile route
router.get('/profile', authenticateUser, getProfile);
router.put('/profile', authenticateUser, updateUserProfile);
router.post('/profile/picture', authenticateUser, uploadProfilePictureMiddleware, uploadProfilePicture);
router.put('/change-password',authenticateUser,changeUserPassword);


module.exports = router ;