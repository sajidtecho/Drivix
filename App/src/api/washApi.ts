import { apiClient } from './client';
import { CarWashCenter } from '../types';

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
      // Return empty array when no data exists or API is unreachable (no mock data)
      return [];
    }
  },
};
