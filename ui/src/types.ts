export type BloodGroup = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';
export type BloodComponent = 'whole_blood' | 'packed_cells' | 'platelets' | 'plasma';
export type Urgency = 'now' | '2h' | 'today';
export type RequestStatus = 'open' | 'filled' | 'escalated' | 'cancelled';
export type DonorRole = 'needed' | 'backup';

export type DonorStatus =
  | 'queued'
  | 'calling'
  | 'talking'
  | 'confirmed'
  | 'confirmed_conditional'
  | 'declined'
  | 'no_answer'
  | 'voicemail'
  | 'en_route'
  | 'arrived'
  | 'donated'
  | 'deferred';

export interface Request {
  id: string;
  hospitalName: string;
  ward: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  backupNeeded: number;
  urgency: Urgency;
  authorisedBy: string;
  status: RequestStatus;
  escalationReason?: string;
  createdAt: Date;
}

export interface DonorAttempt {
  id: string;
  requestId: string;
  donorFirstName: string;
  bloodGroup: BloodGroup;
  groupVerified: boolean;
  distanceKm: number;
  bearingDeg: number;
  role: DonorRole;
  status: DonorStatus;
  etaMinutes?: number;
  condition?: string;
  declineReason?: string;
  needsTransport?: boolean;
  talkStartedAt?: Date;
  updatedAt: Date;
}

export type ActivityKind =
  | 'call_started'
  | 'utterance'
  | 'status_change'
  | 'sms_sent'
  | 'escalated'
  | 'nurse_callback'
  | 'request_update';

export interface ActivityEvent {
  id: string;
  requestId: string;
  at: Date;
  kind: ActivityKind;
  text: string;
}

export interface Stats {
  callsMade: number;
  answered: number;
  confirmed: number;
  backupNeeded: number;
  avgReplyMs: number;
}

export interface DispatchFeedState {
  request: Request | null;
  attempts: DonorAttempt[];
  activity: ActivityEvent[];
  stats: Stats;
  isLoading: boolean;
}
