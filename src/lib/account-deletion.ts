/** Days between a user asking to delete their account and it being erased for good. */
export const DELETION_GRACE_DAYS = 15;

const DAY = 24 * 60 * 60 * 1000;

/** When an account whose deletion was requested at `requestedAt` is erased. */
export function deletionDeadline(requestedAt: Date | string): Date {
  return new Date(new Date(requestedAt).getTime() + DELETION_GRACE_DAYS * DAY);
}

/** Whole days left to restore the account (0 on the last day, never negative). */
export function deletionDaysLeft(requestedAt: Date | string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((deletionDeadline(requestedAt).getTime() - now.getTime()) / DAY));
}

/** Requests made before this moment are due to be erased. */
export function deletionCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - DELETION_GRACE_DAYS * DAY);
}
