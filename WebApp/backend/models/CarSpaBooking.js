import mongoose from 'mongoose';

const CarSpaBookingSchema = new mongoose.Schema({
  bookingRef: {
    type: String,
    required: true,
    unique: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  centerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CarWashCenter',
    required: true,
  },
  centerName: {
    type: String,
    required: true,
  },
  vehicleType: {
    type: String,
    enum: ['car', 'bike', 'bus_truck'],
    default: 'car',
  },
  vehicleNumber: {
    type: String,
    default: '',
    uppercase: true,
    trim: true,
  },
  serviceName: {
    type: String,
    default: 'Car Wash & Spa',
  },
  scheduledDate: {
    type: String,
    required: true,
  },
  timeSlot: {
    type: String,
    required: true,
  },
  estimatedPrice: {
    type: Number,
    required: true,
  },
  status: {
    type: String,
    enum: ['Confirmed', 'Completed', 'Cancelled'],
    default: 'Confirmed',
  },
  paymentMode: {
    type: String,
    default: 'PAY_AT_STUDIO',
  },
}, {
  timestamps: true,
});

CarSpaBookingSchema.index({ userId: 1, createdAt: -1 });
CarSpaBookingSchema.index({ centerId: 1, scheduledDate: 1, timeSlot: 1 });

const CarSpaBooking = mongoose.model('CarSpaBooking', CarSpaBookingSchema);
export default CarSpaBooking;
