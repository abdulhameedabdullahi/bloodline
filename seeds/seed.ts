/**
 * Seed test hospitals and donors for the demo.
 * Run: npm run seed
 *
 * Hospital PIN: 1234
 * All donor phones are US test numbers — replace with real numbers for a live test.
 */
import 'dotenv/config';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { getDB } from '../src/db';

const db = getDB();

function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(pin).digest('hex');
}

// Wipe existing seed data
db.prepare('DELETE FROM readiness_answers').run();
db.prepare('DELETE FROM donor_journeys').run();
db.prepare('DELETE FROM call_attempts').run();
db.prepare('DELETE FROM requests').run();
db.prepare('DELETE FROM donors').run();
db.prepare('DELETE FROM hospitals').run();

// ── Hospitals ─────────────────────────────────────────────────────────────────

const hospitalId = uuidv4();
db.prepare(`
  INSERT INTO hospitals (id, name, address, lat, lng, registered_phones, pin_hash, coordinator_name, coordinator_phone)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  hospitalId,
  'Aminu Kano Teaching Hospital',
  'Zaria Road, Kano, Kano State, Nigeria',
  11.9986,
  8.5017,
  JSON.stringify([
    '+12025551234',  // Replace with your test hospital number
  ]),
  hashPin('1234'),
  'Dr. Yusuf Ahmed',
  '+12025551235',   // Replace with your test coordinator number
);

console.log('Hospital: Aminu Kano Teaching Hospital');
console.log('  Registered phone : +12025551234  (replace with your Twilio number)');
console.log('  PIN              : 1234');
console.log('  Coordinator      : +12025551235');

// ── Donors ────────────────────────────────────────────────────────────────────

// Last donation 5 months ago — all eligible
const fiveMonthsAgo = new Date();
fiveMonthsAgo.setMonth(fiveMonthsAgo.getMonth() - 5);
const lastDonation = fiveMonthsAgo.toISOString().split('T')[0];

const donors = [
  // Name,         Phone,         Blood, Sex, Lat,      Lng,     Lang
  ['Aisha',     '+12025552001', 'O+',  'F', 12.0050,  8.5100, 'ha'],
  ['Musa',      '+12025552002', 'O-',  'M', 11.9900,  8.4950, 'ha'],
  ['Chiamaka',  '+12025552003', 'A+',  'F', 12.0100,  8.5200, 'en'],
  ['Yusuf',     '+12025552004', 'B+',  'M', 11.9800,  8.5050, 'ha'],
  ['Fatima',    '+12025552005', 'O+',  'F', 12.0030,  8.4900, 'ha'],
  ['Emeka',     '+12025552006', 'AB+', 'M', 11.9950,  8.5150, 'en'],
  ['Halima',    '+12025552007', 'O-',  'F', 12.0080,  8.4980, 'ha'],
  ['Taiwo',     '+12025552008', 'A-',  'M', 11.9850,  8.5250, 'en'],
] as const;

for (const [name, phone, blood, sex, lat, lng, lang] of donors) {
  db.prepare(`
    INSERT INTO donors
      (id, first_name, phone, declared_blood_group, sex, birth_year, weight_kg, lat, lng, language, last_donation_date, consent, answer_rate)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(uuidv4(), name, phone, blood, sex, 1990, 68, lat, lng, lang, lastDonation, 0.75);
}

console.log(`\nSeeded ${donors.length} test donors`);
console.log('All donor phones are US test numbers — update them with real numbers for live calls.');
console.log('\nDone.');
