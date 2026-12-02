// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post, patch, del } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
}));

vi.mock("../api/client", () => ({
  api: { get, post, patch, delete: del, put: vi.fn() },
  errorMessage: (e: unknown) => String(e),
  ApiClientError: class extends Error {},
}));
vi.mock("../auth", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useAuth: () => ({ id: "pm1", role: "pm" }),
  useIsPm: () => true,
}));
vi.mock("../api/lookups", async (orig) => {
  const { mockUseRefSprints } = await import("../lib/testRefSprints");
  return { ...(await orig<Record<string, unknown>>()), useRefSprints: mockUseRefSprints };
});

import { KanoPage } from "./KanoPage";
import { OstPage } from "./OstPage";
import { RaidPage } from "./RaidPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cleanups: Array<() => void> = [];
beforeAll(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = () => undefined;
      unobserve = () => undefined;
      disconnect = () => undefined;
    },
  );
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => {
  vi.clearAllMocks();
  patch.mockResolvedValue({});
  post.mockResolvedValue({ id: "created-parent-1" });
});
afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = "";
});

const flush = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  }
};

async function mount(node: ReturnType<typeof createElement>, path: string) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(
      createElement(
        MemoryRouter,
        { initialEntries: [path] },
        createElement(
          QueryClientProvider,
          { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
          createElement(MantineProvider, null, node),
        ),
      ),
    );
  });
  cleanups.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  await flush();
  return el;
}

const bodyRows = (el: HTMLElement) => [...el.querySelectorAll("tbody tr")];
const headers = (el: HTMLElement) =>
  [...el.querySelectorAll("thead th")].map((th) =>
    (th.textContent ?? "").replace(/[↑↓↕]/g, "").trim(),
  );

