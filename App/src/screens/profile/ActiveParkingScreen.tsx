import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  TextInput,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import {
  Clock,
  Car,
  Layers,
  MapPin,
  PlusCircle,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  ShieldCheck,
  Sparkles,
  Zap,
  Check,
  Camera,
  WifiOff,
  Trash2,
  Volume2,
  Share2,
  Star,
} from 'lucide-react-native';
import { Colors } from '../../theme/colors';
import { Spacing, BorderRadius } from '../../theme/spacing';
import { Typography } from '../../theme/typography';
import { Header, Card, Button, Badge, BottomSheet } from '../../components/common';
import { bookingApi } from '../../api/bookingApi';
import { featureApi } from '../../api/featureApi';
import { storage } from '../../services/storage';
import { socketService } from '../../services/socket';
import { Booking } from '../../types';

export interface ActiveParkingScreenProps {
  booking?: Booking;
  bookingId?: string;
  onBack: () => void;
  onCheckoutSuccess: () => void;
}

const getCleanBookingId = (b: any, idParam?: string): string => {
  if (typeof idParam === 'string' && idParam && idParam !== '[object Object]') {
    return idParam;
  }
  if (!b) return '';
  if (typeof b === 'string' && b !== '[object Object]') return b;
  if (typeof b._id === 'string' && b._id !== '[object Object]') return b._id;
  if (typeof b.id === 'string' && b.id !== '[object Object]') return b.id;
  if (typeof b._id === 'object' && b._id !== null) {
    return b._id._id || b._id.id || '';
  }
  if (typeof b.bookingId === 'string' && b.bookingId !== '[object Object]') return b.bookingId;
  return '';
};

