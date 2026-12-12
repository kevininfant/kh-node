const express = require('express');
const welcomeController = require(
    '../../controllers/welcome.controller'
);

const router = express.Router();

router.get('/welcome', welcomeController.index);

module.exports = router;
