import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  Search,
  MapPin,
  Phone,
  Globe,
  Star,
  Clock,
  Navigation,
  Car,
  Bike,
  Truck,
  CheckCircle2,
  X,
  RotateCcw,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { launchLiveGpsNavigation } from '../utils/navigationUtils';

const CITIES = ['all', 'Noida', 'Greater Noida', 'Gurgaon', 'Delhi'];
const VEHICLE_OPTIONS = [
  { id: 'all', label: 'All Vehicles', icon: Sparkles },
  { id: 'car', label: 'Car', icon: Car },
  { id: 'bike', label: 'Bike', icon: Bike },
  { id: 'bus_truck', label: 'Bus / Truck', icon: Truck },
];
const SERVICE_FILTERS = ['all', 'car wash', 'car spa', 'detailing', 'PPF', 'ceramic coating'];

const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const formatServiceLabel = (s) => {
  if (!s) return '';
  if (s.toUpperCase() === 'PPF') return 'PPF';
  return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const CarSpa = () => {
  const navigate = useNavigate();
  const [centres, setCentres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('all');
  const [selectedVehicle, setSelectedVehicle] = useState('all');
  const [selectedService, setSelectedService] = useState('all');
  const [userCoords, setUserCoords] = useState(null);
  const [selectedCentre, setSelectedCentre] = useState(null);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);

  // Grab live user GPS for distance readout
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (pos?.coords?.latitude && pos?.coords?.longitude) {
            setUserCoords({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          }
        },
        () => {
          setUserCoords({ latitude: 28.5355, longitude: 77.391 });
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    }
  }, []);

  // Fetch Car Spa centres from live backend API
  useEffect(() => {
    let isCancelled = false;

    const fetchCentres = async () => {
      setLoading(true);
      setError('');

      const params = new URLSearchParams();
      if (selectedCity !== 'all') params.set('city', selectedCity);
      if (selectedVehicle !== 'all') params.set('vehicleType', selectedVehicle);
      if (selectedService !== 'all') params.set('service', selectedService);
      const qs = params.toString() ? `?${params.toString()}` : '';

      try {
        let res = await fetch(`${API_BASE_URL}/api/v1/car-spa${qs}`);
        // Backward-compatibility fallback if older backend only exposes /wash-centers
        if (res.status === 404) {
          res = await fetch(`${API_BASE_URL}/api/v1/wash-centers${qs}`);
        }
        if (!res.ok) {
          throw new Error(`Unable to load Car Spa centres (HTTP ${res.status})`);
        }
        const json = await res.json();
        const list = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
        if (!isCancelled) {
          setCentres(list);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Error loading Car Spa centres:', err);
          setCentres([]);
          setError('Could not load Car Spa centres right now. Please check your connection and try again.');
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchCentres();
    return () => {
      isCancelled = true;
    };
  }, [selectedCity, selectedVehicle, selectedService]);

  const filteredCentres = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? centres.filter(
          (c) =>
            c.name?.toLowerCase().includes(q) ||
            c.city?.toLowerCase().includes(q) ||
            c.locality?.toLowerCase().includes(q) ||
            c.address?.toLowerCase().includes(q) ||
            (c.services || []).some((s) => s.toLowerCase().includes(q))
        )
      : centres;

    if (!userCoords) return list;
    return [...list].sort((a, b) => {
      const da = calculateDistanceKm(userCoords.latitude, userCoords.longitude, a.latitude, a.longitude) ?? 9999;
      const db = calculateDistanceKm(userCoords.latitude, userCoords.longitude, b.latitude, b.longitude) ?? 9999;
      return da - db;
    });
  }, [centres, searchQuery, userCoords]);

  const getPriceForVehicle = (centre) => {
    const pricing = centre.pricing || { bike: 149, car: 299, bus_truck: 799 };
    if (selectedVehicle === 'bike') return pricing.bike ?? 149;
    if (selectedVehicle === 'bus_truck') return pricing.bus_truck ?? 799;
    return pricing.car ?? 299;
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCity('all');
    setSelectedVehicle('all');
    setSelectedService('all');
  };

  const openBookingModal = (centre) => {
    setSelectedCentre(centre);
    setBookingConfirmed(false);
  };

  const closeBookingModal = () => {
    setSelectedCentre(null);
    setBookingConfirmed(false);
  };

  return (
    <div style={{ minHeight: '100vh', padding: '110px 5% 80px', maxWidth: '1240px', margin: '0 auto' }}>
      {/* Back Header */}
      <button
        onClick={() => navigate(-1)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid var(--glass-border)',
          color: 'var(--text-primary)',
          padding: '9px 16px',
          borderRadius: '12px',
          cursor: 'pointer',
          fontSize: '0.88rem',
          fontWeight: 600,
          marginBottom: '26px',
        }}
      >
        <ArrowLeft size={16} /> Back
      </button>

      {/* Hero Header */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        style={{ marginBottom: '34px' }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(255, 206, 0, 0.12)',
            border: '1px solid rgba(255, 206, 0, 0.35)',
            color: 'var(--accent-primary)',
            padding: '6px 14px',
            borderRadius: '999px',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            marginBottom: '14px',
          }}
        >
          <Sparkles size={14} /> Drivix Core Service
        </div>

        <h1
          style={{
            fontSize: 'clamp(2.2rem, 5vw, 3.2rem)',
            fontWeight: 900,
            fontFamily: 'var(--font-display)',
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            marginBottom: '12px',
          }}
        >
          Drivix <span className="text-gradient">Car Spa</span>
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', maxWidth: '660px', lineHeight: 1.6 }}>
          Discover verified car wash, detailing, PPF, and ceramic coating studios across Delhi NCR. Compare prices, check services, and navigate straight to the bay.
        </p>
      </motion.div>

      {/* Search & Filter Panel */}
      <div
        style={{
          background: 'rgba(255,255,255,0.025)',
          border: '1px solid var(--glass-border)',
          borderRadius: '20px',
          padding: '20px',
          marginBottom: '32px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* Search Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'rgba(0,0,0,0.28)',
            border: '1px solid var(--glass-border)',
            borderRadius: '14px',
            padding: '12px 16px',
          }}
        >
          <Search size={18} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Car Spa by name, sector, city, or service (e.g. PPF, detailing)..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '0.95rem',
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex' }}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Vehicle & City Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {VEHICLE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedVehicle === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setSelectedVehicle(opt.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                    background: active ? 'var(--accent-primary)' : 'rgba(255,255,255,0.03)',
                    color: active ? '#000000' : 'var(--text-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Icon size={14} /> {opt.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {CITIES.map((city) => {
              const active = selectedCity === city;
              return (
                <button
                  key={city}
                  onClick={() => setSelectedCity(city)}
                  style={{
                    padding: '7px 13px',
                    borderRadius: '999px',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                    background: active ? 'rgba(255,206,0,0.16)' : 'transparent',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {city === 'all' ? 'All NCR' : city}
                </button>
              );
            })}
          </div>
        </div>

        {/* Service Tags */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 700, marginRight: '4px', textTransform: 'uppercase' }}>
            Services:
          </span>
          {SERVICE_FILTERS.map((svc) => {
            const active = selectedService === svc;
            return (
              <button
                key={svc}
                onClick={() => setSelectedService(svc)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '8px',
                  border: active ? '1px solid rgba(255,206,0,0.6)' : '1px solid var(--glass-border)',
                  background: active ? 'rgba(255,206,0,0.14)' : 'rgba(255,255,255,0.02)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {svc === 'all' ? 'All Services' : formatServiceLabel(svc)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
          {loading ? 'Loading Car Spa centres...' : `${filteredCentres.length} Car Spa ${filteredCentres.length === 1 ? 'centre' : 'centres'} found`}
        </span>
        {(searchQuery || selectedCity !== 'all' || selectedVehicle !== 'all' || selectedService !== 'all') && (
          <button
            onClick={resetFilters}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'transparent',
              border: 'none',
              color: 'var(--accent-primary)',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={14} /> Reset Filters
          </button>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          style={{
            padding: '20px',
            borderRadius: '16px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#FCA5A5',
            marginBottom: '24px',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '20px' }}>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                height: '250px',
                borderRadius: '20px',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--glass-border)',
              }}
            />
          ))}
        </div>
      ) : filteredCentres.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '64px 20px',
            borderRadius: '24px',
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--glass-border)',
          }}
        >
          <Sparkles size={36} style={{ color: 'var(--accent-primary)', marginBottom: '12px' }} />
          <h3 style={{ fontSize: '1.3rem', fontWeight: 800, marginBottom: '8px' }}>No Car Spa Centres Found</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            Try clearing your search or switching to All NCR to view available studios.
          </p>
          <button
            onClick={resetFilters}
            style={{
              background: 'var(--accent-primary)',
              color: '#000',
              border: 'none',
              padding: '10px 20px',
              borderRadius: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '20px' }}>
          {filteredCentres.map((centre) => {
            const distKm = userCoords
              ? calculateDistanceKm(userCoords.latitude, userCoords.longitude, centre.latitude, centre.longitude)
              : null;
            const startingPrice = getPriceForVehicle(centre);

            return (
              <motion.div
                key={centre._id || centre.external_id || centre.name}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: 'rgba(255,255,255,0.025)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '20px',
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                {/* Title & Rating */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{ minWidth: 0 }}>
                    <h3
                      style={{
                        fontSize: '1.18rem',
                        fontWeight: 800,
                        fontFamily: 'var(--font-display)',
                        color: 'var(--text-primary)',
                        margin: '0 0 6px 0',
                      }}
                    >
                      {centre.name}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                      <MapPin size={14} style={{ flexShrink: 0, color: 'var(--accent-primary)' }} />
                      <span>{centre.address || `${centre.locality}, ${centre.city}`}</span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: 'rgba(255,206,0,0.12)',
                      border: '1px solid rgba(255,206,0,0.3)',
                      padding: '4px 9px',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: 'var(--accent-primary)',
                      flexShrink: 0,
                    }}
                  >
                    <Star size={12} fill="currentColor" /> {Number(centre.rating || 4.8).toFixed(1)}
                  </div>
                </div>

                {/* Meta Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <span
                    style={{
                      padding: '4px 9px',
                      borderRadius: '8px',
                      background: 'rgba(255,255,255,0.06)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {centre.city}
                  </span>
                  {distKm !== null && (
                    <span
                      style={{
                        padding: '4px 9px',
                        borderRadius: '8px',
                        background: 'rgba(59,130,246,0.12)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#93C5FD',
                      }}
                    >
                      {distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km away`}
                    </span>
                  )}
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 9px',
                      borderRadius: '8px',
                      background: 'rgba(16,185,129,0.12)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#6EE7B7',
                    }}
                  >
                    <Clock size={11} /> {centre.operatingHours || '08:00 AM - 08:30 PM'}
                  </span>
                </div>

                {/* Services Tags */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {(centre.services || ['car wash']).map((svc, idx) => (
                    <span
                      key={`${svc}-${idx}`}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255,206,0,0.28)',
                        background: 'rgba(255,206,0,0.07)',
                        color: 'var(--accent-primary)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                      }}
                    >
                      {formatServiceLabel(svc)}
                    </span>
                  ))}
                </div>

                {/* Footer Pricing & Actions */}
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: '14px',
                    borderTop: '1px solid var(--glass-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Starting from</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--text-primary)' }}>₹{startingPrice}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {centre.phone && (
                      <a
                        href={`tel:${centre.phone}`}
                        title={`Call ${centre.name}`}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          border: '1px solid var(--glass-border)',
                          background: 'rgba(255,255,255,0.05)',
                          color: 'var(--text-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textDecoration: 'none',
                        }}
                      >
                        <Phone size={15} />
                      </a>
                    )}

                    {centre.website && (
                      <a
                        href={centre.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Visit Website"
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          border: '1px solid var(--glass-border)',
                          background: 'rgba(255,255,255,0.05)',
                          color: 'var(--text-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textDecoration: 'none',
                        }}
                      >
                        <Globe size={15} />
                      </a>
                    )}

                    <button
                      onClick={() =>
                        launchLiveGpsNavigation({
                          latitude: centre.latitude,
                          longitude: centre.longitude,
                          locationName: centre.name,
                          userCoords,
                        })
                      }
                      title="Navigate with Google Maps"
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        border: '1px solid var(--glass-border)',
                        background: 'rgba(255,255,255,0.05)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Navigation size={15} />
                    </button>

                    <button
                      onClick={() => openBookingModal(centre)}
                      style={{
                        background: 'var(--accent-primary)',
                        color: '#000000',
                        border: 'none',
                        padding: '9px 14px',
                        borderRadius: '10px',
                        fontSize: '0.82rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Book Car Spa
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Car Spa Visit Request Modal */}
      <AnimatePresence>
        {selectedCentre && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeBookingModal}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.72)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '20px',
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '440px',
                background: '#111420',
                border: '1px solid var(--glass-border)',
                borderRadius: '24px',
                padding: '26px',
                color: '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, fontFamily: 'var(--font-display)' }}>
                  {bookingConfirmed ? 'Visit Confirmed' : 'Car Spa Slot Details'}
                </h3>
                <button
                  onClick={closeBookingModal}
                  style={{ background: 'transparent', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              {bookingConfirmed ? (
                <div style={{ textAlign: 'center', padding: '12px 0' }}>
                  <CheckCircle2 size={46} style={{ color: '#10B981', marginBottom: '12px' }} />
                  <p style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '6px' }}>{selectedCentre.name}</p>
                  <p style={{ fontSize: '0.88rem', color: '#9CA3AF', lineHeight: 1.5, marginBottom: '20px' }}>
                    Please call {selectedCentre.phone} to confirm your preferred bay time. Payment is settled directly at the Car Spa centre.
                  </p>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      onClick={() =>
                        launchLiveGpsNavigation({
                          latitude: selectedCentre.latitude,
                          longitude: selectedCentre.longitude,
                          locationName: selectedCentre.name,
                          userCoords,
                        })
                      }
                      style={{
                        flex: 1,
                        background: 'var(--accent-primary)',
                        color: '#000',
                        border: 'none',
                        padding: '12px',
                        borderRadius: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Navigate Now
                    </button>
                    <button
                      onClick={closeBookingModal}
                      style={{
                        flex: 1,
                        background: 'rgba(255,255,255,0.08)',
                        color: '#FFF',
                        border: 'none',
                        padding: '12px',
                        borderRadius: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '4px' }}>{selectedCentre.name}</div>
                    <div style={{ fontSize: '0.85rem', color: '#9CA3AF' }}>{selectedCentre.address}</div>
                  </div>
                  <div
                    style={{
                      background: 'rgba(255,255,255,0.04)',
                      borderRadius: '14px',
                      padding: '14px',
                      marginBottom: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      fontSize: '0.88rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#9CA3AF' }}>Estimated Starting Price</span>
                      <strong style={{ color: 'var(--accent-primary)' }}>₹{getPriceForVehicle(selectedCentre)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#9CA3AF' }}>Operating Hours</span>
                      <span>{selectedCentre.operatingHours || '08:00 AM - 08:30 PM'}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#9CA3AF' }}>Contact</span>
                      <span>{selectedCentre.phone}</span>
                    </div>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: '#9CA3AF', marginBottom: '16px' }}>
                    Note: Pay directly at the studio upon arrival. No online pre-payment is charged.
                  </p>
                  <button
                    onClick={() => setBookingConfirmed(true)}
                    style={{
                      width: '100%',
                      background: 'var(--accent-primary)',
                      color: '#000',
                      border: 'none',
                      padding: '13px',
                      borderRadius: '12px',
                      fontSize: '0.92rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Confirm Visit Details
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CarSpa;
