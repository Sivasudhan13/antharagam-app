/**
 * seedPackages.js — Seed new coin packages and update platform rates.
 * Run once: node src/utils/seed/seedPackages.js
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const mongoose = require('mongoose');
const CoinPackage = require('../../models/CoinPackage');
const PlatformSettings = require('../../models/PlatformSettings');

const NEW_PACKAGES = [
  { packageId: 'pkg_trial',    name: 'Trial',         coins: 40,    bonus: 0, priceRupees: 19,   originalPrice: 69,   sortOrder: 1, badge: 'NEW',        isActive: true },
  { packageId: 'pkg_mini',     name: 'Mini',          coins: 120,   bonus: 0, priceRupees: 49,   originalPrice: 179,  sortOrder: 2, badge: '',           isActive: true },
  { packageId: 'pkg_starter',  name: 'Starter',       coins: 270,   bonus: 0, priceRupees: 99,   originalPrice: 340,  sortOrder: 3, badge: '',           isActive: true },
  { packageId: 'pkg_super',    name: 'Super Special', coins: 700,   bonus: 0, priceRupees: 199,  originalPrice: 500,  sortOrder: 4, badge: 'POPULAR',    isActive: true },
  { packageId: 'pkg_mega',     name: 'Mega Coin Offer', coins: 1500, bonus: 0, priceRupees: 399, originalPrice: 1299, sortOrder: 5, badge: 'RECOMMENDED', isActive: true },
  { packageId: 'pkg_premium',  name: 'Premium',       coins: 2400,  bonus: 0, priceRupees: 699,  originalPrice: 1799, sortOrder: 6, badge: '',           isActive: true },
  { packageId: 'pkg_saver',    name: 'Super Saver',   coins: 4500,  bonus: 0, priceRupees: 1199, originalPrice: 2399, sortOrder: 7, badge: 'BEST VALUE', isActive: true },
  { packageId: 'pkg_ultimate', name: 'Ultimate',      coins: 11500, bonus: 0, priceRupees: 2999, originalPrice: 4999, sortOrder: 8, badge: '',           isActive: true },
];

async function run() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');

  // Remove old packages
  const deleted = await CoinPackage.deleteMany({});
  console.log(`Removed ${deleted.deletedCount} old packages`);

  // Insert new packages
  await CoinPackage.insertMany(NEW_PACKAGES);
  console.log(`Inserted ${NEW_PACKAGES.length} new packages`);

  // Update PlatformSettings
  await PlatformSettings.findOneAndUpdate(
    {},
    {
      audioCoinRate: 20,
      videoCoinRate: 60,
      audioEarnRate: 4,
      videoEarnRate: 10,
    },
    { upsert: true, new: true }
  );
  console.log('PlatformSettings updated: Audio 20 coins/min ₹4 earn | Video 60 coins/min ₹10 earn');

  await mongoose.disconnect();
  console.log('✅ Done');
}

run().catch(e => { console.error(e.message); process.exit(1); });
