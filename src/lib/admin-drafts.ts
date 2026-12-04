import "server-only";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { getSupabaseSecretKey } from "@/lib/env";
import { getServerAppUrl } from "@/lib/server-url";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type {
  AdminParticipantRow,
  InvitationCodeSummary,
  SecretSantaEvent,
} from "@/lib/types/database";

export interface AdminDraftSearchParams {
  to?: string;
  name?: string;
  inviteCode?: string;
  activationUrl?: string;
  defaultPassword?: string;
  password?: string;
}

export interface AdminDraftStudioData {
  activeEvent: SecretSantaEvent | null;
  events: SecretSantaEvent[];
  participants: AdminParticipantRow[];
  activeInviteCodes: InvitationCodeSummary[];
  budgetLabel: string;
  revealDateLabel: string;
  defaultLoginUrl: string;
  initialTo: string;
  initialName: string;
  initialInviteCode: string;
  initialActivationUrl: string;
  initialDefaultPassword: string;
}

export async function loadAdminDraftStudioData(
  searchParams: Promise<AdminDraftSearchParams>
): Promise<AdminDraftStudioData> {
  await requireAdminUser();
  const [{ selectedEvent: activeEvent, events }, params, baseAppUrl] =
    await Promise.all([
      getAdminSelectedEvent(),
      searchParams,
      getServerAppUrl(),
    ]);

  if (!activeEvent) {
    return {
      activeEvent: null,
      events,
      participants: [],
      activeInviteCodes: [],
      budgetLabel: "",
      revealDateLabel: "",
      defaultLoginUrl: `${baseAppUrl}/login`,
      initialTo: params.to ?? "",
      initialName: params.name ?? "",
      initialInviteCode: params.inviteCode ?? "",
      initialActivationUrl: params.activationUrl ?? "",
      initialDefaultPassword: params.defaultPassword ?? params.password ?? "",
    };
  }

  const supabase = await createClient();
  const [{ data: partRows }, { data: codeRows }] = await Promise.all([
    supabase.rpc("admin_get_participants", { p_event_id: activeEvent.id }),
    supabase.rpc("admin_get_invitation_codes", { p_event_id: activeEvent.id }),
  ]);

  const rawParticipants = (
    Array.isArray(partRows) ? partRows : []
  ) as AdminParticipantRow[];
  let participants = rawParticipants;

  if (
    rawParticipants.length > 0 &&
    rawParticipants.some((p) => !p.email) &&
    getSupabaseSecretKey()
  ) {
    try {
      const adminClient = createServiceRoleClient();
      const { data: usersData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const emailById = new Map(
        (usersData?.users ?? []).map((u) => [u.id, u.email ?? null])
      );
      participants = rawParticipants.map((participant) => ({
        ...participant,
        email: participant.email ?? emailById.get(participant.user_id) ?? null,
      }));
    } catch {
      // Non-fatal fallback
    }
  }

  const activeInviteCodes = (
    (Array.isArray(codeRows) ? codeRows : []) as InvitationCodeSummary[]
  ).filter((c) => c.is_active);

  const budgetLabel = `${formatINR(activeEvent.gift_budget_min ?? 300)}–${formatINR(
    activeEvent.gift_budget_max ?? 500
  )}`;
  const revealDateLabel = formatISTDateTime(activeEvent.reveal_at);

  return {
    activeEvent,
    events,
    participants,
    activeInviteCodes,
    budgetLabel,
    revealDateLabel,
    defaultLoginUrl: `${baseAppUrl}/login`,
    initialTo: params.to ?? "",
    initialName: params.name ?? "",
    initialInviteCode: params.inviteCode ?? "",
    initialActivationUrl: params.activationUrl ?? "",
    initialDefaultPassword: params.defaultPassword ?? params.password ?? "",
  };
}
