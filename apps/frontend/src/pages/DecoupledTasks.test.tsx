// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { listSprintOptions } from "@myapp/shared";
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
  post.mockResolvedValue({});
  patch.mockResolvedValue({});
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

function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Decoupled quick-input task bars and untagged views", () => {
  it("RaidPage quick-adds a standalone mitigating action and displays untagged actions", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects") return Promise.resolve({ items: [{ id: "p1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/raid")) {
        return Promise.resolve({
          items: [],
          untaggedActions: [
            {
              id: "a1",
              projectId: "p1",
              createdById: "pm1",
              raidItemId: null,
              description: "Standalone mitigation",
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
    expect(el.querySelector("table")).not.toBeNull();
    expect(el.textContent).toContain("Standalone mitigation");

    const input = el.querySelector<HTMLInputElement>('[aria-label="Quick-add mitigating action"]')!;
    const form = input.closest("form")!;
    act(() => {
      setInputValue(input, "Check backup plan");
    });
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(post).toHaveBeenCalledWith("/projects/p1/raid/mitigating-actions", {
      description: "Check backup plan",
      responsibleId: null,
      sprintKey: null,
    });
  });

  it("KanoPage quick-adds a standalone spec and displays untagged specs", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects") return Promise.resolve({ items: [{ id: "p1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/kano")) {
        return Promise.resolve({
          items: [],
          untaggedSpecs: [
            {
              id: "s1",
              projectId: "p1",
              createdById: "pm1",
              kanoRequestId: null,
              label: "Standalone Kano spec",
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
    expect(el.querySelector("table")).not.toBeNull();
    expect(el.textContent).toContain("Standalone Kano spec");

    const input = el.querySelector<HTMLInputElement>('[aria-label="Quick-add revision spec"]')!;
    const form = input.closest("form")!;
    act(() => {
      setInputValue(input, "Add export filter");
    });
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(post).toHaveBeenCalledWith("/projects/p1/kano/specs", {
      label: "Add export filter",
      responsibleId: null,
      sprintKey: null,
    });
  });

  it("OstPage quick-adds a standalone solution and renders untagged solutions even with zero outcomes", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects") return Promise.resolve({ items: [{ id: "p1", name: "Alpha" }] });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/ost")) {
        return Promise.resolve({
          outcomes: [],
          opportunities: [],
          solutions: [
            {
              id: "sol1",
              projectId: "p1",
              opportunityId: null,
              code: "OST-01",
              title: "Standalone OST solution",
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
    expect(el.querySelector("table")).not.toBeNull();
    expect(el.textContent).toContain("Standalone OST solution");

    const input = el.querySelector<HTMLInputElement>('[aria-label="Quick-add solution"]')!;
    const form = input.closest("form")!;
    act(() => {
      setInputValue(input, "Try guided tour");
    });
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(post).toHaveBeenCalledWith("/projects/p1/ost/solutions", {
      title: "Try guided tour",
      ownerId: null,
      sprintKey: null,
    });
  });

  it("defaults RaidPage and OstPage to table view and lets users switch to cards", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects") return Promise.resolve({ items: [{ id: "p1", name: "Alpha" }] });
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
              description: "Vendor risk",
              impact: 2,
              likelihood: 2,
              severityScore: 4,
              mitigatingActions: [],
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
          untaggedActions: [],
        });
      }
      if (url.includes("/ost")) {
        return Promise.resolve({
          outcomes: [
            {
              id: "o1",
              projectId: "p1",
              projectName: "Alpha",
              title: "Improve onboarding",
              description: null,
            },
          ],
          opportunities: [],
          solutions: [],
        });
      }
      return Promise.resolve({ items: [] });
    });

    const raidEl = await mount(createElement(RaidPage), "/raid?project=p1");
    expect(
      raidEl.querySelector<HTMLInputElement>('[aria-label="View mode"] input:checked')?.value,
    ).toBe("table");
    expect(raidEl.querySelector("table")).not.toBeNull();
    act(() => {
      raidEl
        .querySelector<HTMLInputElement>('[aria-label="View mode"] input[value="card"]')
        ?.click();
    });
    await flush();
    expect(
      raidEl.querySelector<HTMLInputElement>('[aria-label="View mode"] input:checked')?.value,
    ).toBe("card");
    expect(raidEl.querySelector("table")).toBeNull();

    const ostEl = await mount(createElement(OstPage), "/ost?project=p1");
    expect(
      ostEl.querySelector<HTMLInputElement>('[aria-label="View mode"] input:checked')?.value,
    ).toBe("table");
    expect(ostEl.querySelector("table")).not.toBeNull();
    act(() => {
      ostEl
        .querySelector<HTMLInputElement>('[aria-label="View mode"] input[value="card"]')
        ?.click();
    });
    await flush();
    expect(
      ostEl.querySelector<HTMLInputElement>('[aria-label="View mode"] input:checked')?.value,
    ).toBe("card");
    expect(ostEl.querySelector("table")).toBeNull();
  });

  it("lets the user pick a target project directly inside the quick-add bar", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/projects")
        return Promise.resolve({
          items: [
            { id: "p1", name: "Alpha" },
            { id: "p2", name: "Beta" },
          ],
        });
      if (url === "/users") return Promise.resolve({ items: [] });
      if (url.includes("/raid")) return Promise.resolve({ items: [], untaggedActions: [] });
      return Promise.resolve({ items: [] });
    });

    const el = await mount(createElement(RaidPage), "/raid?project=all");
    const projectInput = el.querySelector<HTMLInputElement>('[aria-label="Quick-add project"]')!;
    expect(projectInput).not.toBeNull();
    act(() => {
      projectInput.click();
    });
    await flush();
    const betaOption = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.trim() === "Beta",
    ) as HTMLElement | undefined;
    expect(betaOption).toBeDefined();
    act(() => {
      betaOption!.click();
    });
    await flush();

    const descInput = el.querySelector<HTMLInputElement>(
      '[aria-label="Quick-add mitigating action"]',
    )!;
    const form = descInput.closest("form")!;
    act(() => {
      setInputValue(descInput, "Task for Beta");
    });
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();

    expect(post).toHaveBeenCalledWith("/projects/p2/raid/mitigating-actions", {
      description: "Task for Beta",
      responsibleId: null,
      sprintKey: null,
    });
  });

  it.each([
    ["RAID", RaidPage, "raid", "mitigating action", "Responsible", "description"],
    ["KANO", KanoPage, "kano", "revision spec", "Responsible", "label"],
    ["OST", OstPage, "ost", "solution", "Owner", "title"],
  ] as const)(
    "%s quick-add keeps project, person and sprint between adds and has no tag dropdown",
    async (_name, Page, route, noun, person, textField) => {
      get.mockImplementation((url: string) => {
        if (url === "/projects")
          return Promise.resolve({
            items: [
              { id: "p1", name: "Alpha" },
              { id: "p2", name: "Beta" },
            ],
          });
        if (url === "/users")
          return Promise.resolve({ items: [{ id: "u1", fullName: "Una User", isActive: true }] });
        if (url.includes("/ost"))
          return Promise.resolve({ outcomes: [], opportunities: [], solutions: [] });
        return Promise.resolve({ items: [] });
      });
      const el = await mount(createElement(Page), `/${route}?project=all`);
      const field = (label: string) =>
        el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
      const pick = async (label: string, option: (text: string) => boolean) => {
        act(() => field(label).click());
        await flush();
        const listId = field(label).getAttribute("aria-controls");
        const match = [
          ...document.querySelectorAll<HTMLElement>(`[id="${listId}"] [role="option"]`),
        ].find((o) => option(o.textContent ?? ""));
        act(() => match!.click());
        await flush();
      };
      const sprint = listSprintOptions()[1]!;
      await pick("Quick-add project", (t) => t === "Beta");
      await pick(`${person} (optional)`, (t) => t === "Una User");
      await pick("Sprint (optional)", (t) => t.includes(`Sprint ${sprint.number} `));
      expect(el.querySelector('[aria-label^="Tag "][aria-label$="(optional)"]')).toBeNull();

      const input = field(`Quick-add ${noun}`);
      const submit = () =>
        act(() => {
          input
            .closest("form")!
            .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        });

      act(() => setInputValue(input, "   "));
      submit();
      await flush();
      expect(post).not.toHaveBeenCalled();

      // A second submit while the first is still saving is ignored.
      let finish: (value: unknown) => void = () => undefined;
      post.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
      act(() => setInputValue(input, "First"));
      submit();
      await flush();
      submit();
      await flush();
      expect(post).toHaveBeenCalledTimes(1);
      await act(() => Promise.resolve(finish({})));
      await flush();
      expect(input.value).toBe("");

      act(() => setInputValue(input, "Second"));
      submit();
      await flush();
      expect(post).toHaveBeenCalledTimes(2);
      expect(post.mock.calls[1]).toEqual([
        expect.stringContaining("/projects/p2/"),
        {
          [textField]: "Second",
          [person === "Owner" ? "ownerId" : "responsibleId"]: "u1",
          sprintKey: sprint.key,
        },
      ]);
    },
  );
});
