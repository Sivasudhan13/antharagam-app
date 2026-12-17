const Advertisement = require('../../models/Advertisement');
const { parseVideoUrl } = require('../../utils/videoUrlParser');
const { success, error } = require('../../utils/apiResponse');

exports.getActiveAds = async (req, res) => {
  const { role } = req.query;
  const now = new Date();
  const filter = {
    isActive: true,
    $and: [
      { $or: [{ startDate: { $exists: false } }, { startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ expiryDate: { $exists: false } }, { expiryDate: null }, { expiryDate: { $gt: now } }] },
    ],
  };
  if (role && role !== 'admin') {
    filter.targetAudience = { $in: ['all', role] };
  }
  const ads = await Advertisement.find(filter).sort({ priority: -1 }).select('-uniqueViewers');
  return success(res, ads);
};

exports.recordEvent = async (req, res) => {
  const { event, userId } = req.body;
  const validEvents = ['impression','start','complete','click','dismiss'];
  if (!validEvents.includes(event)) return error(res, 'Invalid event', 400);
  const inc = {};
  if (event === 'impression') inc.impressions = 1;
  if (event === 'start')      inc.videoStarts = 1;
  if (event === 'complete')   inc.videoCompletions = 1;
  if (event === 'click')      inc.clicks = 1;
  if (event === 'dismiss')    inc.dismissals = 1;
  const updateOp = { $inc: inc };
  if (event === 'impression' && userId) {
    updateOp.$addToSet = { uniqueViewers: userId };
  }
  await Advertisement.findByIdAndUpdate(req.params.id, updateOp);
  return success(res, {});
};
