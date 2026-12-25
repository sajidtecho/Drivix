import { apiClient } from './client';
import { CarWashCenter } from '../types';

export interface CarSpaBookingRecord {
  _id: string;
  bookingRef: string;
  centerId: string;
  centerName: string;
  vehicleType: 'car' | 'bike' | 'bus_truck';
  vehicleNumber: string;
  serviceName: string;
  scheduledDate: string;
  timeSlot: string;
  estimatedPrice: number;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  createdAt: string;
}

export const washApi = {
  getWashCenters: async (params?: { vehicleType?: string; city?: string; service?: string; search?: string }): Promise<CarWashCenter[]> => {
    try {
      let res;
      try {
        res = await apiClient.get<any>('/car-spa', { params });
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await apiClient.get<any>('/wash-centers', { params });
        } else {
          throw err;
        }
      }
      if (res.data && res.data.success && Array.isArray(res.data.data)) {
        return res.data.data;
      }
      if (Array.isArray(res.data)) {
        return res.data;
      }
      return [];
    } catch {
      return [];
    }
  },

  createCarSpaBooking: async (payload: {
    centerId: string;
    vehicleType: 'car' | 'bike' | 'bus_truck';
    vehicleNumber?: string;
    serviceName?: string;
    scheduledDate: string;
    timeSlot: string;
  }): Promise<CarSpaBookingRecord> => {
    const res = await apiClient.post<{ success: boolean; data: CarSpaBookingRecord }>('/car-spa/bookings', payload);
    return res.data.data;
  },

  getMyCarSpaBookings: async (): Promise<CarSpaBookingRecord[]> => {
    try {
      const res = await apiClient.get<{ success: boolean; data: CarSpaBookingRecord[] }>('/car-spa/bookings/my');
      return Array.isArray(res.data?.data) ? res.data.data : [];
    } catch {
      return [];
    }
  },

  cancelCarSpaBooking: async (id: string): Promise<CarSpaBookingRecord> => {
    const res = await apiClient.patch<{ success: boolean; data: CarSpaBookingRecord }>(`/car-spa/bookings/${id}/cancel`);
    return res.data.data;
  },
};
