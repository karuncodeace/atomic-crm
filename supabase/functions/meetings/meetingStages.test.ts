// @vitest-environment node
import { describe, expect, it } from "vitest";
import { stageAfterBooking, stageAfterCompletion } from "./meetingStages";

describe("stageAfterBooking", () => {
  it("moves an interested lead to Discovery Meeting Scheduled", () => {
    expect(stageAfterBooking("discovery", "interested")).toBe(
      "discovery_meeting_scheduled",
    );
  });

  it("moves a lead to Demo Scheduled when a demo is booked", () => {
    expect(stageAfterBooking("demo", "discovery_completed")).toBe(
      "demo_scheduled",
    );
  });

  it("never moves a lead backwards", () => {
    expect(stageAfterBooking("demo", "proposal_shared")).toBeNull();
    expect(stageAfterBooking("discovery", "demo_scheduled")).toBeNull();
  });

  it("leaves won, lost and future opportunity leads alone", () => {
    expect(stageAfterBooking("discovery", "won")).toBeNull();
    expect(stageAfterBooking("demo", "lost")).toBeNull();
    expect(stageAfterBooking("demo", "future_opportunity")).toBeNull();
  });

  it("does not move the stage for follow-up and other meetings", () => {
    expect(stageAfterBooking("follow_up", "interested")).toBeNull();
    expect(stageAfterBooking("other", "new")).toBeNull();
  });

  it("leaves a lead with an unknown stage alone", () => {
    expect(stageAfterBooking("demo", "custom_stage")).toBeNull();
  });
});

describe("stageAfterCompletion", () => {
  it("moves the lead to the matching Completed stage", () => {
    expect(
      stageAfterCompletion("discovery", "discovery_meeting_scheduled"),
    ).toBe("discovery_completed");
    expect(stageAfterCompletion("demo", "demo_scheduled")).toBe(
      "demo_completed",
    );
  });

  it("does not undo progress made since the meeting was booked", () => {
    expect(stageAfterCompletion("discovery", "demo_scheduled")).toBeNull();
  });
});
