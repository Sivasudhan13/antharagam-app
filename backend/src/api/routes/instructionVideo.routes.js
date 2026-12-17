/**
 * Instruction Video Routes
 * (replaces ad.routes.js)
 *
 * Public  (authenticated users):
 *   GET  /api/instruction-videos/active          → getActive
 *   POST /api/instruction-videos/:id/event       → recordEvent
 *
 * Admin only (protect + authorize('admin')):
 *   POST   /api/instruction-videos/upload        → uploadVideo  (multipart/form-data)
 *   GET    /api/instruction-videos/admin         → listAll
 *   PUT    /api/instruction-videos/:id           → updateMetadata
 *   PUT    /api/instruction-videos/:id/replace   → replaceVideoFile (multipart/form-data)
 *   DELETE /api/instruction-videos/:id           → deleteVideo
 */

const router = require('express').Router();
const ctrl   = require('../controllers/instructionVideo.controller');
const { protect, authorize } = require('../middleware/auth');

// ── Public (any authenticated user) ──────────────────────────────────────────
router.get('/active',         protect, ctrl.getActive);
router.post('/:id/event',     protect, ctrl.recordEvent);

// ── Admin only ───────────────────────────────────────────────────────────────
router.post('/upload',        protect, authorize('admin'), ctrl.uploadVideo);
router.get('/admin',          protect, authorize('admin'), ctrl.listAll);
router.put('/:id/replace',    protect, authorize('admin'), ctrl.replaceVideoFile);
router.put('/:id',            protect, authorize('admin'), ctrl.updateMetadata);
router.delete('/:id',         protect, authorize('admin'), ctrl.deleteVideo);

module.exports = router;
