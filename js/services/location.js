/* ==========================================================================
   MUWAZIB 0.20.1 — Location, Prayer Preferences & Offline Qibla Math
   Local-first settings in localStorage. Default: Dhaka, Bangladesh (Karachi / Hanafi).
   No GPS permission is requested unless the user taps "Use my location".
   ========================================================================== */

import { safeSetItem } from './storage.js';

const KEY = 'muwazib-location-v1';

export const KAABA = { lat: 21.4225, lng: 39.8262 };

export const PRESET_CITIES = [
  { id: 'dhaka', name: 'Dhaka, Bangladesh', nameBn: 'ঢাকা, বাংলাদেশ', lat: 23.8103, lng: 90.4125, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'chattogram', name: 'Chattogram, Bangladesh', nameBn: 'চট্টগ্রাম, বাংলাদেশ', lat: 22.3569, lng: 91.7832, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'sylhet', name: 'Sylhet, Bangladesh', nameBn: 'সিলেট, বাংলাদেশ', lat: 24.8949, lng: 91.8687, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'rajshahi', name: 'Rajshahi, Bangladesh', nameBn: 'রাজশাহী, বাংলাদেশ', lat: 24.3745, lng: 88.6042, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'khulna', name: 'Khulna, Bangladesh', nameBn: 'খুলনা, বাংলাদেশ', lat: 22.8456, lng: 89.5403, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'barishal', name: 'Barishal, Bangladesh', nameBn: 'বরিশাল, বাংলাদেশ', lat: 22.701, lng: 90.3535, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'rangpur', name: 'Rangpur, Bangladesh', nameBn: 'রংপুর, বাংলাদেশ', lat: 25.7439, lng: 89.2752, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'mymensingh', name: 'Mymensingh, Bangladesh', nameBn: 'ময়মনসিংহ, বাংলাদেশ', lat: 24.7471, lng: 90.4203, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'kolkata', name: 'Kolkata, India', nameBn: 'কলকাতা, ভারত', lat: 22.5726, lng: 88.3639, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'karachi', name: 'Karachi, Pakistan', nameBn: 'করাচি, পাকিস্তান', lat: 24.8607, lng: 67.0011, method: 'Karachi', madhab: 'Hanafi' },
  { id: 'makkah', name: 'Makkah, Saudi Arabia', nameBn: 'মক্কা, সৌদি আরব', lat: 21.3891, lng: 39.8579, method: 'UmmAlQura', madhab: 'Shafi' },
  { id: 'madinah', name: 'Madinah, Saudi Arabia', nameBn: 'মদিনা, সৌদি আরব', lat: 24.5247, lng: 39.5692, method: 'UmmAlQura', madhab: 'Shafi' },
  { id: 'cairo', name: 'Cairo, Egypt', nameBn: 'কায়রো, মিশর', lat: 30.0444, lng: 31.2357, method: 'Egyptian', madhab: 'Shafi' },
  { id: 'istanbul', name: 'Istanbul, Turkey', nameBn: 'ইস্তানবুল, তুরস্ক', lat: 41.0082, lng: 28.9784, method: 'Turkey', madhab: 'Hanafi' },
  { id: 'kuala-lumpur', name: 'Kuala Lumpur, Malaysia', nameBn: 'কুয়ালালামপুর, মালয়েশিয়া', lat: 3.139, lng: 101.6869, method: 'Singapore', madhab: 'Shafi' },
  { id: 'london', name: 'London, UK', nameBn: 'লন্ডন, যুক্তরাজ্য', lat: 51.5074, lng: -0.1278, method: 'MoonsightingCommittee', madhab: 'Hanafi' },
  { id: 'new-york', name: 'New York, USA', nameBn: 'নিউ ইয়র্ক, যুক্তরাষ্ট্র', lat: 40.7128, lng: -74.006, method: 'NorthAmerica', madhab: 'Shafi' },
  { id: 'toronto', name: 'Toronto, Canada', nameBn: 'টরন্টো, কানাডা', lat: 43.6532, lng: -79.3832, method: 'NorthAmerica', madhab: 'Shafi' },
  { id: 'dubai', name: 'Dubai, UAE', nameBn: 'দুবাই, সংযুক্ত আরব আমিরাত', lat: 25.2048, lng: 55.2708, method: 'Dubai', madhab: 'Shafi' },
];

