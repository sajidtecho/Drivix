import express from 'express';
import PromoCode from '../models/PromoCode.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

export const seedDefaultPromos = async () => {
  try {
    const defaults = [
      {
        code: 'DRIVIX50',
        discountType: 'flat',
        discountValue: 50,
        minOrderAmount: 100,
        description: 'Flat ₹50 off on parking bookings of ₹100 or more',
        isActive: true,
      },
      {
        code: 'WELCOME20',
        discountType: 'percent',
        discountValue: 20,
        maxDiscount: 60,
        minOrderAmount: 50,
        description: '20% off (up to ₹60) on your booking',
        isActive: true,
      },
    ];

    await PromoCode.bulkWrite(
      defaults.map((promo) => ({
        updateOne: {
          filter: { code: promo.code },
          update: { $setOnInsert: promo },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  } catch (err) {
    console.warn('[Seed] PromoCode seed warning:', err.message);
  }
};

/**
 * @route   GET /api/v1/promos
 * @desc    List currently active promo codes
 */
router.get('/', async (_req, res) => {
  try {
    const now = new Date();
    const promos = await PromoCode.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }).select('code discountType discountValue maxDiscount minOrderAmount description');

    return res.status(200).json({ success: true, data: promos });
  } catch (err) {
    console.error('[PromoRoutes] Error listing promos:', err);
    return res.status(500).json({ success: false, message: 'Failed to load promo codes' });
  }
});

/**
 * @route   POST /api/v1/promos/validate
 * @desc    Validate a promo code against a booking subtotal
 */
router.post('/validate', protect, async (req, res) => {
  try {
    const rawCode = String(req.body.code || '').trim().toUpperCase();
    const amount = Number(req.body.amount || 0);

    if (!rawCode) {
      return res.status(400).json({ success: false, message: 'Please enter a promo code.' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid order amount.' });
    }

    const promo = await PromoCode.findOne({ code: rawCode, isActive: true });
    if (!promo) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive promo code.' });
    }
    if (promo.expiresAt && promo.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: 'This promo code has expired.' });
    }
    if (amount < promo.minOrderAmount) {
      return res.status(400).json({
        success: false,
        message: `Minimum order of ₹${promo.minOrderAmount} required for ${promo.code}.`,
      });
    }

    let discount = promo.discountType === 'percent'
      ? (amount * promo.discountValue) / 100
      : promo.discountValue;

    if (promo.maxDiscount !== null && promo.maxDiscount !== undefined) {
      discount = Math.min(discount, promo.maxDiscount);
    }
    discount = Math.round(Math.min(discount, amount));

    return res.status(200).json({
      success: true,
      code: promo.code,
      description: promo.description,
      discountAmount: discount,
      finalAmount: Math.max(0, Math.round(amount - discount)),
    });
  } catch (err) {
    console.error('[PromoRoutes] Validation error:', err);
    return res.status(500).json({ success: false, message: 'Unable to validate promo code.' });
  }
});

export default router;
