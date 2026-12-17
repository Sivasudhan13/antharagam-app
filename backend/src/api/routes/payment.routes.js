const router  = require('express').Router();
const ctrl    = require('../controllers/payment.controller');
const { protect } = require('../middleware/auth');
const express = require('express');

// Webhook must receive raw body for signature verification
router.post('/webhook', express.raw({ type: 'application/json' }), ctrl.webhook);

router.get('/offers', ctrl.getActiveOffers);
router.get('/rates',  ctrl.getRates);

router.use(protect);

router.get('/packages',       ctrl.getPackages);
router.post('/create-order',  ctrl.createOrder);
router.post('/verify',        ctrl.verifyPayment);
router.get('/history',        ctrl.getHistory);

module.exports = router;
