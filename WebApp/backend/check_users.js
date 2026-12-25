import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }));
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.error('❌ MONGO_URI environment variable is required.');
  process.exit(1);
}

async function check() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('📡 Connected.');

    const users = await User.find({});
    console.log(`Users: ${users.length}`);
    for (const u of users) {
      console.log(` - Email: ${u.email}, Role: ${u.role}, Name: ${u.fullName || u.name}`);
    }

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await mongoose.disconnect();
  }
}

check();