export const DEFAULT_LOCATION = {
  id: 'dhaka',
  name: 'Dhaka, Bangladesh',
  nameBn: 'ঢাকা, বাংলাদেশ',
  lat: 23.8103,
  lng: 90.4125,
  method: 'Karachi',
  madhab: 'Hanafi',
  source: 'preset',
};

export function getLocationPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Number.isFinite(raw.lat) && Number.isFinite(raw.lng)) {
      return {
        ...DEFAULT_LOCATION,
        ...raw,
        lat: Math.max(-90, Math.min(90, Number(raw.lat))),
        lng: Math.max(-180, Math.min(180, Number(raw.lng))),
        madhab: raw.madhab === 'Shafi' ? 'Shafi' : 'Hanafi',
      };
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_LOCATION };
}

export function setLocationPrefs(patch) {
  const next = { ...getLocationPrefs(), ...patch };
  try {
    safeSetItem(KEY, JSON.stringify(next), { critical: true });
  } catch { /* ignore */ }
  return next;
}

export function requestBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        const code = err?.code === 1 ? 'denied' : err?.code === 2 ? 'unavailable' : 'timeout';
        reject(new Error(code));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600_000 }
    );
  });
}

/* Spherical great-circle initial bearing from (lat, lng) to the Kaaba (true north). */
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function calculateQibla(lat, lng) {
  const φ1 = toRad(lat);
  const φ2 = toRad(KAABA.lat);
  const Δλ = toRad(KAABA.lng - lng);

  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;

  // Haversine distance in km
  const R = 6371;
  const dφ = toRad(KAABA.lat - lat);
  const a = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const distanceKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const compassBearing = dirs[Math.round(bearing / 22.5) % 16];

  return {
    qibla_direction: Number(bearing.toFixed(2)),
    compass_bearing: compassBearing,
    distance_km: Number(distanceKm.toFixed(1)),
  };
}

/* Computes next fard prayer & exact remaining seconds from prayer_datetimes (timezone-aware)
   with safe fallback to HH:MM local strings.
   Sunrise is intentionally EXCLUDED from current/next prayer because Sunrise is not a prayer;
   it is returned separately via `sunrise` and `fajrEnded` so the UI can note when Fajr ends. */
const FARD_ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function parsePrayerTimeMs(pt, pdt, key, nowMs) {
  let targetMs = NaN;
  if (pdt?.[key]) targetMs = Date.parse(pdt[key]);
  if (!Number.isFinite(targetMs)) {
    const [hh, mm] = String(pt[key]).split(':').map(Number);
    const d = new Date(nowMs);
    d.setHours(hh || 0, mm || 0, 0, 0);
    targetMs = d.getTime();
  }
  return targetMs;
}

export function computeNextPrayer(data, nowMs = Date.now()) {
  const pt = data?.prayer_times;
  const pdt = data?.prayer_datetimes;
  if (!pt) return null;

  const list = FARD_ORDER.filter((k) => pt[k]).map((k) => ({
    key: k,
    time: pt[k],
    targetMs: parsePrayerTimeMs(pt, pdt, k, nowMs),
  }));

  if (!list.length) return null;

  const sunrise = pt.sunrise
    ? { key: 'sunrise', time: pt.sunrise, targetMs: parsePrayerTimeMs(pt, pdt, 'sunrise', nowMs) }
    : null;

  let current = list[list.length - 1];
  let next = null;
  for (let i = 0; i < list.length; i++) {
    if (list[i].targetMs > nowMs) {
      next = list[i];
      current = i > 0 ? list[i - 1] : list[list.length - 1];
      break;
    }
  }
  if (!next) {
    // After Isha: next prayer is tomorrow's Fajr (+24h estimate)
    const fajrItem = list.find((x) => x.key === 'fajr') || list[0];
    next = { key: fajrItem.key, time: fajrItem.time, targetMs: fajrItem.targetMs + 86400_000, tomorrow: true };
    current = list[list.length - 1];
  }
  const fajrEnded = !!(sunrise && nowMs >= sunrise.targetMs && next.key === 'dhuhr');
  const diffSec = Math.max(0, Math.floor((next.targetMs - nowMs) / 1000));
  return { current, next, diffSec, list, sunrise, fajrEnded };
}

export function formatCountdown(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
