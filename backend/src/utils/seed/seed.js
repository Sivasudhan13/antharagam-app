/**
 * seed.js — Seed admin user and sample data for development.
 * Run: npm run seed
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User     = require('../../models/User');
const logger   = require('../logger');

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  logger.info('Connected to MongoDB for seeding...');

  // Admin user
  const adminExists = await User.findOne({ phone: '0000000000' });
  if (!adminExists) {
    await User.create({
      phone:    '0000000000',
      name:     'Admin',
      role:     'admin',
      language: 'english',
      status:   'active',
    });
    logger.info('Admin user created: phone=0000000000');
  }

  // Sample male user
  const maleExists = await User.findOne({ phone: '9999999991' });
  if (!maleExists) {
    await User.create({
      phone:       '9999999991',
      name:        'Arjun Kumar',
      role:        'male',
      language:    'tamil',
      coinBalance: 500,
      status:      'active',
    });
    logger.info('Sample male user created: phone=9999999991');
  }

  // Sample female host
  const femaleExists = await User.findOne({ phone: '9999999992' });
  if (!femaleExists) {
    await User.create({
      phone:              '9999999992',
      name:               'Priya Sharma',
      role:               'female',
      language:           'tamil',
      verificationStatus: 'approved',
      status:             'active',
      earningsBalance:    8200,
      totalEarned:        14850,
      availability:       { audioEnabled: true, videoEnabled: true },
    });
    logger.info('Sample female host created: phone=9999999992');
  }

  logger.info('Seeding complete.');
  await mongoose.disconnect();
};

seed().catch(err => {
  logger.error(`Seed failed: ${err.message}`);
  process.exit(1);
});
