import { apiClient } from './client';

export interface PromoValidationResult {
  success: boolean;
  code: string;
  description: string;
  discountAmount: number;
  finalAmount: number;
}

export interface ReviewItem {
  _id: string;
  facilityId: string;
  facilityName?: string;
  rating: number;
  comment: string;
  createdAt: string;
  userId?: { name?: string; fullName?: string };
}

export const featureApi = {
  validatePromo: async (code: string, amount: number): Promise<PromoValidationResult> => {
    const res = await apiClient.post<PromoValidationResult>('/promos/validate', { code, amount });
    return res.data;
  },

  submitReview: async (payload: {
    bookingId?: string;
    facilityId: string;
    facilityName?: string;
    rating: number;
    comment?: string;
  }): Promise<ReviewItem> => {
    const res = await apiClient.post<{ success: boolean; data: ReviewItem }>('/reviews', payload);
    return res.data.data;
  },

  getFacilityReviews: async (facilityId: string): Promise<{ averageRating: number; count: number; data: ReviewItem[] }> => {
    const res = await apiClient.get(`/reviews/facility/${facilityId}`);
    return res.data;
  },
};
