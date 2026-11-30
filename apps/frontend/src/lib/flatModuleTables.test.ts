import { describe, expect, it } from "vitest";
import type {
  KanoDto,
  KanoSpecDto,
  OstTreeDto,
  RaidItemDto,
  RaidMitigatingActionDto,
} from "@myapp/shared";
import {
  filterAndSortKanoRows,
  filterAndSortOstRows,
  filterAndSortRaidRows,
  flattenKanoRows,
  flattenOstRows,
  flattenRaidRows,
  UNTAGGED_FILTER,
} from "./flatModuleTables";

const projects = new Map([
  ["p1", { name: "Alpha", code: "ALP" }],
  ["p2", { name: "Beta", code: "BET" }],
]);

describe("flatModuleTables", () => {
  it("flattens, filters, and sorts Kano specs with parent columns repeated and untagged last", () => {
    const spec = (over: Partial<KanoSpecDto>): KanoSpecDto => ({
      id: "s1",
      projectId: "p1",
      createdById: "u1",
      kanoRequestId: "k1",
      label: "Spec",
      isCompleted: false,
      completedAt: null,
      sortOrder: 0,
      targetDate: null,
      sprintKey: null,
      sprintLabel: null,
      pmApproval: "APPROVED",
      responsibleId: null,
      responsibleName: null,
      ...over,
    });
    const reqB: KanoDto = {
      id: "k2",
      projectId: "p1",
      code: "REQ-002",
      projectCode: "ALP",
      projectName: "Alpha",
      revisionRequest: "Zeta request",
      specs: [spec({ id: "s-b1", kanoRequestId: "k2", label: "B1" })],
      specsTotal: 1,
      specsCompleted: 0,
      completionPercent: 0,
      isComplete: false,
      kanoCategory: "must_be",
      targetDate: null,
      responsibleId: null,
      responsibleName: null,
      createdAt: "2026-11-01T00:00:00Z",
    };
    const reqA: KanoDto = {
      ...reqB,
      id: "k1",
      code: "REQ-001",
      revisionRequest: "Alpha request",
      specs: [
        spec({ id: "s-a1", kanoRequestId: "k1", label: "A1", sortOrder: 0 }),
        spec({ id: "s-a2", kanoRequestId: "k1", label: "A2", sortOrder: 1 }),
      ],
      specsTotal: 2,
    };
    const untagged = [spec({ id: "s-u1", kanoRequestId: null, label: "Loose spec" })];

    const flat = flattenKanoRows([reqB, reqA], untagged, projects);
    expect(flat).toHaveLength(4);
    expect(flat.filter((r) => r.parent?.id === "k1").map((r) => r.parent?.code)).toEqual([
      "REQ-001",
      "REQ-001",
    ]);

    expect(
      filterAndSortKanoRows(flat, "k1", { key: null, direction: "asc" }).map((r) => r.spec.id),
    ).toEqual(["s-a1", "s-a2"]);
    expect(
      filterAndSortKanoRows(flat, UNTAGGED_FILTER, { key: null, direction: "asc" }).map(
        (r) => r.spec.id,
      ),
    ).toEqual(["s-u1"]);

    expect(
      filterAndSortKanoRows(flat, null, { key: "parent", direction: "asc" }).map((r) => r.spec.id),
    ).toEqual(["s-a1", "s-a2", "s-b1", "s-u1"]);
    expect(
      filterAndSortKanoRows(flat, null, { key: "parent", direction: "desc" }).map((r) => r.spec.id),
    ).toEqual(["s-b1", "s-a1", "s-a2", "s-u1"]);
  });

  it("flattens, filters, and sorts RAID mitigating actions with parent columns repeated and untagged last", () => {
    const act = (over: Partial<RaidMitigatingActionDto>): RaidMitigatingActionDto => ({
      id: "a1",
      projectId: "p1",
      createdById: "u1",
      raidItemId: "r1",
      description: "Action",
      isCompleted: false,
      completedAt: null,
      targetDate: null,
      sprintKey: null,
      sprintLabel: null,
      pmApproval: "APPROVED",
      responsibleId: null,
      responsibleName: null,
      sortOrder: 0,
      ...over,
    });
    const item2: RaidItemDto = {
      id: "r2",
      projectId: "p1",
      projectCode: "ALP",
      projectName: "Alpha",
      code: "RAID-02",
      itemType: "issue",
      description: "Second item",
      impact: 3,
      likelihood: 2,
      severityScore: 6,
      mitigatingActions: [act({ id: "a-2", raidItemId: "r2", description: "Fix 2" })],
      ownerId: null,
      ownerName: null,
      raisedById: "u1",
      raisedByName: "PM",
      status: "open",
      closedAt: null,
      createdAt: "2026-11-01T00:00:00Z",
      isOverdue: false,
    };
    const item1: RaidItemDto = {
      ...item2,
      id: "r1",
      code: "RAID-01",
      description: "First item",
      mitigatingActions: [
        act({ id: "a-1a", raidItemId: "r1", description: "Fix 1A", sortOrder: 0 }),
        act({ id: "a-1b", raidItemId: "r1", description: "Fix 1B", sortOrder: 1 }),
      ],
    };
    const untagged = [act({ id: "a-u", raidItemId: null, description: "Standalone" })];

    const flat = flattenRaidRows([item2, item1], untagged, projects);
    expect(flat).toHaveLength(4);
    expect(
      filterAndSortRaidRows(flat, "r1", { key: null, direction: "asc" }).map((r) => r.action.id),
    ).toEqual(["a-1a", "a-1b"]);
    expect(
      filterAndSortRaidRows(flat, UNTAGGED_FILTER, { key: null, direction: "asc" }).map(
        (r) => r.action.id,
      ),
    ).toEqual(["a-u"]);
    expect(
      filterAndSortRaidRows(flat, null, { key: "parent", direction: "asc" }).map(
        (r) => r.action.id,
      ),
    ).toEqual(["a-1a", "a-1b", "a-2", "a-u"]);
    expect(
      filterAndSortRaidRows(flat, null, { key: "parent", direction: "desc" }).map(
        (r) => r.action.id,
      ),
    ).toEqual(["a-2", "a-1a", "a-1b", "a-u"]);
  });

  it("flattens, filters, and sorts OST solutions by Requirement and Outcome with untagged last", () => {
    const tree: OstTreeDto = {
      outcomes: [
        {
          id: "o2",
          projectId: "p1",
          projectName: "Alpha",
          title: "Zeta outcome",
          description: null,
        },
        {
          id: "o1",
          projectId: "p1",
          projectName: "Alpha",
          title: "Alpha outcome",
          description: null,
        },
      ],
      opportunities: [
        { id: "opp2", outcomeId: "o2", title: "Zeta req", isTargeted: false },
        { id: "opp1", outcomeId: "o1", title: "Alpha req", isTargeted: true },
      ],
      solutions: [
        {
          id: "s1",
          projectId: "p1",
          opportunityId: "opp2",
          code: "OST-01",
          title: "Sol 1",
          validationStatus: "planned",
          ownerId: null,
          ownerName: null,
          targetDate: null,
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          convertedStoryId: null,
          convertedStoryCode: null,
        },
        {
          id: "s2",
          projectId: "p1",
          opportunityId: "opp1",
          code: "OST-02",
          title: "Sol 2",
          validationStatus: "validated",
          ownerId: null,
          ownerName: null,
          targetDate: null,
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          convertedStoryId: null,
          convertedStoryCode: null,
        },
        {
          id: "s3",
          projectId: "p2",
          opportunityId: null,
          code: "OST-03",
          title: "Untagged sol",
          validationStatus: "planned",
          ownerId: null,
          ownerName: null,
          targetDate: null,
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          convertedStoryId: null,
          convertedStoryCode: null,
        },
      ],
    };

    const flat = flattenOstRows(tree, projects);
    expect(flat).toHaveLength(3);
    expect(flat[2]?.projectName).toBe("Beta");
    expect(
      filterAndSortOstRows(flat, UNTAGGED_FILTER, null, { key: null, direction: "asc" }).map(
        (r) => r.solution.id,
      ),
    ).toEqual(["s3"]);
    expect(
      filterAndSortOstRows(flat, null, "o1", { key: null, direction: "asc" }).map(
        (r) => r.solution.id,
      ),
    ).toEqual(["s2"]);
    expect(
      filterAndSortOstRows(flat, null, null, { key: "opportunity", direction: "asc" }).map(
        (r) => r.solution.id,
      ),
    ).toEqual(["s2", "s1", "s3"]);
    expect(
      filterAndSortOstRows(flat, null, null, { key: "outcome", direction: "desc" }).map(
        (r) => r.solution.id,
      ),
    ).toEqual(["s1", "s2", "s3"]);
  });

  it("default-sorts incomplete actions first, then earlier target date first (no date last) across Kano, RAID, and OST", () => {
    const kanoRows = flattenKanoRows(
      [],
      [
        {
          id: "k-done-early",
          projectId: "p1",
          createdById: "u1",
          kanoRequestId: null,
          label: "Done early",
          isCompleted: true,
          completedAt: "2026-11-01T00:00:00Z",
          sortOrder: 0,
          targetDate: "2026-11-01",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
        },
        {
          id: "k-open-nodate",
          projectId: "p1",
          createdById: "u1",
          kanoRequestId: null,
          label: "Open no date",
          isCompleted: false,
          completedAt: null,
          sortOrder: 1,
          targetDate: null,
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
        },
        {
          id: "k-open-late",
          projectId: "p1",
          createdById: "u1",
          kanoRequestId: null,
          label: "Open late",
          isCompleted: false,
          completedAt: null,
          sortOrder: 2,
          targetDate: "2026-12-20",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
        },
        {
          id: "k-open-early",
          projectId: "p1",
          createdById: "u1",
          kanoRequestId: null,
          label: "Open early",
          isCompleted: false,
          completedAt: null,
          sortOrder: 3,
          targetDate: "2026-11-10",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
        },
      ],
      projects,
    );
    expect(
      filterAndSortKanoRows(kanoRows, null, { key: null, direction: "asc" }).map((r) => r.spec.id),
    ).toEqual(["k-open-early", "k-open-late", "k-open-nodate", "k-done-early"]);

    const raidRows = flattenRaidRows(
      [],
      [
        {
          id: "r-done",
          projectId: "p1",
          createdById: "u1",
          raidItemId: null,
          description: "Done",
          isCompleted: true,
          completedAt: "2026-11-01T00:00:00Z",
          targetDate: "2026-11-01",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
          sortOrder: 0,
        },
        {
          id: "r-open-late",
          projectId: "p1",
          createdById: "u1",
          raidItemId: null,
          description: "Open late",
          isCompleted: false,
          completedAt: null,
          targetDate: "2026-12-15",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
          sortOrder: 1,
        },
        {
          id: "r-open-early",
          projectId: "p1",
          createdById: "u1",
          raidItemId: null,
          description: "Open early",
          isCompleted: false,
          completedAt: null,
          targetDate: "2026-11-05",
          sprintKey: null,
          sprintLabel: null,
          pmApproval: "APPROVED",
          responsibleId: null,
          responsibleName: null,
          sortOrder: 2,
        },
      ],
      projects,
    );
    expect(
      filterAndSortRaidRows(raidRows, null, { key: null, direction: "asc" }).map(
        (r) => r.action.id,
      ),
    ).toEqual(["r-open-early", "r-open-late", "r-done"]);

    const ostRows = flattenOstRows(
      {
        outcomes: [],
        opportunities: [],
        solutions: [
          {
            id: "o-done",
            projectId: "p1",
            opportunityId: null,
            code: "OST-01",
            title: "Validated early",
            validationStatus: "validated",
            ownerId: null,
            ownerName: null,
            targetDate: "2026-11-01",
            sprintKey: null,
            sprintLabel: null,
            pmApproval: "APPROVED",
            convertedStoryId: null,
            convertedStoryCode: null,
          },
          {
            id: "o-open-late",
            projectId: "p1",
            opportunityId: null,
            code: "OST-02",
            title: "Planned late",
            validationStatus: "planned",
            ownerId: null,
            ownerName: null,
            targetDate: "2026-12-30",
            sprintKey: null,
            sprintLabel: null,
            pmApproval: "APPROVED",
            convertedStoryId: null,
            convertedStoryCode: null,
          },
          {
            id: "o-open-early",
            projectId: "p1",
            opportunityId: null,
            code: "OST-03",
            title: "Planned early",
            validationStatus: "planned",
            ownerId: null,
            ownerName: null,
            targetDate: "2026-11-12",
            sprintKey: null,
            sprintLabel: null,
            pmApproval: "APPROVED",
            convertedStoryId: null,
            convertedStoryCode: null,
          },
        ],
      },
      projects,
    );
    expect(
      filterAndSortOstRows(ostRows, null, null, { key: null, direction: "asc" }).map(
        (r) => r.solution.id,
      ),
    ).toEqual(["o-open-early", "o-open-late", "o-done"]);
  });
});
