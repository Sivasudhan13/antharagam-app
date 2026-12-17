const mongoose = require('mongoose');
const platformSettingsSchema = new mongoose.Schema({
  audioCoinRate:       { type: Number, default: 20  },   // 20 coins/min
  videoCoinRate:       { type: Number, default: 60  },   // 60 coins/min
  audioEarnRate:       { type: Number, default: 4   },   // ₹4/min
  videoEarnRate:       { type: Number, default: 10  },   // ₹10/min
  platformCommission:  { type: Number, default: 0   },
  minWithdrawal:       { type: Number, default: 100 },
  tdsRate:             { type: Number, default: 0.10 },
  minCallBillSeconds:  { type: Number, default: 5  },
}, { timestamps: true });
platformSettingsSchema.statics.getSingleton = async function () {
  let doc = await this.findOne();
  if (!doc) doc = await this.create({});
  return doc;
};
module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);



