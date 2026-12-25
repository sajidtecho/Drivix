import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Fuel,
  Route,
  FileSearch,
  Wrench,
  Zap,
  ExternalLink,
  Plus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Calculator,
  MapPin,
} from 'lucide-react-native';
import { Colors } from '../../theme/colors';
import { Spacing, BorderRadius } from '../../theme/spacing';
import { Header, Card, Badge } from '../../components/common';
import { SUPPORTED_INDIAN_CITIES } from '../../services/fuelRateService';
import { NCR_EXPRESSWAY_ROUTES } from '../../services/vehicleUtilities';
import { storage } from '../../services/storage';

export interface AutoHubScreenProps {
  onBack: () => void;
  initialTab?: AutoHubTab;
}

type AutoHubTab = 'fuel' | 'tolls' | 'rto' | 'service';

interface ServiceLogEntry {
  id: string;
  title: string;
  date: string;
  odometerKm: string;
  cost: string;
}

interface ComplianceDates {
  insuranceExpiry: string;
  pucExpiry: string;
}

const SERVICE_LOG_KEY = 'drivix_vehicle_service_log';
const COMPLIANCE_KEY = 'drivix_vehicle_compliance_dates';

// Lightweight Indian RTO / State Prefix Lookup
const RTO_PREFIX_MAP: Record<string, string> = {
  UP16: 'Noida / Gautam Buddha Nagar, Uttar Pradesh',
  UP14: 'Ghaziabad, Uttar Pradesh',
  UP15: 'Meerut, Uttar Pradesh',
  UP32: 'Lucknow, Uttar Pradesh',
  DL01: 'North Delhi (Mall Road), Delhi',
  DL02: 'New Delhi (Tilak Marg), Delhi',
  DL03: 'South Delhi (Sheikh Sarai), Delhi',
  DL04: 'West Delhi (Janakpuri), Delhi',
  DL05: 'North East Delhi (Loni Road), Delhi',
  DL06: 'Central Delhi (Sarai Kale Khan), Delhi',
  DL07: 'East Delhi (Mayur Vihar), Delhi',
  DL08: 'North West Delhi (Wazirpur), Delhi',
  DL09: 'South West Delhi (Palam), Delhi',
  DL10: 'West Delhi (Raja Garden), Delhi',
  DL11: 'Rohini, Delhi',
  DL12: 'Vasant Vihar, Delhi',
  DL13: 'Surajmal Vihar, Delhi',
  HR26: 'Gurugram, Haryana',
  HR55: 'Gurugram (Commercial), Haryana',
  HR51: 'Faridabad, Haryana',
  HR29: 'Ballabgarh / Faridabad, Haryana',
  HR72: 'Gurugram South, Haryana',
  HR98: 'Badshahpur / Gurugram, Haryana',
  MH01: 'Mumbai Central, Maharashtra',
  MH02: 'Mumbai West, Maharashtra',
  MH12: 'Pune, Maharashtra',
  KA01: 'Koramangala / Bengaluru, Karnataka',
  KA03: 'Indiranagar / Bengaluru, Karnataka',
  KA05: 'Jayanagar / Bengaluru, Karnataka',
};

const STATE_CODE_MAP: Record<string, string> = {
  DL: 'Delhi NCT',
  UP: 'Uttar Pradesh',
  HR: 'Haryana',
  RJ: 'Rajasthan',
  PB: 'Punjab',
  CH: 'Chandigarh',
  UK: 'Uttarakhand',
  MH: 'Maharashtra',
  KA: 'Karnataka',
  TN: 'Tamil Nadu',
  GJ: 'Gujarat',
  WB: 'West Bengal',
  TS: 'Telangana',
  KL: 'Kerala',
  MP: 'Madhya Pradesh',
};

