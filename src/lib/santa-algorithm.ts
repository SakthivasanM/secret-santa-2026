import crypto from "node:crypto";

export interface SantaPair {
  santaId: string;
  recipientId: string;
}

/**
 * Generates a valid, cryptographically shuffled Secret Santa derangement
 * using Sattolo's single-cycle algorithm so:
 * - Every participant gets exactly 1 recipient
 * - Every participant has exactly 1 Santa
 * - Nobody is assigned to themselves
 * - Minimum 2 participants required
 */
export function generateDerangementPairs(participantIds: string[]): SantaPair[] {
  const unique = Array.from(new Set(participantIds));
  if (unique.length !== participantIds.length) {
    throw new Error("Duplicate participant IDs are not permitted.");
  }
  if (unique.length < 2) {
    throw new Error("At least 2 approved participants are required.");
  }

  const shuffled = [...unique];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }

  // Single Hamiltonian cycle guarantees zero self-assignments and exact 1-to-1 bijection
  return shuffled.map((santaId, index) => ({
    santaId,
    recipientId: shuffled[(index + 1) % shuffled.length],
  }));
}

export function validateAssignments(
  participantIds: string[],
  pairs: SantaPair[]
): { valid: boolean; reason?: string } {
  if (pairs.length !== participantIds.length) {
    return { valid: false, reason: "Pair count does not match participant count." };
  }

  const santas = new Set<string>();
  const recipients = new Set<string>();

  for (const pair of pairs) {
    if (pair.santaId === pair.recipientId) {
      return { valid: false, reason: "Self-assignment detected." };
    }
    if (santas.has(pair.santaId)) {
      return { valid: false, reason: "Duplicate Santa detected." };
    }
    if (recipients.has(pair.recipientId)) {
      return { valid: false, reason: "Duplicate recipient detected." };
    }
    santas.add(pair.santaId);
    recipients.add(pair.recipientId);
  }

  for (const id of participantIds) {
    if (!santas.has(id) || !recipients.has(id)) {
      return { valid: false, reason: "Participant missing from assignment cycle." };
    }
  }

  return { valid: true };
}
