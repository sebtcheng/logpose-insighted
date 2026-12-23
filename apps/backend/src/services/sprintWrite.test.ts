import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sprintColumns, sprintColumnsOrUndefined } from "./sprintWrite";

// These cases use late-2026 sprints, and past sprints cannot be selected. Pin the clock so they stay in the future.
beforeAll(() => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-11-20T04:00:00Z"),
    shouldAdvanceTime: true,
  });
});
afterAll(() => {
  vi.useRealTimers();
});

describe("sprintWrite", () => {
  it("derives the Sunday end date from a sprint key, overriding a stale date", () => {
    expect(sprintColumns({ sprintKey: "2026-S48", targetDate: "2026-01-01" })).toEqual({
      sprintKey: "2026-S48",
      targetDate: "2026-11-29",
    });
  });

  it("clears both on null and keeps a legacy date when no sprint is sent", () => {
    expect(sprintColumns({ sprintKey: null })).toEqual({ sprintKey: null, targetDate: null });
    expect(sprintColumns({ targetDate: "2026-11-18" })).toEqual({
      sprintKey: null,
      targetDate: "2026-11-18",
    });
    expect(sprintColumns({})).toEqual({ sprintKey: null, targetDate: null });
    expect(sprintColumnsOrUndefined({})).toBeUndefined();
  });

  it("rejects unknown and past sprints with a 422", () => {
    expect(() => sprintColumns({ sprintKey: "2026-S99" })).toThrow(/Unknown sprint/);
    expect(() => sprintColumns({ sprintKey: "2025-S48" })).toThrow(/Past sprint/);
  });
});
