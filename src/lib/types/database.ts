export type UserRole = "admin" | "participant";
export type ParticipantApprovalStatus = "pending" | "approved" | "rejected";
export type EventStatus =
  | "registration"
  | "allocation"
  | "active"
  | "revealed"
  | "completed"
  | "cancelled";
export type GiftStatus =
  | "planning"
  | "purchased"
  | "wrapped"
  | "delivered"
  | "received";
export type ChallengeSubmissionStatus = "submitted" | "approved" | "rejected";
export type GameStage =
  | "SETUP"
  | "PAIRS_GENERATED"
  | "ALLOCATION_LOCKED"
  | "SANTA_REVEALED"
  | "COMPLETED";
export type DareStatus =
  | "not_assigned"
  | "assigned"
  | "change_requested"
  | "submitted"
  | "approved"
  | "rejected";
export type ReceiverGameStage =
  | "not_allocated"
  | "awaiting_allocation_lock"
  | "guess_pending"
  | "guess_submitted_waiting_reveal"
  | "waiting_dare_from_santa"
  | "dare_assigned"
  | "dare_change_requested"
  | "dare_submitted_pending_admin"
  | "dare_rejected"
  | "gift_in_progress"
  | "ready_to_confirm_received"
  | "gift_received";

export type JourneyStageState =
  | "locked"
  | "available"
  | "in_progress"
  | "pending_approval"
  | "completed";

export interface ParticipantJourneyStage {
  key:
    | "find_your_santa"
    | "santa_reveal"
    | "complete_dare"
    | "gift_delivery"
    | "gift_received";
  step: number;
  title: string;
  state: JourneyStageState;
  summary: string;
  href: string;
}

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  designation?: string | null;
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
  registration_start_at?: string | null;
  registration_end_at?: string | null;
  event_status: EventStatus;
  start_at: string | null;
  reveal_at: string | null;
  revealed_at: string | null;
  revealed_by?: string | null;
  allocation_locked?: boolean;
  allocation_locked_at?: string | null;
  allocation_version?: number;
  game_stage?: GameStage;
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
  designation?: string | null;
  total_points: number;
}

export interface MyAssignmentProfile {
  receiver_id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  designation?: string | null;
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
  wrapped_at?: string | null;
  delivered_at: string | null;
  received_at?: string | null;
  confirmed_by?: string | null;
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
  designation?: string | null;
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
  santa_designation?: string | null;
  gift_status: GiftStatus;
  purchased_at: string | null;
  wrapped_at?: string | null;
  delivered_at: string | null;
  received_at?: string | null;
  created_at: string;
}

export function isEventRevealed(
  event: Pick<SecretSantaEvent, "event_status" | "revealed_at" | "game_stage">
): boolean {
  return (
    event.game_stage === "SANTA_REVEALED" ||
    event.game_stage === "COMPLETED" ||
    Boolean(event.revealed_at) ||
    event.event_status === "revealed" ||
    event.event_status === "completed"
  );
}

export function isAllocationLocked(
  event: Pick<
    SecretSantaEvent,
    "event_status" | "allocation_locked" | "game_stage" | "revealed_at"
  >
): boolean {
  return (
    Boolean(event.allocation_locked) ||
    event.game_stage === "ALLOCATION_LOCKED" ||
    event.game_stage === "SANTA_REVEALED" ||
    event.game_stage === "COMPLETED" ||
    event.event_status === "active" ||
    event.event_status === "revealed" ||
    event.event_status === "completed" ||
    Boolean(event.revealed_at)
  );
}

export function hasEventAssignments(
  event: Pick<SecretSantaEvent, "event_status" | "game_stage">
): boolean {
  return (
    event.game_stage === "PAIRS_GENERATED" ||
    event.game_stage === "ALLOCATION_LOCKED" ||
    event.game_stage === "SANTA_REVEALED" ||
    event.game_stage === "COMPLETED" ||
    event.event_status === "active" ||
    event.event_status === "revealed" ||
    event.event_status === "completed"
  );
}

export interface GuessCandidate {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  designation?: string | null;
}

