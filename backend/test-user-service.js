// dummy test file for testing the user model functions
const { IsEmailExists, IsIDExists } = require('./services/user.service');


const testUserService = async () => {
    try {
        const emailExists = await IsEmailExists('john5.doe@gmail.com');
        console.log('Email exists:', emailExists);

        const idExists = await IsIDExists(10);
        console.log('ID exists:', idExists);
    } catch (error) {
        console.error('Error testing user service:', error.message);
    }
};

testUserService();