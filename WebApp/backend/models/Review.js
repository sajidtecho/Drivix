import mongoose from 'mongoose';

const ReviewSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  bookingId: {
    type: String,
    default: null,
  },
  facilityId: {
    type: String,
    required: true,
  },
  facilityName: {
    type: String,
    default: '',
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  comment: {
    type: String,
    default: '',
    trim: true,
    maxlength: 500,
  },
}, {
  timestamps: true,
});

ReviewSchema.index({ facilityId: 1, createdAt: -1 });
ReviewSchema.index({ userId: 1, bookingId: 1 }, { sparse: true });

const Review = mongoose.model('Review', ReviewSchema);
export default Review;
