export type UserRole = "admin" | "participant";
export type ParticipantStatus = "pending" | "approved" | "rejected";
export type EventStatus =
  | "draft"
  | "registration_open"
  | "locked"
  | "active"
  | "completed";
export type GiftStatus = "preparing" | "ready" | "delivered";
export type MessageType =
  | "welcome"
  | "compliment"
  | "clue"
  | "general"
  | "thank_you";
export type ChallengeSubmissionStatus = "submitted" | "approved" | "flagged";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  department: string | null;
  wishlist: string | null;
  gift_preferences: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface SecretSantaEvent {
  id: string;
  title: string;
  description: string | null;
  min_budget_inr: number;
  max_budget_inr: number;
  start_date: string;
  end_date: string;
  reveal_at: string;
  timezone: string;
  status: EventStatus;
  participants_locked: boolean;
  assignments_generated: boolean;
  is_revealed: boolean;
  revealed_at: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvitationCode {
  id: string;
  event_id: string;
  label: string;
  code_prefix: string;
  max_uses: number;
  current_uses: number;
  expires_at: string | null;
  is_enabled: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventParticipant {
  id: string;
  event_id: string;
  user_id: string;
  status: ParticipantStatus;
  invitation_code_id: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_reason: string | null;
  total_points: number;
  created_at: string;
  updated_at: string;
  profile?: Profile;
}

export interface SantaAssignment {
  id: string;
  event_id: string;
  santa_id: string;
  recipient_id: string;
  created_at: string;
}

export interface Challenge {
  id: string;
  event_id: string;
  day_number: number;
  title: string;
  description: string;
  points: number;
  due_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChallengeSubmission {
  id: string;
  challenge_id: string;
  event_id: string;
  user_id: string;
  submission_text: string;
  clue_text: string | null;
  status: ChallengeSubmissionStatus;
  points_awarded: number;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Gift {
  id: string;
  event_id: string;
  santa_id: string;
  status: GiftStatus;
  gift_title: string | null;
  notes: string | null;
  budget_confirmed: boolean;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReceivedAnonymousMessage {
  id: string;
  event_id: string;
  message_type: MessageType;
  message: string;
  created_at: string;
}

export interface SentAnonymousMessage {
  id: string;
  event_id: string;
  receiver_id: string;
  message_type: MessageType;
  message: string;
  created_at: string;
}

export interface RevealedSantaIdentity {
  santa_id: string;
  santa_name: string;
  santa_avatar_url: string | null;
  santa_department: string | null;
  revealed_at: string;
}

export interface AdminEventStats {
  total_participants: number;
  pending_participants: number;
  approved_participants: number;
  rejected_participants: number;
  gifts_preparing: number;
  gifts_ready: number;
  gifts_delivered: number;
  total_challenges: number;
  total_submissions: number;
}
