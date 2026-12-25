import express from 'express';
import mongoose from 'mongoose';
import CarWashCenter from '../models/CarWashCenter.js';

const router = express.Router();

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
