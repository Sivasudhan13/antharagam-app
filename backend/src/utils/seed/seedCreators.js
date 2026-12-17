/**
 * seedCreators.js — Seed approved female creators for the male dashboard.
 * Run: node src/utils/seed/seedCreators.js (from the backend directory)
 *
 * Creates 4 approved female creators if none already exist.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../../models/User');
mongoose.connect(process.env.MONGO_URI).then(async () => {
  // create 4 approved female creators if none exist
  const count = await User.countDocuments({ role: 'female', verificationStatus: 'approved' });
  if (count === 0) {
    await User.insertMany([
      { phone: '8888888881', name: 'Priya Devi', role: 'female', language: 'tamil', avatar: '👩', status: 'active', verificationStatus: 'approved', earningsBalance: 1200, totalEarned: 5400, totalCalls: 48, totalCallMinutes: 240, isOnline: true, availability: { audioEnabled: true, videoEnabled: true }, rating: 4.8, ratingCount: 42 },
      { phone: '8888888882', name: 'Kavitha S', role: 'female', language: 'tamil', avatar: '👩\u200d🦱', status: 'active', verificationStatus: 'approved', earningsBalance: 800, totalEarned: 3200, totalCalls: 31, totalCallMinutes: 180, isOnline: false, availability: { audioEnabled: true, videoEnabled: false }, rating: 4.5, ratingCount: 28 },
      { phone: '8888888883', name: 'Meena R', role: 'female', language: 'hindi', avatar: '🧕', status: 'active', verificationStatus: 'approved', earningsBalance: 2100, totalEarned: 9800, totalCalls: 92, totalCallMinutes: 540, isOnline: true, availability: { audioEnabled: true, videoEnabled: true }, rating: 4.9, ratingCount: 86 },
      { phone: '8888888884', name: 'Anjali M', role: 'female', language: 'malayalam', avatar: '👩\u200d🦰', status: 'active', verificationStatus: 'approved', earningsBalance: 650, totalEarned: 2100, totalCalls: 19, totalCallMinutes: 95, isOnline: true, availability: { audioEnabled: false, videoEnabled: true }, rating: 4.3, ratingCount: 15 },
    ]);
    console.log('Seeded 4 female creators');
  } else {
    console.log('Female creators already exist:', count);
  }
  process.exit(0);
});
