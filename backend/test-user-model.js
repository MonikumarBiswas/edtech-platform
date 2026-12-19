// Dummy test file to test the user model functions

const {
    findUserByEmail,
    findUserById,
    createUser
} = require('./models/user.model');

const { pool } = require('./config/db');

const testUserModel = async () => {
    try {

        const newUser = {
            name: 'John Doe 2',
            email: 'john.doe@gmail.com',
            password: 'password123',
            profile_picture: 'profile.jpg',
            phone: '1234567890',
            status: 'inactive' ,
        };


        const createdUser = await createUser(newUser);
        console.log('Created User:', createdUser);

        const userByEmail = await findUserByEmail('john2.doe@gmail.com');
        console.log('User by email:', userByEmail);

        const userById = await findUserById(2);
        console.log('User by ID:', userById);

    } catch (error) {
        console.error(error.message);
    } finally {
        await pool.end();
    }
};

testUserModel();