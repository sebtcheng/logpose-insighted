// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkItem } from "@myapp/shared";

const auth = { id: "u1", role: "pm" as "pm" | "team_member", fullName: "Paula Manager" };

vi.mock("../api/client", () => ({
  api: { patch: vi.fn(), post: vi.fn(), delete: vi.fn(), get: vi.fn(), put: vi.fn() },
  errorMessage: (e: unknown) => String(e),
  ApiClientError: class extends Error {
    code: string;
    details: unknown;
    constructor(message: string, code = "error", details?: unknown) {
      super(message);
      this.code = code;
      this.details = details;
    }
  },
}));
vi.mock("../auth", () => ({
  useIsPm: () => auth.role === "pm",
  useAuth: () => auth,
}));

import { api } from "../api/client";
import { TaskDetailModal } from "./TaskDetailModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const makeItem = (over: Partial<WorkItem> = {}): WorkItem => ({
  id: "task-1",
  sourceModule: "kano",
  itemKind: "step",
  title: "Ship approved task",
  parentTitle: null,
  parentId: null,
  projectId: "p1",
  subprojectId: null,
  assigneeId: "u1",
  assigneeName: "Klein",
  dueDate: "2026-12-20",
  isCompleted: false,
  completedAt: null,
  scheduleStatus: "ongoing_on_time",
  pmApproval: "APPROVED",
  ...over,
});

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
  auth.id = "u1";
  auth.role = "pm";
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url === "/projects") {
      return Promise.resolve({
        items: [
          { id: "p1", name: "Infra", code: "INF", archivedAt: null },
          { id: "p2", name: "Portal", code: "PRT", archivedAt: null },
        ],
      });
    }
    return Promise.resolve({ items: [] });
  });
  vi.mocked(api.patch).mockResolvedValue({});
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  vi.clearAllMocks();
});

const flush = async () => {
  for (let i = 0; i < 4; i++)
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};

async function mountModal(item: WorkItem | null, onClose = vi.fn()) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(
          MantineProvider,
          null,
          createElement(TaskDetailModal, { item, projectName: "Infra", onClose }),
        ),
      ),
    );
  });
  await flush();
  cleanups.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  return { onClose };
}

function completeButton(): HTMLButtonElement | undefined {
  const dialog = document.querySelector("[role='dialog']");
  return [...(dialog?.querySelectorAll("button") ?? [])].find((b) =>
    ["Mark as completed", "Mark as incomplete"].includes(b.textContent?.trim() ?? ""),
  );
}

describe("TaskDetailModal completion gating", () => {
  it("enables Mark as completed for APPROVED tasks for both PM and assignee/team_member", async () => {
    await mountModal(makeItem({ sourceModule: "kano", pmApproval: "APPROVED" }));
    expect(completeButton()?.disabled).toBe(false);

    auth.role = "team_member";
    auth.id = "u1";
    await mountModal(
      makeItem({
        sourceModule: "project",
        itemKind: "activity",
        assigneeId: "u1",
        pmApproval: "APPROVED",
      }),
    );
    const buttons = [...document.querySelectorAll("[role='dialog'] button")].filter((b) =>
      ["Mark as completed", "Mark as incomplete"].includes(b.textContent?.trim() ?? ""),
    ) as HTMLButtonElement[];
    expect(buttons[buttons.length - 1]?.disabled).toBe(false);
  });

  it("keeps Mark as completed disabled when pmApproval is PENDING", async () => {
    await mountModal(makeItem({ pmApproval: "PENDING" }));
    expect(completeButton()?.disabled).toBe(true);
  });

  it("completes an untagged Kano spec and updates Completion state immediately", async () => {
    await mountModal(makeItem({ sourceModule: "kano", parentId: null, pmApproval: "APPROVED" }));
    const btn = completeButton();
    expect(btn?.textContent?.trim()).toBe("Mark as completed");
    expect(document.querySelector("[role='dialog']")?.textContent).toContain("Incomplete");

    await act(() => {
      btn!.click();
      return Promise.resolve();
    });
    await flush();

    expect(api.patch).toHaveBeenCalledWith("/kano/specs/task-1", { isCompleted: true });
    expect(completeButton()?.textContent?.trim()).toBe("Mark as incomplete");
    expect(document.querySelector("[role='dialog']")?.textContent).toContain("Completed");
  });

  it("completes an APPROVED project activity via PATCH /activities/:id for its assignee", async () => {
    auth.role = "team_member";
    auth.id = "u1";
    vi.mocked(api.patch).mockResolvedValue({
      activity: { id: "act-1", status: "done" },
      warnings: [],
    });

    await mountModal(
      makeItem({
        id: "act-1",
        sourceModule: "project",
        itemKind: "activity",
        assigneeId: "u1",
        pmApproval: "APPROVED",
      }),
    );

    const btn = completeButton();
    expect(btn?.disabled).toBe(false);
    await act(() => {
      btn!.click();
      return Promise.resolve();
    });
    await flush();

    expect(api.patch).toHaveBeenCalledWith("/activities/act-1", { status: "done" });
    expect(completeButton()?.textContent?.trim()).toBe("Mark as incomplete");
  });

  it("renders an enabled Project selector for existing tasks and submits projectId changes", async () => {
    await mountModal(makeItem({ sourceModule: "kano", projectId: "p1" }));
    const projectInput = document.querySelector<HTMLInputElement>('input[aria-label="Project"]');
    expect(projectInput).toBeTruthy();
    expect(projectInput!.disabled).toBe(false);

    await act(async () => {
      projectInput!.click();
      await Promise.resolve();
    });
    await flush();

    const portalOption = [...document.querySelectorAll('[role="option"]')].find(
      (o) => o.textContent?.trim() === "Portal",
    ) as HTMLElement;
    expect(portalOption).toBeTruthy();
    await act(async () => {
      portalOption.click();
      await Promise.resolve();
    });
    await flush();

    expect(api.patch).toHaveBeenCalledWith("/kano/specs/task-1", { projectId: "p2" });
  });
});
