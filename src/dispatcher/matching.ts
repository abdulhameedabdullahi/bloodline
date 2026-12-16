import type { BloodGroup, Donor, BloodRequest } from '../types';

// Which donor blood groups can give to each patient blood group
const COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  'O-':  ['O-'],
  'O+':  ['O-', 'O+'],
  'A-':  ['O-', 'A-'],
  'A+':  ['O-', 'O+', 'A-', 'A+'],
  'B-':  ['O-', 'B-'],
  'B+':  ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

export function isCompatible(donorGroup: BloodGroup, patientGroup: BloodGroup): boolean {
  return COMPATIBLE_DONORS[patientGroup]?.includes(donorGroup) ?? false;
}

export function isEligible(donor: Donor, now: Date = new Date()): boolean {
  if (!donor.consent || donor.opted_out) return false;

  const age = now.getFullYear() - donor.birth_year;
  if (age < 18 || age > 65) return false;
  if (donor.weight_kg < 50) return false;

  if (donor.unavailable_until && new Date(donor.unavailable_until) > now) return false;

  if (donor.last_donation_date) {
    const daysSince = (now.getTime() - new Date(donor.last_donation_date).getTime()) / 86_400_000;
    const minDays = donor.sex === 'M' ? 90 : 120; // 3 months / 4 months (NBSA)
    if (daysSince < minDays) return false;
  }

  return true;
}

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function scoreDonor(
  donor: Donor,
  request: BloodRequest,
  hospitalLat: number,
  hospitalLng: number,
  calledInLast7Days: boolean,
  now: Date = new Date()
): number {
  if (!isEligible(donor, now)) return -1;

  const bloodGroup = (donor.verified_blood_group ?? donor.declared_blood_group) as BloodGroup;
  if (!isCompatible(bloodGroup, request.blood_group as BloodGroup)) return -1;

  const dist = distanceKm(donor.lat, donor.lng, hospitalLat, hospitalLng);
  if (dist > 40) return -1;

  let score = 0;

  // Exact match +30; O- donors are rare — deprioritise them for non-O- requests
  if (bloodGroup === request.blood_group) {
    score += 30;
  } else if (bloodGroup === 'O-' && request.blood_group !== 'O-') {
    score -= 15; // save universal donors for universal recipients
  }

  // Distance: 0–25 (falls to 0 at 20 km)
  score += Math.max(0, 25 * (1 - dist / 20));

  // Reliability: 0–25
  score += donor.answer_rate * 25;

  // Not called in last 7 days
  if (!calledInLast7Days) score += 10;

  // Preferred hours (7 am–9 pm)
  const hour = now.getHours();
  if (hour >= 7 && hour <= 21) {
    score += 10;
  } else if (request.urgency !== 'now') {
    score -= 20; // skip non-urgent calls outside preferred hours
  }

  return score;
}
