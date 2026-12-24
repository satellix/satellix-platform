/*
 * Prikaz stanj opomnika (docs/notification-service.md, poglavje 9). Vsako stanje ima svojo barvo,
 * da je razlika med cakajocim, poslanim in neuspesnim opomnikom vidna brez branja.
 */
import type { Reminder, ReminderStatus } from "@/api/queries";

export const STATUS_STYLE: Record<ReminderStatus, { className: string; description: string }> = {
  SCHEDULED: {
    className: "border-accent/40 bg-accent/10 text-accent",
    description: "Waiting to be sent. You can still cancel it.",
  },
  PROCESSING: {
    className: "border-mock/40 bg-mock/10 text-mock",
    description: "Being sent right now; it can no longer be cancelled.",
  },
  SENT: { className: "border-ok/40 bg-ok/10 text-ok", description: "The email was sent." },
  CANCELLED: {
    className: "border-idle/40 bg-idle/10 text-idle",
    description: "Cancelled before it was sent.",
  },
  EXPIRED: {
    className: "border-warn/40 bg-warn/10 text-warn",
    description: "The sending time passed before it could be sent.",
  },
  FAILED: {
    className: "border-err/40 bg-err/10 text-err",
    description: "Sending failed after all retries.",
  },
};

/** Razlog preklica v jeziku uporabnika; SATELLITE_REMOVED nastavi sistem, ko satelit izgine iz kataloga. */
export function cancellationText(reason: Reminder["cancellationReason"]): string | null {
  switch (reason) {
    case "USER_REQUESTED":
      return "Cancelled by you";
    case "SATELLITE_REMOVED":
      return "Satellite left the catalog";
    default:
      return null;
  }
}

/** Opomnik je mogoce preklicati samo, dokler ga worker ni prevzel (pravilo 6 v 3.1). */
export function canCancel(reminder: Reminder): boolean {
  return reminder.status === "SCHEDULED";
}
