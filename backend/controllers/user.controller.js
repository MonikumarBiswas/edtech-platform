const { isEmailExists ,getUserProfile , 
        updateProfile , changePassword } = require("../services/user.service");



//checking email exits or not 
const checkEmail = async (req, res) => {
  const email = req.query.email;

  if (email === undefined || email === null || email.trim() === "") {
   return res.status(400).json({ message: "Email is required" });
  }

  try {
    const emailExists = await isEmailExists(email);

    if (emailExists) {
     return res.status(200).json({exists: true , message: "Email already exists" });
    } else {
      return res.status(200).json({ exists: false, message: "Email is not available" });
    }
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// get profile information of users 
const getProfile = async (req, res, next) => {
    try {
        // Get ID from verified JWT
        const userId = req.user.user_id;

        const user = await getUserProfile(userId);

        return res.status(200).json({
            success: true,
            message: 'Profile retrieved successfully',
            data: user
        });

    } catch (error) {
        next(error);
    }
};

const updateUserProfile = async (req, res, next) => {
    try {
        const userId = req.user.user_id;

        const updatedUser = await updateProfile(userId, req.body);

        const { password_hash, ...safeUser } = updatedUser;

        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            data: safeUser
        });

    } catch (error) {
        next(error);
    }
};

const changeUserPassword = async (req, res, next) => {
    try {
        const userId = req.user.user_id;

        const { oldPassword, newPassword } = req.body;

        await changePassword(userId, oldPassword, newPassword);

        return res.status(200).json({
            success: true,
            message: 'Password changed successfully'
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
  checkEmail, getProfile ,
   updateUserProfile, changeUserPassword
};

