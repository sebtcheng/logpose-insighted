import { describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { assertCompletionAllowed } from "./approvalGate";

describe("assertCompletionAllowed", () => {
  it("allows completing an APPROVED task", () => {
    expect(() =>
      assertCompletionAllowed("APPROVED", { wasCompleted: false, willComplete: true }),
    ).not.toThrow();
  });

  it("blocks completing a PENDING or missing-approval task", () => {
    for (const approval of ["PENDING", null, undefined] as const) {
      let caught: unknown;
      try {
        assertCompletionAllowed(approval, { wasCompleted: false, willComplete: true });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).status).toBe(403);
      expect((caught as AppError).code).toBe("pm_approval_required");
    }
  });

  it("always allows reopening or re-saving an already completed task", () => {
    expect(() =>
      assertCompletionAllowed("PENDING", { wasCompleted: true, willComplete: false }),
    ).not.toThrow();
    expect(() =>
      assertCompletionAllowed("PENDING", { wasCompleted: true, willComplete: true }),
    ).not.toThrow();
  });
});