const getExpiryBadge = (dateStr: string): { label: string; variant: 'available' | 'reserved' | 'occupied' | 'neutral' } => {
  const clean = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return { label: 'Not Set', variant: 'neutral' };
  }
  const target = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { label: 'Invalid Date', variant: 'neutral' };
  }
  const diffDays = Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: `Expired (${Math.abs(diffDays)}d ago)`, variant: 'occupied' };
  if (diffDays <= 30) return { label: `Due in ${diffDays}d`, variant: 'reserved' };
  return { label: `Valid (${diffDays}d left)`, variant: 'available' };
};

export const AutoHubScreen: React.FC<AutoHubScreenProps> = ({
  onBack,
  initialTab = 'fuel',
}) => {
  const [activeTab, setActiveTab] = useState<AutoHubTab>(initialTab);

  // Fuel & Trip Calculator State
  const [selectedCityKey, setSelectedCityKey] = useState<string>(SUPPORTED_INDIAN_CITIES[0].cityKey);
  const [tripDistance, setTripDistance] = useState<string>('50');
  const [mileage, setMileage] = useState<string>('15');

  // Toll Toggle State
  const [isRoundTrip, setIsRoundTrip] = useState<boolean>(false);

  // RTO Plate Decoder State
  const [plateQuery, setPlateQuery] = useState<string>('');

  // Compliance & Service Log State (persisted in AsyncStorage)
  const [serviceLog, setServiceLog] = useState<ServiceLogEntry[]>([]);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newOdo, setNewOdo] = useState<string>('');
  const [newCost, setNewCost] = useState<string>('');
  const [compliance, setCompliance] = useState<ComplianceDates>({
    insuranceExpiry: '',
    pucExpiry: '',
  });

  useEffect(() => {
    storage.getItem<ServiceLogEntry[]>(SERVICE_LOG_KEY).then((data) => {
      if (Array.isArray(data)) setServiceLog(data);
    }).catch(() => {});
    storage.getItem<ComplianceDates>(COMPLIANCE_KEY).then((data) => {
      if (data && typeof data === 'object') {
        setCompliance({
          insuranceExpiry: data.insuranceExpiry || '',
          pucExpiry: data.pucExpiry || '',
        });
      }
    }).catch(() => {});
  }, []);

  const selectedCity = useMemo(
    () => SUPPORTED_INDIAN_CITIES.find((c) => c.cityKey === selectedCityKey) || SUPPORTED_INDIAN_CITIES[0],
    [selectedCityKey]
  );

  const tripCostEstimate = useMemo(() => {
    const km = parseFloat(tripDistance);
    const kmpl = parseFloat(mileage);
    if (!Number.isFinite(km) || !Number.isFinite(kmpl) || km <= 0 || kmpl <= 0) {
      return null;
    }
    const litres = km / kmpl;
    return {
      petrol: Math.round(litres * selectedCity.rates.petrol),
      diesel: Math.round(litres * selectedCity.rates.diesel),
      cng: Math.round(litres * selectedCity.rates.cng),
      litres: litres.toFixed(1),
    };
  }, [tripDistance, mileage, selectedCity]);

  const decodedPlate = useMemo(() => {
    const clean = plateQuery.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 2) return null;
    const stateCode = clean.slice(0, 2);
    const rtoCode = clean.slice(0, 4);
    const rtoDetail = RTO_PREFIX_MAP[rtoCode];
    const stateName = STATE_CODE_MAP[stateCode];
    if (!rtoDetail && !stateName) {
      return { valid: false, message: 'Enter a standard Indian plate (e.g. UP16AB1234 or DL03CA9876).' };
    }
    return {
      valid: true,
      plate: clean,
      code: rtoDetail ? rtoCode : stateCode,
      region: rtoDetail || stateName,
    };
  }, [plateQuery]);

  const openPortal = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unable to Open', 'Please check your internet connection or browser.');
    }
  };

  const handleAddServiceLog = async () => {
    if (!newTitle.trim()) {
      Alert.alert('Service Name Required', 'Enter a service name (e.g. Periodic Service, Oil Change).');
      return;
    }
    const entry: ServiceLogEntry = {
      id: Date.now().toString(36),
      title: newTitle.trim(),
      date: new Date().toISOString().slice(0, 10),
      odometerKm: newOdo.trim(),
      cost: newCost.trim(),
    };
    const next = [entry, ...serviceLog];
    setServiceLog(next);
    setNewTitle('');
    setNewOdo('');
    setNewCost('');
    await storage.saveItem(SERVICE_LOG_KEY, next);
  };

  const handleDeleteServiceLog = async (id: string) => {
    const next = serviceLog.filter((item) => item.id !== id);
    setServiceLog(next);
    await storage.saveItem(SERVICE_LOG_KEY, next);
  };

  const handleSaveCompliance = async () => {
    await storage.saveItem(COMPLIANCE_KEY, compliance);
    Alert.alert('Compliance Saved', 'Insurance and PUCC expiry trackers are saved locally on your device.');
  };

  const tabs: { id: AutoHubTab; label: string; icon: any }[] = [
    { id: 'fuel', label: 'Fuel & EV', icon: Fuel },
    { id: 'tolls', label: 'Tolls', icon: Route },
    { id: 'rto', label: 'RTO Info', icon: FileSearch },
    { id: 'service', label: 'Service Log', icon: Wrench },
  ];

  const insBadge = getExpiryBadge(compliance.insuranceExpiry);
  const pucBadge = getExpiryBadge(compliance.pucExpiry);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Drivix Auto Hub"
        subtitle="Fuel, Tolls, RTO & Vehicle Service Log"
        onBack={onBack}
      />

      {/* ─── Category Switcher Tabs ─── */}
      <View style={styles.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarContent}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(tab.id)}
                activeOpacity={0.85}
              >
                <Icon size={14} color={active ? '#171717' : Colors.textSecondary} />
                <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ─── TAB 1: FUEL & EV RATES + TRIP CALCULATOR ─── */}
        {activeTab === 'fuel' && (
          <>
            <Text style={styles.sectionTitle}>Select City</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cityRow}>
              {SUPPORTED_INDIAN_CITIES.map((city) => {
                const active = city.cityKey === selectedCityKey;
                return (
                  <TouchableOpacity
                    key={city.cityKey}
                    style={[styles.cityChip, active && styles.cityChipActive]}
                    onPress={() => setSelectedCityKey(city.cityKey)}
                  >
                    <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>
                      {city.cityName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.rateGrid}>
              <Card style={styles.rateCard}>
                <Text style={styles.rateLabel}>PETROL</Text>
                <Text style={styles.rateValue}>₹{selectedCity.rates.petrol.toFixed(2)}</Text>
                <Text style={styles.rateUnit}>per litre</Text>
              </Card>
              <Card style={styles.rateCard}>
                <Text style={styles.rateLabel}>DIESEL</Text>
                <Text style={styles.rateValue}>₹{selectedCity.rates.diesel.toFixed(2)}</Text>
                <Text style={styles.rateUnit}>per litre</Text>
              </Card>
              <Card style={styles.rateCard}>
                <Text style={styles.rateLabel}>CNG</Text>
                <Text style={styles.rateValue}>₹{selectedCity.rates.cng.toFixed(2)}</Text>
                <Text style={styles.rateUnit}>per kg</Text>
              </Card>
              <Card style={[styles.rateCard, styles.evCard]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Zap size={12} color="#15803D" />
                  <Text style={[styles.rateLabel, { color: '#15803D' }]}>EV FAST DC</Text>
                </View>
                <Text style={styles.rateValue}>₹{selectedCity.rates.evFastDC.toFixed(2)}</Text>
                <Text style={styles.rateUnit}>AC: ₹{selectedCity.rates.evSlowAC.toFixed(2)}/kWh</Text>
              </Card>
            </View>

            <Text style={styles.disclaimerText}>
              Indicative reference rates for {selectedCity.cityName}. Confirm exact pump/charger tariffs locally.
            </Text>

            {/* Trip Fuel Cost Estimator */}
            <Card style={styles.toolCard}>
              <View style={styles.toolHeaderRow}>
                <Calculator size={17} color="#171717" />
                <Text style={styles.toolTitle}>Trip Fuel Cost Estimator</Text>
              </View>
              <View style={styles.inputRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Distance (km)</Text>
                  <TextInput
                    style={styles.inputBox}
                    keyboardType="numeric"
                    value={tripDistance}
                    onChangeText={setTripDistance}
                    placeholder="50"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Mileage (km/L)</Text>
                  <TextInput
                    style={styles.inputBox}
                    keyboardType="numeric"
                    value={mileage}
                    onChangeText={setMileage}
                    placeholder="15"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
              </View>
              {tripCostEstimate && (
                <View style={styles.estimateRow}>
                  <View style={styles.estimateItem}>
                    <Text style={styles.estLabel}>Petrol</Text>
                    <Text style={styles.estVal}>₹{tripCostEstimate.petrol}</Text>
                  </View>
                  <View style={styles.estimateItem}>
                    <Text style={styles.estLabel}>Diesel</Text>
                    <Text style={styles.estVal}>₹{tripCostEstimate.diesel}</Text>
                  </View>
                  <View style={styles.estimateItem}>
                    <Text style={styles.estLabel}>CNG</Text>
                    <Text style={styles.estVal}>₹{tripCostEstimate.cng}</Text>
                  </View>
                </View>
              )}
            </Card>
          </>
        )}

        {/* ─── TAB 2: EXPRESSWAY TOLLS & FASTAG ─── */}
        {activeTab === 'tolls' && (
          <>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                style={[styles.toggleBtn, !isRoundTrip && styles.toggleBtnActive]}
                onPress={() => setIsRoundTrip(false)}
              >
                <Text style={[styles.toggleText, !isRoundTrip && styles.toggleTextActive]}>One-Way Toll</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toggleBtn, isRoundTrip && styles.toggleBtnActive]}
                onPress={() => setIsRoundTrip(true)}
              >
                <Text style={[styles.toggleText, isRoundTrip && styles.toggleTextActive]}>Round-Trip (24h)</Text>
              </TouchableOpacity>
            </View>

            {NCR_EXPRESSWAY_ROUTES.map((route) => {
              const toll = isRoundTrip ? route.roundTripToll : route.oneWayToll;
              return (
                <Card key={route.id} style={styles.tollCard}>
                  <View style={styles.tollTop}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.tollName}>{route.name}</Text>
                      <Text style={styles.tollRoute}>{route.fromTo}</Text>
                    </View>
                    <View style={styles.tollPriceBadge}>
                      <Text style={styles.tollPriceText}>
                        {toll === 0 ? 'FREE' : `₹${toll}`}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.tollMetaRow}>
                    <MapPin size={12} color={Colors.textSecondary} />
                    <Text style={styles.tollMetaText}>
                      {route.distanceKm} km • Plazas: {route.plazas}
                    </Text>
                  </View>
                </Card>
              );
            })}

            <TouchableOpacity
              style={styles.primaryPortalBtn}
              onPress={() => openPortal('https://paytm.com/fastag-recharge')}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryPortalBtnText}>Recharge FASTag Online</Text>
              <ExternalLink size={16} color="#171717" />
            </TouchableOpacity>

            <Text style={styles.disclaimerText}>
              Estimated standard passenger car (LMV) NCR toll rates. Actual FASTag deductions may vary by plaza revision.
            </Text>
          </>
        )}

        {/* ─── TAB 3: RTO PLATE DECODER & OFFICIAL PORTALS ─── */}
        {activeTab === 'rto' && (
          <>
            <Card style={styles.toolCard}>
              <Text style={styles.toolTitle}>Quick RTO &amp; State Decoder</Text>
              <Text style={styles.toolSubtitle}>
                Enter any Indian vehicle registration number to identify its state &amp; RTO zone.
              </Text>
              <TextInput
                style={[styles.inputBox, { marginTop: 10 }]}
                placeholder="e.g. UP16AB1234 or DL03CA9876"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="characters"
                value={plateQuery}
                onChangeText={setPlateQuery}
              />
              {decodedPlate && (
                <View style={[styles.decodedBox, !decodedPlate.valid && styles.decodedBoxError]}>
                  {decodedPlate.valid ? (
                    <>
                      <Text style={styles.decodedCode}>{decodedPlate.code} • {decodedPlate.plate}</Text>
                      <Text style={styles.decodedRegion}>{decodedPlate.region}</Text>
                    </>
                  ) : (
                    <Text style={styles.decodedErrorText}>{decodedPlate.message}</Text>
                  )}
                </View>
              )}
            </Card>

            <Text style={styles.sectionTitle}>Official Government Portals</Text>
            {[
              { title: 'Vahan RC & Vehicle Status', sub: 'Verify owner, fitness & tax status', url: 'https://vahan.parivahan.gov.in/vahanservice/vahan/ui/stateselector/homepage.xhtml' },
              { title: 'Parivahan E-Challan', sub: 'Check & pay pending traffic fines', url: 'https://echallan.parivahan.gov.in/index/accused-challan' },
              { title: 'PUCC Certificate Check', sub: 'Verify pollution certificate validity', url: 'https://vahan.parivahan.gov.in/puc/' },
              { title: 'Sarathi Driving Licence', sub: 'DL status, renewal & address update', url: 'https://sarathi.parivahan.gov.in/' },
            ].map((portal) => (
              <TouchableOpacity
                key={portal.title}
                onPress={() => openPortal(portal.url)}
                activeOpacity={0.85}
              >
                <Card style={styles.portalRowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.portalTitle}>{portal.title}</Text>
                    <Text style={styles.portalSub}>{portal.sub}</Text>
                  </View>
                  <ExternalLink size={17} color="#171717" />
                </Card>
              </TouchableOpacity>
            ))}
          </>
        )}

        {/* ─── TAB 4: COMPLIANCE TRACKER & SERVICE HISTORY LOG ─── */}
        {activeTab === 'service' && (
          <>
            <Card style={styles.toolCard}>
              <View style={styles.toolHeaderRow}>
                <ShieldCheck size={17} color="#15803D" />
                <Text style={styles.toolTitle}>Compliance Renewal Tracker</Text>
              </View>
              <Text style={styles.toolSubtitle}>
                Track Insurance &amp; PUCC dates locally (format: YYYY-MM-DD).
              </Text>

              <View style={styles.complianceRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.compLabelRow}>
                    <Text style={styles.inputLabel}>Insurance Expiry</Text>
                    <Badge label={insBadge.label} variant={insBadge.variant} />
                  </View>
                  <TextInput
                    style={styles.inputBox}
                    placeholder="2027-06-30"
                    placeholderTextColor="#9CA3AF"
                    value={compliance.insuranceExpiry}
                    onChangeText={(t) => setCompliance((prev) => ({ ...prev, insuranceExpiry: t }))}
                  />
                </View>
              </View>

              <View style={[styles.complianceRow, { marginTop: 10 }]}>
                <View style={{ flex: 1 }}>
                  <View style={styles.compLabelRow}>
                    <Text style={styles.inputLabel}>PUCC Expiry</Text>
                    <Badge label={pucBadge.label} variant={pucBadge.variant} />
                  </View>
                  <TextInput
                    style={styles.inputBox}
                    placeholder="2027-03-15"
                    placeholderTextColor="#9CA3AF"
                    value={compliance.pucExpiry}
                    onChangeText={(t) => setCompliance((prev) => ({ ...prev, pucExpiry: t }))}
                  />
                </View>
              </View>

              <TouchableOpacity style={[styles.primaryPortalBtn, { marginTop: 12 }]} onPress={handleSaveCompliance}>
                <Text style={styles.primaryPortalBtnText}>Save Expiry Reminders</Text>
              </TouchableOpacity>
            </Card>

            <Card style={styles.toolCard}>
              <View style={styles.toolHeaderRow}>
                <Wrench size={16} color="#171717" />
                <Text style={styles.toolTitle}>Add Service Record</Text>
              </View>
              <TextInput
                style={[styles.inputBox, { marginTop: 10 }]}
                placeholder="Service (e.g. Engine Oil Change, Wheel Alignment)"
                placeholderTextColor="#9CA3AF"
                value={newTitle}
                onChangeText={setNewTitle}
              />
              <View style={[styles.inputRow, { marginTop: 8 }]}>
                <TextInput
                  style={[styles.inputBox, { flex: 1 }]}
                  placeholder="Odometer (km)"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="numeric"
                  value={newOdo}
                  onChangeText={setNewOdo}
                />
                <TextInput
                  style={[styles.inputBox, { flex: 1 }]}
                  placeholder="Cost (₹)"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="numeric"
                  value={newCost}
                  onChangeText={setNewCost}
                />
              </View>
              <TouchableOpacity style={[styles.addLogBtn, { marginTop: 10 }]} onPress={handleAddServiceLog}>
                <Plus size={16} color="#171717" />
                <Text style={styles.primaryPortalBtnText}>Log Maintenance Entry</Text>
              </TouchableOpacity>
            </Card>

            <Text style={styles.sectionTitle}>Service History ({serviceLog.length})</Text>
            {serviceLog.length === 0 ? (
              <Card style={{ padding: 20, alignItems: 'center' }}>
                <AlertTriangle size={22} color={Colors.textMuted} />
                <Text style={{ fontSize: 13, color: Colors.textSecondary, marginTop: 6 }}>
                  No maintenance entries yet. Log your first service above!
                </Text>
              </Card>
            ) : (
              serviceLog.map((entry) => (
                <Card key={entry.id} style={styles.logCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logTitle}>{entry.title}</Text>
                    <Text style={styles.logSub}>
                      {entry.date}
                      {entry.odometerKm ? ` • ${entry.odometerKm} km` : ''}
                      {entry.cost ? ` • ₹${entry.cost}` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteServiceLog(entry.id)}>
                    <Trash2 size={17} color="#EF4444" />
                  </TouchableOpacity>
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  tabBarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  tabBarContent: {
    paddingHorizontal: Spacing.lg,
    gap: 8,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#F9FAFB',
  },
  tabPillActive: {
    backgroundColor: Colors.primaryYellow,
    borderColor: Colors.primaryYellow,
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  tabPillTextActive: {
    color: '#171717',
    fontWeight: '800',
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
    marginTop: 8,
  },
  cityRow: {
    gap: 8,
    marginBottom: 14,
  },
  cityChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#FFFFFF',
  },
  cityChipActive: {
    backgroundColor: '#171717',
    borderColor: '#171717',
  },
  cityChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  cityChipTextActive: {
    color: Colors.primaryYellow,
  },
  rateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  rateCard: {
    width: '48%',
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  evCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  rateLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  rateValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
    marginTop: 4,
  },
  rateUnit: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  disclaimerText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 16,
    lineHeight: 16,
  },
  toolCard: {
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  toolHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  toolTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  toolSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  inputBox: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: '#F9FAFB',
  },
  estimateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  estimateItem: {
    alignItems: 'center',
    flex: 1,
  },
  estLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  estVal: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  toggleBtnActive: {
    backgroundColor: Colors.primaryYellow,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  toggleTextActive: {
    color: '#171717',
    fontWeight: '800',
  },
  tollCard: {
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tollTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tollName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  tollRoute: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  tollPriceBadge: {
    backgroundColor: '#FFF9E6',
    borderWidth: 1,
    borderColor: Colors.primaryYellow,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  tollPriceText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#171717',
  },
  tollMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  tollMetaText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  primaryPortalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primaryYellow,
    borderRadius: BorderRadius.md,
    paddingVertical: 13,
    marginTop: 6,
    marginBottom: 10,
  },
  addLogBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primaryYellow,
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
  },
  primaryPortalBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#171717',
  },
  decodedBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  decodedBoxError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  decodedCode: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
  },
  decodedRegion: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  decodedErrorText: {
    fontSize: 12,
    color: Colors.error,
    fontWeight: '600',
  },
  portalRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  portalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  portalSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  complianceRow: {
    marginTop: 12,
  },
  compLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  logCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  logTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  logSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
});
