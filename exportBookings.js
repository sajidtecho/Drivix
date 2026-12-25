import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import fs from "fs";

// 1. Firebase Config loaded from environment variables
const firebaseConfig = {
    apiKey: process.env.FIREBASE_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.FIREBASE_APP_ID
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    console.error("❌ FIREBASE_API_KEY and FIREBASE_PROJECT_ID environment variables are required.");
    process.exit(1);
}

// 2. Initialize
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function exportToCSV() {
    console.log("🚀 Fetching bookings from Firestore...");

    try {
        const querySnapshot = await getDocs(collection(db, "bookings"));
        const bookings = [];

        querySnapshot.forEach((doc) => {
            bookings.push({ id: doc.id, ...doc.data() });
        });

        if (bookings.length === 0) {
            console.log("❌ No bookings found to export.");
            return;
        }

        // 3. Define the CSV Headers
        const headers = [
            "bookingId", "locationName", "slotId", "floor",
            "entryDate", "entryTime", "duration", "totalCost",
            "vehicleName", "status", "createdAt"
        ];

        // 4. Convert JSON to CSV String
        const csvRows = [];
        csvRows.push(headers.join(",")); // Add header row

        for (const b of bookings) {
            const row = headers.map(header => {
                let value = b[header] || "";
                // Handle timestamps or objects
                if (value && typeof value === 'object' && value.seconds) {
                    value = new Date(value.seconds * 1000).toISOString();
                }
                // Wrap in quotes to handle commas in names/addresses
                return `"${value}"`;
            });
            csvRows.push(row.join(","));
        }

        // 5. Save to File
        fs.writeFileSync("bookings_dataset.csv", csvRows.join("\n"));

        console.log(`\n✅ Success! Exported ${bookings.length} bookings to 'bookings_dataset.csv'`);
        process.exit(0);
    } catch (error) {
        console.error("Error exporting data:", error);
        process.exit(1);
    }
}

exportToCSV();
