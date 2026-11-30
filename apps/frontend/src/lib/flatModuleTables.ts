import {
  KANO_LABELS,
  type KanoDto,
  type KanoSpecDto,
  type OpportunityDto,
  type OstTreeDto,
  type OutcomeDto,
  type RaidItemDto,
  type RaidMitigatingActionDto,
  type SolutionDto,
} from "@myapp/shared";

export const UNTAGGED_FILTER = "__untagged__";

export type ProjectLookup = Map<string, { name: string; code: string }>;

export type TableSortConfig<TKey extends string = string> = {
  key: TKey | null;
  direction: "asc" | "desc";
};

function compareNullable(a: string | null, b: string | null, dir: "asc" | "desc"): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const cmp = a.localeCompare(b);
  return dir === "asc" ? cmp : -cmp;
}

// ---------------------------------------------------------------- Kano flat rows
export type KanoTableSortKey = "task" | "parent" | "project" | "sprint" | "responsible";

export type FlatKanoRow = {
  spec: KanoSpecDto;
  parent: KanoDto | null;
  parentSortKey: string | null;
  projectName: string;
  categoryLabel: string | null;
  stableOrder: number;
};

export function flattenKanoRows(
  items: KanoDto[],
  untaggedSpecs: KanoSpecDto[],
  projectsById?: ProjectLookup,
): FlatKanoRow[] {
  const rows: FlatKanoRow[] = [];
  let idx = 0;
  for (const r of items) {
    for (const s of r.specs) {
      rows.push({
        spec: s,
        parent: r,
        parentSortKey: `${r.code} ${r.revisionRequest}`,
        projectName: r.projectName,
        categoryLabel: r.kanoCategory ? KANO_LABELS[r.kanoCategory] : null,
        stableOrder: idx++,
      });
    }
  }
  for (const s of untaggedSpecs) {
    rows.push({
      spec: s,
      parent: null,
      parentSortKey: null,
      projectName: projectsById?.get(s.projectId)?.name ?? "—",
      categoryLabel: null,
      stableOrder: idx++,
    });
  }
  return rows;
}

function compareDefaultOrder(
  aDone: boolean,
  bDone: boolean,
  aDate: string | null,
  bDate: string | null,
  tie: number,
): number {
  if (aDone !== bDone) return aDone ? 1 : -1;
  const dateCmp = compareNullable(aDate, bDate, "asc");
  if (dateCmp !== 0) return dateCmp;
  return tie;
}

export function filterAndSortKanoRows(
  rows: FlatKanoRow[],
  parentFilter: string | null,
  sort: TableSortConfig<KanoTableSortKey>,
): FlatKanoRow[] {
  const filtered =
    parentFilter === null
      ? rows
      : parentFilter === UNTAGGED_FILTER
        ? rows.filter((r) => r.spec.kanoRequestId === null)
        : rows.filter((r) => r.spec.kanoRequestId === parentFilter);

  if (!sort.key) {
    return [...filtered].sort((a, b) =>
      compareDefaultOrder(
        a.spec.isCompleted,
        b.spec.isCompleted,
        a.spec.targetDate,
        b.spec.targetDate,
        a.spec.sortOrder - b.spec.sortOrder || a.stableOrder - b.stableOrder,
      ),
    );
  }
  const key = sort.key;
  const dir = sort.direction;
  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (key === "task") cmp = compareNullable(a.spec.label, b.spec.label, dir);
    else if (key === "parent") cmp = compareNullable(a.parentSortKey, b.parentSortKey, dir);
    else if (key === "project") cmp = compareNullable(a.projectName, b.projectName, dir);
    else if (key === "sprint") cmp = compareNullable(a.spec.targetDate, b.spec.targetDate, dir);
    else if (key === "responsible")
      cmp = compareNullable(a.spec.responsibleName, b.spec.responsibleName, dir);
    return cmp !== 0 ? cmp : a.spec.sortOrder - b.spec.sortOrder || a.stableOrder - b.stableOrder;
  });
}

// ---------------------------------------------------------------- RAID flat rows
export type RaidTableSortKey = "task" | "parent" | "sprint" | "responsible";

export type FlatRaidRow = {
  action: RaidMitigatingActionDto;
  parent: RaidItemDto | null;
  parentSortKey: string | null;
  projectCode: string;
  projectName: string;
  stableOrder: number;
};

export function flattenRaidRows(
  items: RaidItemDto[],
  untaggedActions: RaidMitigatingActionDto[],
  projectsById?: ProjectLookup,
): FlatRaidRow[] {
  const rows: FlatRaidRow[] = [];
  let idx = 0;
  for (const r of items) {
    for (const a of r.mitigatingActions) {
      rows.push({
        action: a,
        parent: r,
        parentSortKey: `${r.code} ${r.description}`,
        projectCode: r.projectCode,
        projectName: r.projectName,
        stableOrder: idx++,
      });
    }
  }
  for (const a of untaggedActions) {
    const p = projectsById?.get(a.projectId);
    rows.push({
      action: a,
      parent: null,
      parentSortKey: null,
      projectCode: p?.code ?? "—",
      projectName: p?.name ?? "—",
      stableOrder: idx++,
    });
  }
  return rows;
}

