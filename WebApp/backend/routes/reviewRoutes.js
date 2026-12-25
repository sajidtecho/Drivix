import express from 'express';
import Review from '../models/Review.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

/**
 * @route   POST /api/v1/reviews
 * @desc    Submit a post-parking rating & review
 */
router.post('/', protect, async (req, res) => {
  try {
    const { bookingId, facilityId, facilityName, rating, comment } = req.body;
    const numericRating = Number(rating);

    if (!facilityId || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'facilityId and rating (1-5) are required.' });
    }

    const review = await Review.create({
      userId: req.user._id,
      bookingId: bookingId || null,
      facilityId: String(facilityId),
      facilityName: String(facilityName || ''),
      rating: Math.round(numericRating),
      comment: String(comment || '').slice(0, 500),
    });

    return res.status(201).json({ success: true, data: review });
  } catch (err) {
    console.error('[ReviewRoutes] Create error:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit review.' });
  }
});

/**
 * @route   GET /api/v1/reviews/facility/:facilityId
 * @desc    Fetch average rating & recent reviews for a parking hub
 */
router.get('/facility/:facilityId', async (req, res) => {
  try {
    const { facilityId } = req.params;
    const reviews = await Review.find({ facilityId: String(facilityId) })
      .sort({ createdAt: -1 })
      .limit(25)
      .populate('userId', 'name fullName');

    const count = reviews.length;
    const averageRating = count > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
      : 0;

    return res.status(200).json({
      success: true,
      averageRating,
      count,
      data: reviews,
    });
  } catch (err) {
    console.error('[ReviewRoutes] Fetch error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load reviews.' });
  }
});

export default router;