export interface ReceiverGameState {
  has_assignment: boolean;
  allocation_locked: boolean;
  game_stage: GameStage;
  santa_revealed: boolean;
  santa_id: string | null;
  santa_name: string | null;
  santa_avatar_url: string | null;
  santa_department: string | null;
  santa_designation?: string | null;
  santa_revealed_at: string | null;
  guessed_santa_id: string | null;
  guessed_santa_name: string | null;
  guess_message: string | null;
  guess_is_correct: boolean | null;
  guessed_at: string | null;
  dare_title?: string | null;
  dare_text: string | null;
  dare_given_at: string | null;
  dare_change_requested_at?: string | null;
  dare_change_reason?: string | null;
  dare_proof_text: string | null;
  dare_proof_url: string | null;
  dare_submitted_at: string | null;
  dare_status: DareStatus;
  dare_review_note: string | null;
  dare_reviewed_at: string | null;
  gift_status: GiftStatus;
  gift_received: boolean;
  gift_received_at: string | null;
  gift_received_note: string | null;
}

export interface SantaDutyState {
  receiver_id: string;
  receiver_name: string;
  receiver_avatar_url: string | null;
  receiver_department: string | null;
  receiver_designation?: string | null;
  game_stage: GameStage;
  guessed_santa_name: string | null;
  guess_message: string | null;
  guess_is_correct: boolean | null;
  guessed_at: string | null;
  santa_revealed_at: string | null;
  dare_title?: string | null;
  dare_text: string | null;
  dare_given_at: string | null;
  dare_change_requested_at?: string | null;
  dare_change_reason?: string | null;
  dare_proof_text: string | null;
  dare_proof_url: string | null;
  dare_submitted_at: string | null;
  dare_status: DareStatus;
  dare_review_note: string | null;
  dare_reviewed_at: string | null;
  gift_status: GiftStatus;
  purchased_at?: string | null;
  wrapped_at?: string | null;
  delivered_at?: string | null;
  gift_received: boolean;
  gift_received_at: string | null;
  gift_received_note: string | null;
}

export interface AdminChallenge1Row {
  user_id: string;
  display_name: string;
  email: string | null;
  department: string | null;
  designation?: string | null;
  avatar_url: string | null;
  guess_status: "completed" | "pending";
  submitted_at: string | null;
}

export interface GiftReceivedBoardRow {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  department: string | null;
  designation?: string | null;
  guessed_at: string | null;
  santa_revealed: boolean;
  dare_status: DareStatus;
  gift_received: boolean;
  gift_received_at: string | null;
  gift_received_note: string | null;
}

export interface AdminGameFlowRow {
  assignment_id: string;
  santa_id: string;
  santa_name: string;
  santa_email: string | null;
  santa_department: string | null;
  santa_designation?: string | null;
  santa_avatar_url: string | null;
  recipient_id: string;
  recipient_name: string;
  recipient_email: string | null;
  recipient_department: string | null;
  recipient_designation?: string | null;
  recipient_avatar_url: string | null;
  guessed_santa_name: string | null;
  guess_message: string | null;
  guess_is_correct: boolean | null;
  guessed_at: string | null;
  santa_revealed_at: string | null;
  dare_title?: string | null;
  dare_text: string | null;
  dare_given_at: string | null;
  dare_change_requested_at?: string | null;
  dare_change_reason?: string | null;
  dare_proof_text: string | null;
  dare_proof_url: string | null;
  dare_submitted_at: string | null;
  dare_status: DareStatus;
  dare_review_note: string | null;
  dare_reviewed_at: string | null;
  gift_status: GiftStatus;
  purchased_at?: string | null;
  wrapped_at?: string | null;
  delivered_at?: string | null;
  gift_received: boolean;
  gift_received_at: string | null;
  gift_received_note: string | null;
}