export const ActiveParkingScreen: React.FC<ActiveParkingScreenProps> = ({
  booking,
  bookingId,
  onBack,
  onCheckoutSuccess,
}) => {
  const initialBooking = React.useMemo(() => {
    let b: any = booking;
    if (b && typeof b._id === 'object' && b._id !== null) {
      b = { ...b._id, ...b, _id: b._id._id || b._id.id };
    }
    return (b || {}) as Booking;
  }, [booking]);

  const [currentBooking, setCurrentBooking] = useState<Booking>(initialBooking);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(() => {
    return Math.max(0, (currentBooking.duration || 2) * 3600);
  });
  const [extendModalVisible, setExtendModalVisible] = useState<boolean>(false);
  const [extensionHours, setExtensionHours] = useState<number>(1);
  const [isExtending, setIsExtending] = useState<boolean>(false);
  const [isVacating, setIsVacating] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [inBayWashOrdered, setInBayWashOrdered] = useState<boolean>(() => {
    const services = currentBooking.additionalServices || [];
    return services.some((s) => typeof s === 'string' && s.toLowerCase().includes('wash'));
  });
  const [orderingWash, setOrderingWash] = useState<boolean>(false);
  const [isOfflineCache, setIsOfflineCache] = useState<boolean>(false);

  // "Find My Parked Car" Pin State (persisted per booking in AsyncStorage)
  const [pinFloor, setPinFloor] = useState<string>('');
  const [pinPillar, setPinPillar] = useState<string>('');
  const [pinNote, setPinNote] = useState<string>('');
  const [pinPhotoUri, setPinPhotoUri] = useState<string | null>(null);
  const [pinSaved, setPinSaved] = useState<boolean>(false);
  const [reviewModalVisible, setReviewModalVisible] = useState<boolean>(false);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  const handleSpeakSummary = () => {
    const minsLeft = Math.max(0, Math.round(secondsRemaining / 60));
    const slotText = currentBooking.slotId ? `slot ${currentBooking.slotId}` : 'gate-assigned slot';
    const msg = `You are parked at ${currentBooking.locationName || 'Drivix Smart Hub'}, ${slotText}, floor ${pinFloor || currentBooking.floor || 'L1'}. ${minsLeft} minutes remaining.`;
    try {
      Speech.stop();
      Speech.speak(msg, { language: 'en-IN', rate: 0.95 });
    } catch {
      Alert.alert('Voice Summary', msg);
    }
  };

  const handleShareReceipt = async () => {
    const total = Number(currentBooking.finalCost || currentBooking.totalCost || 0);
    const gstAmount = Math.round(total - total / 1.18);
    const baseAmount = Math.max(0, total - gstAmount);
    const text = [
      'DRIVIX SMART PARKING — TAX RECEIPT',
      '----------------------------------',
      `Booking Ref : ${displayRef}`,
      `Facility    : ${currentBooking.locationName || 'Drivix Hub'}`,
      `Vehicle     : ${currentBooking.vehicleNumber || 'N/A'}`,
      `Floor / Bay : ${pinFloor || currentBooking.floor || 'L1'} / ${currentBooking.slotId || 'Gate Assigned'}`,
      `Duration    : ${currentBooking.duration || 1} hour(s)`,
      `Date & Time : ${currentBooking.entryDate || ''} ${currentBooking.entryTime || ''}`,
      '----------------------------------',
      `Base Fare   : ₹${baseAmount}`,
      `GST (18%)   : ₹${gstAmount}`,
      `TOTAL PAID  : ₹${total}`,
      'Thank you for parking with Drivix!',
    ].join('\n');
    try {
      await Share.share({ message: text, title: `Drivix Receipt ${displayRef}` });
    } catch {
      Alert.alert('Receipt', text);
    }
  };

  const handleSubmitReview = async () => {
    const facilityId =
      (typeof currentBooking.locationId === 'object'
        ? (currentBooking.locationId as any)?._id
        : currentBooking.locationId) || currentBooking.locationName || 'drivix-hub';

    setSubmittingReview(true);
    try {
      await featureApi.submitReview({
        bookingId: displayRef,
        facilityId: String(facilityId),
        facilityName: currentBooking.locationName || 'Drivix Hub',
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewModalVisible(false);
      Alert.alert('Thank You!', 'Your rating has been saved.', [{ text: 'Done', onPress: onCheckoutSuccess }]);
    } catch {
      setReviewModalVisible(false);
      onCheckoutSuccess();
    } finally {
      setSubmittingReview(false);
    }
  };

  const pinStorageKey = React.useMemo(() => {
    const id = getCleanBookingId(currentBooking, bookingId);
    return id ? `drivix_parked_car_pin_${id}` : 'drivix_parked_car_pin_default';
  }, [currentBooking, bookingId]);

  // Load saved parked-car pin from local storage
  useEffect(() => {
    let mounted = true;
    storage.getItem<any>(pinStorageKey).then((saved) => {
      if (mounted && saved) {
        setPinFloor(saved.floor || '');
        setPinPillar(saved.pillar || '');
        setPinNote(saved.note || '');
        setPinPhotoUri(saved.photoUri || null);
        setPinSaved(true);
      }
    }).catch(() => {});
    return () => {
      mounted = false;
    };
  }, [pinStorageKey]);

  const handleSaveCarPin = async () => {
    await storage.saveItem(pinStorageKey, {
      floor: pinFloor.trim(),
      pillar: pinPillar.trim(),
      note: pinNote.trim(),
      photoUri: pinPhotoUri,
      savedAt: new Date().toISOString(),
    });
    setPinSaved(true);
    Alert.alert('Parked Car Saved', 'Your floor, pillar, and photo note are saved offline for quick lookup.');
  };

  const handlePickCarPhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (libPerm.status !== 'granted') {
          Alert.alert('Permission Needed', 'Please allow camera or gallery access to save a parking spot photo.');
          return;
        }
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.5,
        });
        if (!picked.canceled && picked.assets?.[0]?.uri) {
          setPinPhotoUri(picked.assets[0].uri);
          setPinSaved(false);
        }
        return;
      }

      const captured = await ImagePicker.launchCameraAsync({
        quality: 0.5,
      });
      if (!captured.canceled && captured.assets?.[0]?.uri) {
        setPinPhotoUri(captured.assets[0].uri);
        setPinSaved(false);
      }
    } catch {
      Alert.alert('Photo Unavailable', 'Could not open the camera on this device.');
    }
  };

  const handleClearCarPin = async () => {
    await storage.removeItem(pinStorageKey);
    setPinFloor('');
    setPinPillar('');
    setPinNote('');
    setPinPhotoUri(null);
    setPinSaved(false);
  };

  // Live countdown timer
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Sync fresh booking data from backend API on mount, with offline cache fallback for basement garages
  useEffect(() => {
    const targetId = getCleanBookingId(currentBooking, bookingId);
    const cacheKey = targetId ? `drivix_cached_booking_${targetId}` : 'drivix_cached_active_booking';

    const fetchLatestDetails = async () => {
      try {
        const myBookings = await bookingApi.getMyBookings();
        if (Array.isArray(myBookings)) {
          const match = targetId
            ? myBookings.find(
                (b) => b._id === targetId || b.bookingId === targetId || (b as any).id === targetId
              )
            : myBookings[0];
          if (match) {
            setCurrentBooking(match);
            setIsOfflineCache(false);
            if (match.duration) {
              setSecondsRemaining(Math.max(0, match.duration * 3600));
            }
            await storage.saveItem(cacheKey, match);
            await storage.saveItem('drivix_cached_active_booking', match);
          }
        }
      } catch {
        // Basement / poor signal fallback: restore last known active booking + QR locally
        const cached =
          (await storage.getItem<Booking>(cacheKey)) ||
          (await storage.getItem<Booking>('drivix_cached_active_booking'));
        if (cached) {
          setCurrentBooking(cached);
          setIsOfflineCache(true);
        }
      }
    };

    fetchLatestDetails();

    // Real-time Socket.IO sync for live slot assignments & arrival confirmation prompts
    const onSlotUpdated = (payload: any) => {
      const bookingFacility =
        (typeof currentBooking.locationId === 'object'
          ? (currentBooking.locationId as any)?._id
          : currentBooking.locationId) || '';
      if (payload?.id && payload?.id === currentBooking.slotId && String(payload?.facilityId) === String(bookingFacility)) {
        fetchLatestDetails();
      }
    };

    const onArrivalPrompt = (payload: any) => {
      if (payload?.bookingId === targetId || payload?.customId === currentBooking.bookingId) {
        Alert.alert(
          'Arrival Reminder',
          payload.message || 'Your parking reservation is starting soon. Head to the gate when ready.'
        );
      }
    };

    socketService.on('slotStatusUpdated', onSlotUpdated);
    socketService.on('arrivalConfirmationPrompt', onArrivalPrompt);

    return () => {
      socketService.off('slotStatusUpdated', onSlotUpdated);
      socketService.off('arrivalConfirmationPrompt', onArrivalPrompt);
    };
  }, [bookingId]);

  const handleCancelBooking = async () => {
    const targetId = getCleanBookingId(currentBooking, bookingId);
    if (!targetId || targetId === '[object Object]') {
      Alert.alert('Cancellation Error', 'Invalid booking reference ID.');
      return;
    }

    Alert.alert(
      'Cancel Reservation',
      'Are you sure you want to cancel this booking? Reserved parking capacity will be immediately released.',
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setIsCancelling(true);
            try {
              await bookingApi.cancelBooking(targetId, 'User cancelled active pass');
              Alert.alert(
                'Reservation Cancelled',
                'Your booking has been cancelled and capacity released.',
                [{ text: 'OK', onPress: onCheckoutSuccess }]
              );
            } catch (err: any) {
              const msg = err.response?.data?.message || err.message || 'Error cancelling reservation.';
              Alert.alert('Cancellation Error', msg);
            } finally {
              setIsCancelling(false);
            }
          },
        },
      ]
    );
  };

  const formatTimer = (totalSeconds: number): string => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleExtendBooking = async () => {
    const targetId = getCleanBookingId(currentBooking, bookingId);
    if (!targetId || targetId === '[object Object]') {
      Alert.alert('Extension Error', 'Invalid booking reference ID.');
      return;
    }

    setIsExtending(true);
    try {
      const updated = await bookingApi.extendBooking(targetId, extensionHours);
      setCurrentBooking(updated);
      setSecondsRemaining((prev) => prev + extensionHours * 3600);
      setExtendModalVisible(false);
      Alert.alert(
        'Booking Extended',
        `Successfully extended parking reservation by ${extensionHours} hour(s).`
      );
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Could not extend booking. Slot may have conflicting reservation.';
      Alert.alert('Extension Error', msg);
    } finally {
      setIsExtending(false);
    }
  };

  const handleQuickExtend = async (hours: number) => {
    const targetId = getCleanBookingId(currentBooking, bookingId);
    if (!targetId || targetId === '[object Object]') {
      Alert.alert('Extension Error', 'Invalid booking reference ID.');
      return;
    }

    setIsExtending(true);
    try {
      const costRate = (currentBooking as any).hourlyPrice || 40;
      const addedCost = Math.round(costRate * hours);
      const updated = await bookingApi.extendBooking(targetId, hours, addedCost);
      setCurrentBooking(updated);
      setSecondsRemaining((prev) => prev + hours * 3600);
      Alert.alert(
        'Session Extended! ⏱️',
        `Successfully added ${hours === 0.5 ? '30 minutes' : `${hours} hour(s)`} to your parking session.`
      );
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Could not extend booking.';
      Alert.alert('Extension Error', msg);
    } finally {
      setIsExtending(false);
    }
  };

  const handleOrderInBayWash = async () => {
    setOrderingWash(true);
    setTimeout(() => {
      setInBayWashOrdered(true);
      setOrderingWash(false);
      Alert.alert(
        'Wash Detailer Dispatched! 🧼',
        `Eco Waterless Foam Wash requested for Bay ${currentBooking.slotId || 'G-12'}. Detailer is assigned and will begin shortly.`
      );
    }, 600);
  };

  const handleVacateAndCheckout = async () => {
    const targetId = getCleanBookingId(currentBooking, bookingId);
    if (!targetId || targetId === '[object Object]') {
      Alert.alert('Checkout Error', 'Invalid booking reference ID.');
      return;
    }

    Alert.alert(
      'Confirm Exit & Checkout',
      'Are you vacating your parking slot now? Gate exit barrier will be prepared.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Exit',
          style: 'destructive',
          onPress: async () => {
            setIsVacating(true);
            try {
              const res = await bookingApi.vacateBooking(targetId, 'online');
              Alert.alert(
                'Checkout Complete',
                `Successfully checked out. Slot ${currentBooking.slotId || ''} vacated. Exit gate opened.`,
                [
                  { text: 'Rate Hub', onPress: () => setReviewModalVisible(true) },
                  { text: 'Done', onPress: onCheckoutSuccess },
                ]
              );
            } catch (err: any) {
              const msg = err.response?.data?.message || err.message || 'Error processing checkout.';
              Alert.alert('Checkout Error', msg);
            } finally {
              setIsVacating(false);
            }
          },
        },
      ]
    );
  };

  const qrPayload = JSON.stringify({
    bookingId: currentBooking.bookingId || getCleanBookingId(currentBooking, bookingId),
    vehicleNumber: currentBooking.vehicleNumber || 'VEHICLE',
    slotId: currentBooking.slotId || 'GATE_ASSIGNMENT',
    floor: currentBooking.floor || 'L1',
    locationName: currentBooking.locationName || 'Drivix Facility',
    action: 'GATE_EXIT',
  });

  const displayRef = currentBooking.bookingId || getCleanBookingId(currentBooking, bookingId) || 'Active Pass';

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title="Active Parking Pass"
        subtitle={`Booking Ref: ${displayRef}`}
        onBack={onBack}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ─── Hero Countdown Timer Card ─── */}
        <Card style={[styles.timerCard, secondsRemaining <= 900 && styles.timerCardUrgent]}>
          <View style={styles.timerHeader}>
            <View style={styles.pulsingRow}>
              <View style={[styles.pulsingDot, secondsRemaining <= 900 && { backgroundColor: '#EF4444' }]} />
              <Text style={[styles.timerHeaderLabel, secondsRemaining <= 900 && { color: '#EF4444' }]}>
                {secondsRemaining <= 0 ? 'SESSION EXPIRED (OVERSTAY)' : secondsRemaining <= 900 ? 'EXPIRING SOON - OVERSTAY GUARD' : 'PARKING SESSION IN PROGRESS'}
              </Text>
            </View>
            <Badge
              label={secondsRemaining <= 0 ? 'Overstay' : currentBooking.status}
              variant={secondsRemaining <= 0 ? 'surge' : currentBooking.status === 'Checked In' ? 'available' : 'reserved'}
            />
          </View>

          <View style={styles.countdownBox}>
            <Text style={[styles.countdownNumber, secondsRemaining <= 900 && styles.countdownNumberUrgent]}>
              {formatTimer(secondsRemaining)}
            </Text>
            <Text style={styles.countdownSub}>HOURS : MINUTES : SECONDS REMAINING</Text>
          </View>

          {/* Overstay alert banner when time is under 15 mins */}
          {secondsRemaining <= 900 && (
            <View style={styles.overstayAlertBanner}>
              <AlertTriangle size={15} color="#EF4444" style={{ marginRight: 6, flexShrink: 0 }} />
              <Text style={styles.overstayAlertText}>
                <Text style={{ fontWeight: '800' }}>OVERSTAY WARNING: </Text>
                {secondsRemaining <= 0
                  ? 'Session expired. Overstay penalty applies after grace window.'
                  : '15 mins remaining. Tap +30m or +1h below to avoid penalty.'}
              </Text>
            </View>
          )}

          {/* 1-Tap Quick Extension Fast Pills */}
          <View style={styles.quickExtensionSection}>
            <View style={styles.quickExtensionTitleRow}>
              <Zap size={14} color={Colors.primaryYellow} />
              <Text style={styles.quickExtensionLabel}>1-Tap Quick Extend</Text>
            </View>
            <View style={styles.quickExtensionRow}>
              {[
                { label: '+30m', hrs: 0.5, cost: 20 },
                { label: '+1 hr', hrs: 1, cost: 40 },
                { label: '+2 hrs', hrs: 2, cost: 80 },
              ].map((pill) => (
                <TouchableOpacity
                  key={pill.label}
                  activeOpacity={0.85}
                  disabled={isExtending}
                  onPress={() => handleQuickExtend(pill.hrs)}
                  style={styles.quickPillBtn}
                >
                  <Text style={styles.quickPillTitle}>{pill.label}</Text>
                  <Text style={styles.quickPillPrice}>₹{pill.cost}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Location & Slot Info Row */}
          <View style={styles.infoGrid}>
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>LOCATION</Text>
              <Text style={styles.infoVal} numberOfLines={1}>
                {currentBooking.locationName || (currentBooking as any).hubName || 'Drivix Smart Facility'}
              </Text>
            </View>
            <View style={styles.infoDivider} />
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>FLOOR</Text>
              <Text style={styles.infoVal}>
                {currentBooking.floor ? `Floor ${currentBooking.floor}` : 'Level Reserved'}
              </Text>
            </View>
            <View style={styles.infoDivider} />
            <View style={styles.infoCol}>
              <Text style={styles.infoLabel}>BAY / SLOT</Text>
              <Text style={styles.slotHeroText}>{currentBooking.slotId || 'Assigned on Gate'}</Text>
            </View>
          </View>
        </Card>

        {/* ─── In-Bay Vehicle Care Tracker ─── */}
        <Card style={styles.serviceTrackerCard}>
          <View style={styles.serviceTrackerHeader}>
            <View style={styles.serviceTrackerIconBadge}>
              <Sparkles size={18} color={Colors.primaryYellow} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTrackerTitle}>While-You-Park Car Care</Text>
              <Text style={styles.serviceTrackerSub}>
                {inBayWashOrdered ? 'In-bay detailing active on your slot' : 'Eco waterless foam wash available in this hub'}
              </Text>
            </View>
            {inBayWashOrdered && (
              <Badge label="In Progress" variant="available" />
            )}
          </View>

          {inBayWashOrdered ? (
            <View style={styles.serviceStepsContainer}>
              <View style={styles.serviceStepRow}>
                <View style={[styles.stepDot, styles.stepDotDone]}>
                  <Check size={12} color="#171717" strokeWidth={3} />
                </View>
                <Text style={styles.stepTextDone}>1. Service Requested (Eco Waterless Wash)</Text>
              </View>
              <View style={styles.stepLine} />
              <View style={styles.serviceStepRow}>
                <View style={[styles.stepDot, styles.stepDotActive]}>
                  <View style={styles.stepDotInner} />
                </View>
                <Text style={styles.stepTextActive}>2. Detailer Dispatched to Bay {currentBooking.slotId || 'G-12'}</Text>
              </View>
              <View style={styles.stepLine} />
              <View style={styles.serviceStepRow}>
                <View style={styles.stepDot}>
                  <Clock size={10} color="#9CA3AF" />
                </View>
                <Text style={styles.stepTextPending}>3. Foam Wash & Glass Treatment Completion</Text>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.88}
              disabled={orderingWash}
              onPress={handleOrderInBayWash}
              style={styles.orderWashBannerBtn}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.orderWashTitle}>Request Waterless Wash in Bay</Text>
                <Text style={styles.orderWashSub}>Detailer washes & polishes your car before you return</Text>
              </View>
              <View style={styles.orderWashPriceTag}>
                <Text style={styles.orderWashPriceText}>{orderingWash ? 'Ordering...' : '+₹299'}</Text>
              </View>
            </TouchableOpacity>
          )}
        </Card>

        {/* ─── Gate QR Ticket Pass ─── */}
        <Card style={styles.qrCard}>
          <View style={styles.qrHeaderRow}>
            <Text style={styles.qrCardTitle}>Boom Gate Scanner Pass</Text>
            {isOfflineCache && (
              <View style={styles.offlineBadge}>
                <WifiOff size={11} color="#B45309" style={{ marginRight: 4 }} />
                <Text style={styles.offlineBadgeText}>Offline Copy</Text>
              </View>
            )}
          </View>
          <Text style={styles.qrCardSubtitle}>
            Saved locally so you can scan even inside low-signal basement garages
          </Text>

          <View style={styles.qrWrapper}>
            <QRCode
              value={qrPayload}
              size={150}
              color="#000000"
              backgroundColor="#FFFFFF"
            />
          </View>
          <Text style={styles.plateTag}>{currentBooking.vehicleNumber}</Text>
        </Card>

        {/* ─── Find My Parked Car (Offline Pin & Photo) ─── */}
        <Card style={styles.pinCard}>
          <View style={styles.pinHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={16} color={Colors.primaryYellow} />
              <Text style={styles.pinCardTitle}>Find My Parked Car</Text>
            </View>
            {pinSaved && (
              <TouchableOpacity onPress={handleClearCarPin} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Trash2 size={15} color="#EF4444" />
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.pinCardSubtitle}>
            Save your exact floor, pillar &amp; photo offline — never forget where you parked.
          </Text>

          <View style={styles.pinInputsRow}>
            <TextInput
              style={styles.pinInput}
              placeholder="Floor (e.g. B2)"
              placeholderTextColor="#9CA3AF"
              value={pinFloor}
              onChangeText={(t) => {
                setPinFloor(t);
                setPinSaved(false);
              }}
            />
            <TextInput
              style={styles.pinInput}
              placeholder="Pillar (e.g. C-14)"
              placeholderTextColor="#9CA3AF"
              value={pinPillar}
              onChangeText={(t) => {
                setPinPillar(t);
                setPinSaved(false);
              }}
            />
          </View>

          <TextInput
            style={[styles.pinInput, { flex: 0, width: '100%', minHeight: 42, marginTop: 8 }]}
            placeholder="Landmark note (e.g. Near Lift Lobby A)"
            placeholderTextColor="#9CA3AF"
            value={pinNote}
            onChangeText={(t) => {
              setPinNote(t);
              setPinSaved(false);
            }}
          />

          {pinPhotoUri ? (
            <Image source={{ uri: pinPhotoUri }} style={styles.pinPhotoPreview} resizeMode="cover" />
          ) : null}

          <View style={styles.pinActionsRow}>
            <TouchableOpacity style={styles.pinPhotoBtn} onPress={handlePickCarPhoto} activeOpacity={0.85}>
              <Camera size={15} color="#171717" />
              <Text style={styles.pinPhotoBtnText}>{pinPhotoUri ? 'Retake Photo' : 'Add Photo'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pinSaveBtn} onPress={handleSaveCarPin} activeOpacity={0.85}>
              <Check size={15} color="#171717" />
              <Text style={styles.pinSaveBtnText}>{pinSaved ? 'Saved Offline' : 'Save Pin'}</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.pinActionsRow, { marginTop: 8 }]}>
            <TouchableOpacity style={styles.pinPhotoBtn} onPress={handleSpeakSummary} activeOpacity={0.85}>
              <Volume2 size={15} color="#171717" />
              <Text style={styles.pinPhotoBtnText}>Voice Status</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pinPhotoBtn} onPress={handleShareReceipt} activeOpacity={0.85}>
              <Share2 size={15} color="#171717" />
              <Text style={styles.pinPhotoBtnText}>Share Receipt</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* ─── Action Controls ─── */}
        <View style={styles.actionsContainer}>
          <Button
            title="Extend Parking Duration"
            variant="outline"
            icon={<PlusCircle size={18} color="#171717" />}
            onPress={() => setExtendModalVisible(true)}
            style={styles.extendBtn}
          />

          <Button
            title={isVacating ? 'Processing Checkout...' : 'End Parking & Exit Gate'}
            variant="primary"
            loading={isVacating}
            icon={<LogOut size={18} color="#171717" />}
            onPress={handleVacateAndCheckout}
            style={styles.vacateBtn}
          />

          {(currentBooking.status === 'Confirmed' || currentBooking.status === 'Slot Assigned') && (
            <Button
              title={isCancelling ? 'Cancelling...' : 'Cancel Reservation'}
              variant="secondary"
              loading={isCancelling}
              icon={<AlertTriangle size={18} color="#E53935" />}
              onPress={handleCancelBooking}
              style={{ marginTop: Spacing.sm }}
            />
          )}
        </View>
      </ScrollView>

      {/* ─── Extend Booking Bottom Sheet ─── */}
      <BottomSheet
        visible={extendModalVisible}
        onClose={() => setExtendModalVisible(false)}
      >
        <Text style={styles.extendModalTitle}>Extend Parking Session</Text>
        <Text style={styles.extendModalSub}>
          Subject to real-time slot availability. Additional hours are added immediately.
        </Text>

        <View style={styles.extendOptionsRow}>
          {[1, 2, 3].map((hrs) => {
            const isSelected = extensionHours === hrs;
            return (
              <TouchableOpacity
                key={hrs}
                activeOpacity={0.85}
                onPress={() => setExtensionHours(hrs)}
                style={[
                  styles.extendChip,
                  isSelected && styles.extendChipSelected,
                ]}
              >
                <Text style={[styles.extendChipNum, isSelected && styles.extendChipNumSelected]}>
                  +{hrs}
                </Text>
                <Text style={[styles.extendChipUnit, isSelected && styles.extendChipUnitSelected]}>
                  {hrs === 1 ? 'hour' : 'hours'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Button
          title={isExtending ? 'Extending...' : `Confirm +${extensionHours}h Extension`}
          variant="primary"
          loading={isExtending}
          onPress={handleExtendBooking}
          style={{ marginTop: Spacing.md }}
        />
      </BottomSheet>

      {/* ─── Post-Checkout Hub Rating Sheet ─── */}
      <BottomSheet
        visible={reviewModalVisible}
        onClose={() => {
          setReviewModalVisible(false);
          onCheckoutSuccess();
        }}
      >
        <Text style={styles.extendModalTitle}>Rate Your Parking Experience</Text>
        <Text style={styles.extendModalSub}>
          How was {currentBooking.locationName || 'this Drivix hub'}?
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 14 }}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity key={star} onPress={() => setReviewRating(star)}>
              <Star
                size={30}
                color={Colors.primaryYellow}
                fill={star <= reviewRating ? Colors.primaryYellow : 'transparent'}
              />
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={[styles.pinInput, { flex: 0, width: '100%', minHeight: 44, marginBottom: 12 }]}
          placeholder="Optional feedback (cleanliness, gate speed...)"
          placeholderTextColor="#9CA3AF"
          value={reviewComment}
          onChangeText={setReviewComment}
        />
        <Button
          title={submittingReview ? 'Submitting...' : 'Submit Rating'}
          variant="primary"
          loading={submittingReview}
          onPress={handleSubmitReview}
        />
      </BottomSheet>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  timerCard: {
    backgroundColor: '#FFFDF5',
    borderColor: Colors.primaryYellow,
    borderWidth: 2,
    marginBottom: Spacing.lg,
  },
  timerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  pulsingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#15803D',
  },
  timerHeaderLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: '#15803D',
    letterSpacing: 0.5,
  },
  countdownBox: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  countdownNumber: {
    fontSize: 40,
    fontWeight: '900',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
  },
  countdownSub: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 1,
    marginTop: 4,
  },
  infoGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#FEF08A',
    paddingTop: Spacing.md,
    marginTop: Spacing.sm,
  },
  infoCol: {
    flex: 1,
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  slotHeroText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#B45309',
  },
  infoDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#FEF08A',
  },
  qrCard: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  qrCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  qrCardSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  qrWrapper: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  plateTag: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: 1,
  },
  actionsContainer: {
    gap: 12,
  },
  extendBtn: {
    width: '100%',
  },
  vacateBtn: {
    width: '100%',
  },
  extendModalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  extendModalSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: Spacing.lg,
  },
  extendOptionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: Spacing.lg,
  },
  extendChip: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  extendChipSelected: {
    backgroundColor: Colors.accentYellowLight,
    borderColor: Colors.primaryYellow,
    borderWidth: 2,
  },
  extendChipNum: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  extendChipNumSelected: {
    color: '#171717',
  },
  extendChipUnit: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  extendChipUnitSelected: {
    color: '#171717',
    fontWeight: '700',
  },
  timerCardUrgent: {
    borderColor: '#EF4444',
    borderWidth: 2,
    backgroundColor: '#FFF5F5',
  },
  countdownNumberUrgent: {
    color: '#DC2626',
  },
  overstayAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    marginVertical: Spacing.sm,
  },
  overstayAlertText: {
    flex: 1,
    fontSize: 11,
    color: '#991B1B',
    lineHeight: 15,
  },
  quickExtensionSection: {
    marginVertical: Spacing.sm,
    backgroundColor: 'rgba(255, 235, 59, 0.08)',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.25)',
  },
  quickExtensionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  quickExtensionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  quickExtensionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickPillBtn: {
    flex: 1,
    backgroundColor: '#1E2333',
    borderRadius: BorderRadius.md,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryYellow,
  },
  quickPillTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: Colors.primaryYellow,
  },
  quickPillPrice: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9CA3AF',
    marginTop: 2,
  },
  serviceTrackerCard: {
    marginBottom: Spacing.lg,
    backgroundColor: '#151926',
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.2)',
  },
  serviceTrackerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  serviceTrackerIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 215, 0, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.3)',
  },
  serviceTrackerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  serviceTrackerSub: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  serviceStepsContainer: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  serviceStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#262D42',
    borderWidth: 1.5,
    borderColor: '#4B5563',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: {
    backgroundColor: Colors.primaryYellow,
    borderColor: Colors.primaryYellow,
  },
  stepDotActive: {
    backgroundColor: 'rgba(255, 215, 0, 0.2)',
    borderColor: Colors.primaryYellow,
  },
  stepDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primaryYellow,
  },
  stepTextDone: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E5E7EB',
  },
  stepTextActive: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primaryYellow,
  },
  stepTextPending: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
  },
  stepLine: {
    width: 2,
    height: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginLeft: 9,
    marginVertical: 2,
  },
  orderWashBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
    padding: 12,
    backgroundColor: '#1E2333',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.25)',
  },
  orderWashTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  orderWashSub: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  orderWashPriceTag: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.primaryYellow,
  },
  orderWashPriceText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#111827',
  },
  qrHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  offlineBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  pinCard: {
    marginTop: Spacing.md,
    padding: Spacing.md,
  },
  pinHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  pinCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pinCardSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  pinInputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pinInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.textPrimary,
    backgroundColor: '#F9FAFB',
  },
  pinPhotoPreview: {
    width: '100%',
    height: 140,
    borderRadius: BorderRadius.md,
    marginTop: 10,
  },
  pinActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  pinPhotoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  pinPhotoBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#171717',
  },
  pinSaveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    backgroundColor: Colors.primaryYellow,
  },
  pinSaveBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#171717',
  },
});
