import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import CarWashCenter from '../models/CarWashCenter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Minimal RFC-4180 compliant CSV line parser (handles quoted fields containing commas).
 */
const parseCsvLine = (line) => {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
};

const loadCentresFromCsv = (csvPath) => {
  const content = fs.readFileSync(csvPath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });

    const parsedServices = row.services
      ? row.services.split('|').map((s) => s.trim()).filter(Boolean)
      : ['car wash'];

    return {
      name: row.name,
      city: row.city || 'Noida',
      locality: row.locality || row.city || 'Noida',
      address: row.address || `${row.locality || row.city || 'Noida'}`,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      phone: row.phone || '+91 98100 12345',
      website: row.website || null,
      services: parsedServices,
      external_id: row.external_id || undefined,
      rating: row.rating ? Number(row.rating) : 4.8,
      startingPrice: row.startingPrice ? Number(row.startingPrice) : 299,
    };
  }).filter((item) => item.name && Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
};

export const seedCarWashCenters = async () => {
  try {
    const csvPath = path.resolve(__dirname, '../../../car_spa_centres_ncr.csv');
    const jsonPath = path.resolve(__dirname, '../../../car_spa_centres_ncr.json');

    let rawData = [];
    let sourceLabel = '';

    if (fs.existsSync(csvPath)) {
      rawData = loadCentresFromCsv(csvPath);
      sourceLabel = 'car_spa_centres_ncr.csv';
    } else if (fs.existsSync(jsonPath)) {
      rawData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
      sourceLabel = 'car_spa_centres_ncr.json';
    } else {
      console.warn('[Seed] Neither car_spa_centres_ncr.csv nor car_spa_centres_ncr.json found.');
      return;
    }

    if (!rawData.length) {
      console.warn(`[Seed] No valid Car Spa records found in ${sourceLabel}.`);
      return;
    }

    const operations = rawData.map((item) => {
      const lowerName = item.name.toLowerCase();
      const services = Array.isArray(item.services) && item.services.length > 0
        ? item.services
        : ['car wash'];

      const supportedVehicles = ['car'];
      if (!lowerName.includes('truck')) {
        supportedVehicles.push('bike');
      }
      if (lowerName.includes('auto') || lowerName.includes('heavy') || item.city === 'Greater Noida') {
        supportedVehicles.push('bus_truck');
      }

      const doc = {
        name: item.name,
        city: item.city || 'Noida',
        locality: item.locality || item.city || 'Noida',
        address: item.address,
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        phone: item.phone || '+91 98100 12345',
        website: item.website || null,
        supportedVehicles,
        services,
        pricing: {
          bike: 149,
          car: Number(item.startingPrice) || 299,
          bus_truck: 799,
        },
        rating: Number(item.rating) || 4.8,
        reviewsCount: 68,
        operatingHours: '08:00 AM - 08:30 PM',
        external_id: item.external_id,
        isActive: true,
      };

      // Idempotent upsert: only insert missing centres, preserving any admin updates
      const filter = item.external_id
        ? { external_id: item.external_id }
        : { name: item.name, city: doc.city };

      return {
        updateOne: {
          filter,
          update: { $setOnInsert: doc },
          upsert: true,
        },
      };
    });

    const result = await CarWashCenter.bulkWrite(operations, { ordered: false });
    if (result.upsertedCount > 0) {
      console.log(`[Seed] Inserted ${result.upsertedCount} new Car Spa centres from ${sourceLabel}.`);
    } else {
      console.log(`[Seed] Car Spa centres already synced (${rawData.length} records in ${sourceLabel}).`);
    }
  } catch (err) {
    console.error('[Seed] Error seeding Car Spa centres:', err);
  }
};
