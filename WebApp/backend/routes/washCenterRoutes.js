import express from 'express';
import mongoose from 'mongoose';
import CarWashCenter from '../models/CarWashCenter.js';
import CarSpaBooking from '../models/CarSpaBooking.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @route   POST /api/v1/car-spa/bookings
 * @desc    Create a persistent Car Spa slot booking (pay at studio)
 */
router.post('/bookings', protect, async (req, res) => {
  try {
    const { centerId, vehicleType = 'car', vehicleNumber = '', serviceName, scheduledDate, timeSlot } = req.body;

    if (!centerId || !mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({ success: false, message: 'Valid centerId is required.' });
    }
    if (!scheduledDate || !timeSlot) {
      return res.status(400).json({ success: false, message: 'Please select a date and time slot.' });
    }

    const center = await CarWashCenter.findOne({ _id: centerId, isActive: true });
    if (!center) {
      return res.status(404).json({ success: false, message: 'Car Spa centre not found.' });
    }

    const resolvedType = ['car', 'bike', 'bus_truck'].includes(vehicleType) ? vehicleType : 'car';
    const estimatedPrice = center.pricing?.[resolvedType] ?? 299;

    const booking = await CarSpaBooking.create({
      bookingRef: `SPA-${Date.now().toString(36).toUpperCase()}`,
      userId: req.user._id,
      centerId: center._id,
      centerName: center.name,
      vehicleType: resolvedType,
      vehicleNumber: String(vehicleNumber || '').trim().toUpperCase(),
      serviceName: serviceName || 'Car Wash & Spa',
      scheduledDate: String(scheduledDate),
      timeSlot: String(timeSlot),
      estimatedPrice,
      status: 'Confirmed',
      paymentMode: 'PAY_AT_STUDIO',
    });

    return res.status(201).json({ success: true, data: booking });
  } catch (error) {
    console.error('[CarSpaRoutes] Booking create error:', error);
    return res.status(500).json({ success: false, message: 'Server error creating Car Spa booking.' });
  }
});

/**
 * @route   GET /api/v1/car-spa/bookings/my
 * @desc    List authenticated user's Car Spa bookings
 */
router.get('/bookings/my', protect, async (req, res) => {
  try {
    const bookings = await CarSpaBooking.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50);
    return res.status(200).json({ success: true, count: bookings.length, data: bookings });
  } catch (error) {
    console.error('[CarSpaRoutes] Fetch my bookings error:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching Car Spa bookings.' });
  }
});

/**
 * @route   PATCH /api/v1/car-spa/bookings/:id/cancel
 * @desc    Cancel user's own Car Spa booking
 */
router.patch('/bookings/:id/cancel', protect, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }
    const booking = await CarSpaBooking.findOne({ _id: id, userId: req.user._id });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Car Spa booking not found.' });
    }
    booking.status = 'Cancelled';
    await booking.save();
    return res.status(200).json({ success: true, data: booking });
  } catch (error) {
    console.error('[CarSpaRoutes] Cancel booking error:', error);
    return res.status(500).json({ success: false, message: 'Server error cancelling Car Spa booking.' });
  }
});

/**
 * @route   GET /api/v1/car-spa  (alias: /api/v1/wash-centers)
 * @desc    Get all Car Spa centres with vehicle type, city, service & search filters
 */
router.get('/', async (req, res) => {
  try {
    const { vehicleType, city, service, search } = req.query;
    const query = { isActive: true };

    if (vehicleType && vehicleType !== 'all') {
      query.supportedVehicles = vehicleType;
    }

    if (city && city !== 'all') {
      query.city = city;
    }

    if (service && service !== 'all') {
      query.services = { $regex: escapeRegex(service), $options: 'i' };
    }

    if (search) {
      const safeSearch = escapeRegex(search.trim());
      if (safeSearch) {
        query.$or = [
          { name: { $regex: safeSearch, $options: 'i' } },
          { locality: { $regex: safeSearch, $options: 'i' } },
          { address: { $regex: safeSearch, $options: 'i' } },
          { city: { $regex: safeSearch, $options: 'i' } },
          { services: { $regex: safeSearch, $options: 'i' } },
        ];
      }
    }

    const centers = await CarWashCenter.find(query).sort({ rating: -1, name: 1 });
    res.status(200).json({
      success: true,
      count: centers.length,
      data: centers,
    });
  } catch (error) {
    console.error('[CarSpaRoutes] Error fetching centres:', error);
    res.status(500).json({ success: false, message: 'Server error fetching Car Spa centres' });
  }
});

/**
 * @route   GET /api/v1/car-spa/:id  (alias: /api/v1/wash-centers/:id)
 * @desc    Get a single Car Spa centre by MongoDB ObjectId
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid Car Spa centre ID' });
    }

    const center = await CarWashCenter.findOne({ _id: id, isActive: true });
    if (!center) {
      return res.status(404).json({ success: false, message: 'Car Spa centre not found' });
    }

    return res.status(200).json({ success: true, data: center });
  } catch (error) {
    console.error('[CarSpaRoutes] Error fetching centre details:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching Car Spa centre' });
  }
});

export default router;