export function filterAndSortRaidRows(
  rows: FlatRaidRow[],
  parentFilter: string | null,
  sort: TableSortConfig<RaidTableSortKey>,
): FlatRaidRow[] {
  const filtered =
    parentFilter === null
      ? rows
      : parentFilter === UNTAGGED_FILTER
        ? rows.filter((r) => r.action.raidItemId === null)
        : rows.filter((r) => r.action.raidItemId === parentFilter);

  if (!sort.key) {
    return [...filtered].sort((a, b) =>
      compareDefaultOrder(
        a.action.isCompleted,
        b.action.isCompleted,
        a.action.targetDate,
        b.action.targetDate,
        a.action.sortOrder - b.action.sortOrder || a.stableOrder - b.stableOrder,
      ),
    );
  }
  const key = sort.key;
  const dir = sort.direction;
  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (key === "task") cmp = compareNullable(a.action.description, b.action.description, dir);
    else if (key === "parent") cmp = compareNullable(a.parentSortKey, b.parentSortKey, dir);
    else if (key === "sprint") cmp = compareNullable(a.action.targetDate, b.action.targetDate, dir);
    else if (key === "responsible")
      cmp = compareNullable(a.action.responsibleName, b.action.responsibleName, dir);
    return cmp !== 0
      ? cmp
      : a.action.sortOrder - b.action.sortOrder || a.stableOrder - b.stableOrder;
  });
}

// ---------------------------------------------------------------- OST flat rows
export type OstTableSortKey =
  "solution" | "opportunity" | "outcome" | "project" | "owner" | "sprint";

export type FlatOstRow = {
  solution: SolutionDto;
  opportunity: OpportunityDto | null;
  outcome: OutcomeDto | null;
  opportunityTitle: string | null;
  outcomeTitle: string | null;
  projectName: string;
  stableOrder: number;
};

export function flattenOstRows(tree: OstTreeDto, projectsById?: ProjectLookup): FlatOstRow[] {
  const outcomeById = new Map(tree.outcomes.map((o) => [o.id, o]));
  const oppById = new Map(tree.opportunities.map((o) => [o.id, o]));
  return tree.solutions.map((s, idx) => {
    const opportunity = s.opportunityId ? (oppById.get(s.opportunityId) ?? null) : null;
    const outcome = opportunity ? (outcomeById.get(opportunity.outcomeId) ?? null) : null;
    const projectName = outcome?.projectName ?? projectsById?.get(s.projectId)?.name ?? "—";
    return {
      solution: s,
      opportunity,
      outcome,
      opportunityTitle: opportunity?.title ?? null,
      outcomeTitle: outcome?.title ?? null,
      projectName,
      stableOrder: idx,
    };
  });
}

export function filterAndSortOstRows(
  rows: FlatOstRow[],
  opportunityFilter: string | null,
  outcomeFilter: string | null,
  sort: TableSortConfig<OstTableSortKey>,
): FlatOstRow[] {
  let filtered = rows;
  if (outcomeFilter !== null) {
    filtered = filtered.filter((r) => r.outcome?.id === outcomeFilter);
  }
  if (opportunityFilter !== null) {
    filtered =
      opportunityFilter === UNTAGGED_FILTER
        ? filtered.filter((r) => r.solution.opportunityId === null)
        : filtered.filter((r) => r.solution.opportunityId === opportunityFilter);
  }

  if (!sort.key) {
    return [...filtered].sort((a, b) =>
      compareDefaultOrder(
        a.solution.validationStatus === "validated",
        b.solution.validationStatus === "validated",
        a.solution.targetDate,
        b.solution.targetDate,
        a.stableOrder - b.stableOrder,
      ),
    );
  }
  const key = sort.key;
  const dir = sort.direction;
  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (key === "solution") cmp = compareNullable(a.solution.title, b.solution.title, dir);
    else if (key === "opportunity")
      cmp = compareNullable(a.opportunityTitle, b.opportunityTitle, dir);
    else if (key === "outcome") cmp = compareNullable(a.outcomeTitle, b.outcomeTitle, dir);
    else if (key === "project") cmp = compareNullable(a.projectName, b.projectName, dir);
    else if (key === "owner")
      cmp = compareNullable(a.solution.ownerName, b.solution.ownerName, dir);
    else if (key === "sprint")
      cmp = compareNullable(a.solution.targetDate, b.solution.targetDate, dir);
    return cmp !== 0
      ? cmp
      : a.solution.code.localeCompare(b.solution.code) || a.stableOrder - b.stableOrder;
  });
}
