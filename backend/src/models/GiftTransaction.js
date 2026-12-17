const mongoose = require('mongoose');
const s = new mongoose.Schema({
  call:     { type: mongoose.Schema.Types.ObjectId, ref: 'Call', required: true },
  sender:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  giftType: { type: mongoose.Schema.Types.ObjectId, ref: 'GiftType', required: true },
  coinCost:  { type: Number, required: true },
  earnValue: { type: Number, required: true },
  senderBalanceBefore:  { type: Number },
  senderBalanceAfter:   { type: Number },
  receiverEarnBefore:   { type: Number },
  receiverEarnAfter:    { type: Number },
}, { timestamps: true });
s.index({ call: 1 });
s.index({ sender: 1, createdAt: -1 });
module.exports = mongoose.model('GiftTransaction', s);
