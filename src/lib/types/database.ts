export type UserRole = "admin" | "participant";
export type ParticipantApprovalStatus = "pending" | "approved" | "rejected";
export type EventStatus =
  | "registration"
  | "allocation"
  | "active"
  | "revealed"
  | "completed"
  | "cancelled";
export type GiftStatus = "planning" | "purchased" | "wrapped" | "delivered";
export type ChallengeSubmissionStatus = "submitted" | "approved" | "rejected";

export interface Profile {
  id: string;
  display_name: string;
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
  name: string;
  description: string | null;
  gift_budget_min: number;
  gift_budget_max: number;
  registration_open: boolean;
  event_status: EventStatus;
  start_at: string | null;
  reveal_at: string | null;
  revealed_at: string | null;
  timezone: string;
  created_at: string;
}

export interface InvitationCodeSummary {
  id: string;
  event_id: string;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface GeneratedInvitationCode {
  invitation_code: string;
  expires_at: string;
}

export interface EventParticipant {
  id: string;
  event_id: string;
  user_id: string;
  approval_status: ParticipantApprovalStatus;
  joined_at: string;
  approved_at: string | null;
}

export interface AdminParticipantRow extends EventParticipant {
  display_name: string;
  email?: string | null;
  avatar_url: string | null;
  department: string | null;
  total_points: number;
}

export interface MyAssignmentProfile {
  receiver_id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  wishlist: string | null;
  gift_preferences: string | null;
}

export interface AdminAssignmentRow {
  assignment_id: string;
  santa_id: string;
  santa_name: string;
  santa_email: string | null;
  santa_department: string | null;
  santa_avatar_url: string | null;
  recipient_id: string;
  recipient_name: string;
  recipient_email: string | null;
  recipient_department: string | null;
  recipient_avatar_url: string | null;
}

export interface Challenge {
  id: string;
  event_id: string;
  day_number: number;
  title: string;
  description: string | null;
  points: number;
  is_active: boolean;
  created_at: string;
}

export interface ChallengeSubmission {
  id: string;
  challenge_id: string;
  user_id: string;
  submission_text: string | null;
  submission_url: string | null;
  status: ChallengeSubmissionStatus;
  points_awarded: number;
  submitted_at: string;
  reviewed_at: string | null;
}

export interface AdminChallengeSubmissionRow extends ChallengeSubmission {
  display_name: string;
  day_number: number;
  challenge_title: string;
  challenge_points: number;
}

export interface Gift {
  id: string;
  event_id: string;
  santa_id: string;
  receiver_id: string;
  gift_description: string | null;
  gift_status: GiftStatus;
  purchased_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface ReceivedSantaMessage {
  id: string;
  event_id: string;
  message: string;
  created_at: string;
}

export interface SentSantaMessage {
  id: string;
  event_id: string;
  receiver_id: string;
  message: string;
  created_at: string;
}

export interface RevealedSantaIdentity {
  santa_id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  revealed_at: string;
}

export interface AdminEventStats {
  total_participants: number;
  pending_participants: number;
  approved_participants: number;
  rejected_participants: number;
  assignments_count: number;
  gifts_planning: number;
  gifts_purchased: number;
  gifts_wrapped: number;
  gifts_delivered: number;
  total_challenges: number;
  total_submissions: number;
}

export interface AdminGiftProgressRow {
  id: string;
  event_id: string;
  santa_name: string;
  santa_department: string | null;
  gift_status: GiftStatus;
  purchased_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

export function isEventRevealed(event: Pick<SecretSantaEvent, "event_status" | "revealed_at">): boolean {
  return (
    Boolean(event.revealed_at) ||
    event.event_status === "revealed" ||
    event.event_status === "completed"
  );
}

export function hasEventAssignments(event: Pick<SecretSantaEvent, "event_status">): boolean {
  return (
    event.event_status === "active" ||
    event.event_status === "revealed" ||
    event.event_status === "completed"
  );
}
