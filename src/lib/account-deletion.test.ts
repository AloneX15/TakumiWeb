import { describe, expect, it } from 'vitest';
import { DELETION_GRACE_DAYS, deletionCutoff, deletionDaysLeft, deletionDeadline } from './account-deletion';

describe('account deletion', () => {
  const requested = new Date('2026-11-15T12:00:00Z');

  it('erases the account 15 days after the request', () => {
    expect(DELETION_GRACE_DAYS).toBe(15);
    expect(deletionDeadline(requested).toISOString()).toBe('2026-11-30T12:00:00.000Z');
  });

  it('counts the days left to restore it', () => {
    expect(deletionDaysLeft(requested, requested)).toBe(15);
    expect(deletionDaysLeft(requested, new Date('2026-11-29T13:00:00Z'))).toBe(1);
    expect(deletionDaysLeft(requested, new Date('2026-12-05T00:00:00Z'))).toBe(0);
  });

  it('marks only expired requests for purging', () => {
    const now = new Date('2026-11-30T12:00:01Z');
    expect(requested < deletionCutoff(now)).toBe(true);
    expect(requested < deletionCutoff(new Date('2026-11-30T11:59:59Z'))).toBe(false);
  });
});
