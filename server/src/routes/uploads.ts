import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { upload, fileCategory } from '../middleware/upload';

const router = Router();

// POST /api/uploads — upload one file, returns metadata to attach to a message
router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file received' });
    return;
  }
  res.json({
    file: {
      url: `/uploads/${req.file.filename}`,
      name: req.file.originalname,
      size: req.file.size,
      mime: req.file.mimetype,
    },
    category: fileCategory(req.file.mimetype),
  });
});

export default router;
