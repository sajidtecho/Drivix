import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }));
const ParkingLocation = mongoose.model('ParkingLocation', new mongoose.Schema({}, { strict: false }));
const ParkingFloor = mongoose.model('ParkingFloor', new mongoose.Schema({}, { strict: false }));

const MONGO_URI = process.env.MONGO_URI;
const TEST_ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL;
const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;

if (!MONGO_URI || !TEST_ADMIN_EMAIL || !TEST_ADMIN_PASSWORD) {
  console.error('❌ MONGO_URI, TEST_ADMIN_EMAIL, and TEST_ADMIN_PASSWORD environment variables are required.');
  process.exit(1);
}

async function test() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('📡 Connected.');

    // Login on Render using explicitly provided credentials (never overwrite passwords in scripts)
    console.log('Logging in on Render...');
    const loginRes = await fetch('https://drivix-backend-0qvx.onrender.com/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: TEST_ADMIN_EMAIL,
        password: TEST_ADMIN_PASSWORD
      })
    });

    console.log('Login Status:', loginRes.status);
    const loginData = await loginRes.json();
    if (!loginRes.ok) {
      console.log('Login failed:', loginData);
      return;
    }
    const token = loginData.token;
    console.log('Login successful. Token obtained.');

    const sharda = await ParkingLocation.findOne({ parkingName: 'Sharda University' });
    const floor = await ParkingFloor.findOne({ parkingHubId: sharda._id });

    // Send payload just like the frontend
    const payload = {
      bookingId: `DRX-TEST-${Date.now().toString(36).toUpperCase()}`,
      name: 'Test User',
      mobile: '9999999901',
      vehicleNumber: 'DL01STANDARD',
      vehicleName: 'Sedan',
      locationId: sharda._id.toString(),
      locationName: sharda.parkingName,
      slotId: null,
      floor: floor.floorName,
      entryDate: new Date().toISOString().split('T')[0],
      entryTime: '18:00',
      duration: 2,
      totalCost: 120,
      paymentMode: 'PAY_AFTER_CHECKOUT'
    };

    console.log('Sending booking request to Render server...');
    const res = await fetch('https://drivix-backend-0qvx.onrender.com/api/v1/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    console.log('Booking Status:', res.status);
    const data = await res.json();
    console.log('Booking Data:', data);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await mongoose.disconnect();
  }
}

test();
