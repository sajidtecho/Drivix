import { storage } from './storage';

const FAVORITES_KEY = 'drivix_favorite_hub_ids';

export const favoritesService = {
  async getFavoriteIds(): Promise<string[]> {
    const saved = await storage.getItem<string[]>(FAVORITES_KEY);
    return Array.isArray(saved) ? saved : [];
  },

  async isFavorite(hubId: string): Promise<boolean> {
    if (!hubId) return false;
    const ids = await this.getFavoriteIds();
    return ids.includes(hubId);
  },

  async toggleFavorite(hubId: string): Promise<string[]> {
    if (!hubId) return this.getFavoriteIds();
    const ids = await this.getFavoriteIds();
    const next = ids.includes(hubId)
      ? ids.filter((id) => id !== hubId)
      : [hubId, ...ids];
    await storage.saveItem(FAVORITES_KEY, next);
    return next;
  },
};
