export type BloodGroup = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';
export type BloodComponent = 'whole_blood' | 'packed_cells' | 'platelets' | 'plasma';
export type Urgency = 'now' | 'within_2h' | 'today';
export type RequestStatus = 'open' | 'filled' | 'escalated' | 'cancelled';
export type CallStatus =
  | 'queued' | 'ringing' | 'talking'
  | 'confirmed' | 'declined' | 'voicemail' | 'no_answer' | 'busy' | 'cancelled';
export type DonorRole = 'needed' | 'backup';
export type JourneyStage = 'confirmed' | 'en_route' | 'arrived' | 'donated' | 'deferred';

export interface Hospital {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  registered_phones: string; // JSON array of E.164 strings
  pin_hash: string;
  coordinator_name: string;
  coordinator_phone: string;
}

export interface Donor {
  id: string;
  first_name: string;
  phone: string;
  declared_blood_group: BloodGroup;
  verified_blood_group: BloodGroup | null;
  sex: 'M' | 'F';
  birth_year: number;
  weight_kg: number;
  lat: number;
  lng: number;
  language: 'en' | 'ha';
  last_donation_date: string | null;
  unavailable_until: string | null;
  consent: 1 | 0;
  opted_out: 1 | 0;
  answer_rate: number;
}

export interface BloodRequest {
  id: string;
  hospital_id: string;
  blood_group: BloodGroup;
  component: BloodComponent;
  units_needed: number;
  urgency: Urgency;
  ward: string;
  authorised_by: string;
  status: RequestStatus;
  escalation_reason: string | null;
  created_at: string;
}

export interface CallAttempt {
  id: string;
  request_id: string;
  donor_id: string;
  twilio_call_sid: string | null;
  status: CallStatus;
  role: DonorRole;
  condition: string | null;
  decline_reason: string | null;
  eta_minutes: number | null;
  sms_token: string | null;
  started_at: string;
  ended_at: string | null;
}