export interface NotificationItem {
  id: string;
  event_id: string | null;
  type: string;
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface AdminNotificationOverviewRow {
  id: string;
  recipient_id: string;
  recipient_name: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface GameAuditLogRow {
  id: string;
  event_id: string | null;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export function computeReceiverGameStage(
  state: ReceiverGameState | null
): ReceiverGameStage {
  if (!state || !state.has_assignment) return "not_allocated";
  if (!state.allocation_locked) return "awaiting_allocation_lock";
  if (state.gift_received) return "gift_received";

  if (!state.santa_revealed) {
    return state.guessed_at
      ? "guess_submitted_waiting_reveal"
      : "guess_pending";
  }

  if (state.dare_status === "not_assigned") return "waiting_dare_from_santa";
  if (state.dare_status === "change_requested") return "dare_change_requested";
  if (state.dare_status === "assigned") return "dare_assigned";
  if (state.dare_status === "submitted") return "dare_submitted_pending_admin";
  if (state.dare_status === "rejected") return "dare_rejected";

  // dare_status === 'approved' -> Gift stage unlocked!
  if (state.gift_status === "delivered" || state.gift_status === "received") {
    return "ready_to_confirm_received";
  }
  return "gift_in_progress";
}

export function computeParticipantJourneyTimeline(
  state: ReceiverGameState | null
): ParticipantJourneyStage[] {
  const locked = Boolean(state?.allocation_locked);
  const guessed = Boolean(state?.guessed_at);
  const revealed = Boolean(state?.santa_revealed);
  const dareStatus = state?.dare_status ?? "not_assigned";
  const dareApproved = dareStatus === "approved";
  const giftStatus = state?.gift_status ?? "planning";
  const giftReceived = Boolean(state?.gift_received);

  const stage1: ParticipantJourneyStage = {
    key: "find_your_santa",
    step: 1,
    title: "Find Your Santa",
    href: "/find-your-santa",
    state: !locked ? "locked" : guessed ? "completed" : "available",
    summary: !locked
      ? "Opens once registration closes and pairings are ready."
      : guessed
        ? `Guessed ${state?.guessed_santa_name ?? "teammate"}.`
        : "Submit your Secret Santa guess.",
  };

  const stage2: ParticipantJourneyStage = {
    key: "santa_reveal",
    step: 2,
    title: "Secret Santa Reveal",
    href: "/my-secret-santa",
    state: revealed
      ? "completed"
      : guessed
        ? "pending_approval"
        : "locked",
    summary: revealed
      ? `Your Secret Santa is ${state?.santa_name ?? "revealed"}!`
      : guessed
        ? "Waiting for all teammates to guess & the official reveal."
        : "Unlocks after all team members complete Challenge 1.",
  };

  let dareState: JourneyStageState = "locked";
  let dareSummary = "Unlocks once Secret Santas are revealed.";
  if (revealed) {
    if (dareApproved) {
      dareState = "completed";
      dareSummary = "Dare verified! Gift stage unlocked.";
    } else if (dareStatus === "submitted") {
      dareState = "pending_approval";
      dareSummary = "Proof submitted — awaiting verification.";
    } else if (dareStatus === "assigned" || dareStatus === "rejected") {
      dareState = dareStatus === "rejected" ? "in_progress" : "available";
      dareSummary =
        dareStatus === "rejected"
          ? "Update & resubmit dare proof for review."
          : state?.dare_title
            ? `Dare active: ${state.dare_title}`
            : "Complete your dare and submit proof.";
    } else if (dareStatus === "change_requested") {
      dareState = "in_progress";
      dareSummary = "Requested a different dare from your Secret Santa.";
    } else {
      dareState = "in_progress";
      dareSummary = "Waiting for your Secret Santa to assign your dare.";
    }
  }

  const stage3: ParticipantJourneyStage = {
    key: "complete_dare",
    step: 3,
    title: "Complete Dare",
    href: "/dare-challenge",
    state: dareState,
    summary: dareSummary,
  };

  let giftDeliveryState: JourneyStageState = "locked";
  let giftDeliverySummary = "Locked until your Dare completion is verified.";
  if (revealed && dareApproved) {
    if (giftReceived || giftStatus === "delivered" || giftStatus === "received") {
      giftDeliveryState = "completed";
      giftDeliverySummary = "Gift delivered by your Secret Santa!";
    } else {
      giftDeliveryState = "in_progress";
      giftDeliverySummary = `Santa gift progress: ${giftStatus}.`;
    }
  }

  const stage4: ParticipantJourneyStage = {
    key: "gift_delivery",
    step: 4,
    title: "Gift Delivery",
    href: "/gift-received",
    state: giftDeliveryState,
    summary: giftDeliverySummary,
  };

  const stage5: ParticipantJourneyStage = {
    key: "gift_received",
    step: 5,
    title: "Gift Received",
    href: "/gift-received",
    state: giftReceived
      ? "completed"
      : revealed && dareApproved && (giftStatus === "delivered" || giftStatus === "received")
        ? "available"
        : "locked",
    summary: giftReceived
      ? "Confirmed! Thanks for celebrating Secret Santa 2026."
      : revealed && dareApproved && giftStatus === "delivered"
        ? "Click \"I Received My Gift\" once your gift arrives."
        : "Unlocks after your Santa marks your gift Delivered.",
  };

  return [stage1, stage2, stage3, stage4, stage5];
}
