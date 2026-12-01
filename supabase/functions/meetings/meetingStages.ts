/**
 * Lead stage moves driven by meetings. A lead only ever moves forward along
 * the pipeline: booking a demo for a lead already at Proposal Shared leaves
 * it there, and Won / Lost / Future Opportunity are never touched.
 */

export const MEETING_TYPES = [
  "discovery",
  "demo",
  "follow_up",
  "other",
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

/** Pipeline order (src/components/atomic-crm/root/defaultConfiguration.ts). */
const PIPELINE = [
  "new",
  "not_answered",
  "callback",
  "connected",
  "interested",
  "not_interested",
  "discovery_meeting_scheduled",
  "discovery_completed",
  "demo_preparation",
  "demo_scheduled",
  "demo_completed",
  "proposal_preparation",
  "proposal_shared",
  "negotiation",
  "awaiting_client_confirmation",
  "won",
  "lost",
  "future_opportunity",
];

const BOOKED_STAGE: Partial<Record<MeetingType, string>> = {
  discovery: "discovery_meeting_scheduled",
  demo: "demo_scheduled",
};

const COMPLETED_STAGE: Partial<Record<MeetingType, string>> = {
  discovery: "discovery_completed",
  demo: "demo_completed",
};

const forwardOnly = (current: string, target: string | undefined) => {
  if (!target) return null;
  const from = PIPELINE.indexOf(current);
  const to = PIPELINE.indexOf(target);
  // an unknown current stage is left alone
  if (from === -1 || to <= from) return null;
  return target;
};

/** New stage once a meeting is booked, or null to keep the current one. */
export const stageAfterBooking = (
  type: MeetingType,
  currentStage: string,
): string | null => forwardOnly(currentStage, BOOKED_STAGE[type]);

/** New stage once a meeting is completed, or null to keep the current one. */
export const stageAfterCompletion = (
  type: MeetingType,
  currentStage: string,
): string | null => forwardOnly(currentStage, COMPLETED_STAGE[type]);