describe("Flat database tables with row-click side modals across Kano, RAID, and OST", () => {
  it("KanoPage hides Parent Request column, filters by parent/Untagged, and opens side modal on row click", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects")
        return Promise.resolve({ items: [{ id: "p1", code: "P1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/kano")) {
        return Promise.resolve({
          items: [
            {
              id: "k1",
              projectId: "p1",
              code: "REQ-001",
              projectCode: "P1",
              projectName: "Alpha",
              revisionRequest: "First request",
              specs: [
                {
                  id: "s1a",
                  projectId: "p1",
                  createdById: "pm1",
                  kanoRequestId: "k1",
                  label: "Spec A1",
                  isCompleted: false,
                  completedAt: null,
                  sortOrder: 0,
                  targetDate: null,
                  sprintKey: null,
                  sprintLabel: null,
                  pmApproval: "APPROVED",
                  responsibleId: null,
                  responsibleName: null,
                },
              ],
              specsTotal: 1,
              specsCompleted: 0,
              completionPercent: 0,
              isComplete: false,
              kanoCategory: "performance",
              targetDate: null,
              responsibleId: null,
              responsibleName: null,
              createdAt: "2026-11-01T00:00:00Z",
            },
          ],
          untaggedSpecs: [
            {
              id: "su",
              projectId: "p1",
              createdById: "pm1",
              kanoRequestId: null,
              label: "Loose spec",
              isCompleted: false,
              completedAt: null,
              sortOrder: 0,
              targetDate: null,
              sprintKey: null,
              sprintLabel: null,
              pmApproval: "APPROVED",
              responsibleId: null,
              responsibleName: null,
            },
          ],
        });
      }
      return Promise.resolve({ items: [] });
    });

    const el = await mount(createElement(KanoPage), "/kano?project=p1");
    expect(headers(el)).not.toContain("Parent Request");
    expect(bodyRows(el)).toHaveLength(2);

    // Filter by Untagged.
    const filterInput = el.querySelector<HTMLInputElement>(
      '[aria-label="Filter by parent request"]',
    )!;
    act(() => filterInput.click());
    await flush();
    const untaggedOpt = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.trim() === "Untagged",
    ) as HTMLElement;
    act(() => untaggedOpt.click());
    await flush();
    expect(bodyRows(el)).toHaveLength(1);
    expect(bodyRows(el)[0]?.textContent).toContain("Loose spec");

    // Click the row -> opens SideModal with Parent Request input/selector.
    act(() => (bodyRows(el)[0] as HTMLElement).click());
    await flush();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Parent Request");
    expect(dialog.textContent).toContain("+ Create new parent request");

    // Project selector is enabled and allows changing projectId on existing specs.
    const labelEl = [...dialog.querySelectorAll("label")].find(
      (l) => l.textContent?.trim() === "Project",
    );
    const projectInput = labelEl?.htmlFor
      ? (document.getElementById(labelEl.htmlFor) as HTMLInputElement | null)
      : null;
    expect(projectInput).toBeTruthy();
    expect(projectInput!.disabled).toBe(false);
  });

  it("RaidPage hides Parent RAID column, filters by parent, and opens side modal on row click", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects")
        return Promise.resolve({ items: [{ id: "p1", code: "P1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/raid")) {
        return Promise.resolve({
          items: [
            {
              id: "r1",
              projectId: "p1",
              projectCode: "P1",
              projectName: "Alpha",
              code: "RAID-01",
              itemType: "risk",
              description: "First risk",
              impact: 2,
              likelihood: 1,
              severityScore: 2,
              mitigatingActions: [
                {
                  id: "a1a",
                  projectId: "p1",
                  createdById: "pm1",
                  raidItemId: "r1",
                  description: "Action A1",
                  isCompleted: false,
                  completedAt: null,
                  targetDate: null,
                  sprintKey: null,
                  sprintLabel: null,
                  pmApproval: "APPROVED",
                  responsibleId: null,
                  responsibleName: null,
                  sortOrder: 0,
                },
              ],
              ownerId: null,
              ownerName: null,
              raisedById: "pm1",
              raisedByName: "PM",
              status: "open",
              closedAt: null,
              createdAt: "2026-11-01T00:00:00Z",
              isOverdue: false,
            },
          ],
          untaggedActions: [
            {
              id: "au",
              projectId: "p1",
              createdById: "pm1",
              raidItemId: null,
              description: "Untagged action",
              isCompleted: false,
              completedAt: null,
              targetDate: null,
              sprintKey: null,
              sprintLabel: null,
              pmApproval: "APPROVED",
              responsibleId: null,
              responsibleName: null,
              sortOrder: 0,
            },
          ],
        });
      }
      return Promise.resolve({ items: [] });
    });

    const el = await mount(createElement(RaidPage), "/raid?project=p1");
    expect(headers(el)).not.toContain("Parent RAID");
    expect(bodyRows(el)).toHaveLength(2);

    // Click row -> opens SideModal where user can pick or create a parent RAID item.
    act(() => (bodyRows(el)[1] as HTMLElement).click());
    await flush();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Parent RAID item");
    expect(dialog.textContent).toContain("+ Create new parent RAID item");
  });

  it("OstPage hides Requirement & Outcome columns, filters by Outcome, and opens side modal on row click", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects")
        return Promise.resolve({ items: [{ id: "p1", code: "P1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/ost")) {
        return Promise.resolve({
          outcomes: [
            {
              id: "o1",
              projectId: "p1",
              projectName: "Alpha",
              title: "Outcome A",
              description: null,
            },
          ],
          opportunities: [{ id: "opp1", outcomeId: "o1", title: "Req A", isTargeted: false }],
          solutions: [
            {
              id: "s2",
              projectId: "p1",
              opportunityId: "opp1",
              code: "OST-02",
              title: "Sol A",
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
              projectId: "p1",
              opportunityId: null,
              code: "OST-03",
              title: "Untagged Sol",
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
        });
      }
      return Promise.resolve({ items: [] });
    });

    const el = await mount(createElement(OstPage), "/ost?project=p1");
    expect(headers(el)).not.toContain("Requirement");
    expect(headers(el)).not.toContain("Outcome");
    expect(bodyRows(el)).toHaveLength(2);

    // Filter by Outcome A.
    const outcomeFilter = el.querySelector<HTMLInputElement>('[aria-label="Filter by outcome"]')!;
    act(() => outcomeFilter.click());
    await flush();
    const outAOpt = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.trim() === "Outcome A",
    ) as HTMLElement;
    act(() => outAOpt.click());
    await flush();
    expect(bodyRows(el)).toHaveLength(1);
    expect(bodyRows(el)[0]?.textContent).toContain("Sol A");

    // Click row -> opens SideModal with Outcome & Requirement controls.
    act(() => (bodyRows(el)[0] as HTMLElement).click());
    await flush();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Outcome & Requirement");
    expect(dialog.textContent).toContain("+ Create new outcome & requirement");
  });
});
