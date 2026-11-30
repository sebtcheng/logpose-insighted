import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MIN_SOLUTIONS_PER_TARGET,
  type OpportunityDto,
  type OutcomeDto,
  type SolutionDto,
} from "@myapp/shared";
import {
  useCreateOpportunity,
  useCreateOutcome,
  useCreateProjectSolution,
  useCreateSolution,
  useCurrentProject,
  useDeleteOpportunity,
  useDeleteOutcome,
  useDeleteSolution,
  useOstTree,
  useProjects,
  useUpdateOpportunity,
  useUpdateOutcome,
  useUpdateSolution,
  useUsers,
} from "../api/hooks";
import { useIsPm } from "../auth";
import { QuickModal, type QuickField } from "../components/QuickModal";
import { SolutionModal } from "../components/SolutionModal";
import { SolutionCheck } from "../components/SolutionCheck";
import { OstActionBar } from "../components/OstActionBar";
import { OstTable, ostOpportunityTagGroups } from "../components/OstTable";
import type { OstCtx, OstDialog } from "../components/ostTypes";
import { PageHeader, QueryState, fmtDate, toast } from "../components/ui";
import { RequirementModal, stepsToDrafts } from "../components/RequirementModal";
import { ViewModeToggle } from "../components/ViewModeToggle";
import { useViewMode } from "../lib/viewMode";
import { outcomeSolutions, solutionProgress } from "../lib/ostOptimistic";
import { formToSolutionInput, solutionToForm } from "../lib/ostSolutionForm";
import { CompletionMeter } from "../components/CompletionMeter";
import { SideModal } from "../components/SideModal";
import { SprintSelect } from "../components/SprintSelect";
import { InlineTagPicker } from "../components/InlineTagPicker";
import { UNTAGGED_FILTER } from "../lib/flatModuleTables";

type Dialog = OstDialog;

export type { OstCtx };

/** A solution is the action under a requirement (or standalone/untagged): tick it when done. */
function SolutionRow({ s, ctx }: { s: SolutionDto; ctx: OstCtx }) {
  const remove = useDeleteSolution();
  const update = useUpdateSolution();
  // Add and edit are open to team members (the server scopes them to their projects); deleting, ticking
  // (validating) and converting stay with the PM.
  const canEdit = !ctx.readOnly;
  const pmOnly = ctx.isPm && !ctx.readOnly;
  const hasOppChoices =
    canEdit &&
    ctx.tree.outcomes.some(
      (out) =>
        out.projectId === s.projectId &&
        ctx.tree.opportunities.some((opp) => opp.outcomeId === out.id),
    );
  const currentOppTitle = s.opportunityId
    ? (ctx.tree.opportunities.find((o) => o.id === s.opportunityId)?.title ?? null)
    : null;
  const chipLabel = currentOppTitle
    ? currentOppTitle.length > 22
      ? `${currentOppTitle.slice(0, 22)}…`
      : currentOppTitle
    : null;
  return (
    <div
      className="ost-solution"
      style={{ paddingLeft: s.opportunityId ? "var(--mantine-spacing-md)" : undefined }}
    >
      <Group justify="space-between" wrap="wrap" py={4} align="flex-start" gap="xs">
        <div style={{ minWidth: 0, flex: 1 }}>
          <SolutionCheck solution={s} editable={canEdit} />
          {s.ownerName || s.targetDate ? (
            <Text size="xs" c="dimmed" ml={26}>
              {[
                s.ownerName ? `Owner ${s.ownerName}` : null,
                s.targetDate ? (s.sprintLabel ?? `due ${fmtDate(s.targetDate)}`) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
        </div>
        {hasOppChoices ? (
          <InlineTagPicker
            value={s.opportunityId}
            displayLabel={chipLabel}
            placeholder="Tag requirement"
            ariaLabel={`Tag requirement for ${s.title}`}
            width={200}
            disabled={update.isPending}
            getOptions={() => ostOpportunityTagGroups(ctx.tree, s.projectId)}
            onChange={(nextOpp) =>
              update.mutate(
                { id: s.id, patch: { opportunityId: nextOpp } },
                { onError: (e) => toast.error(e.message) },
              )
            }
          />
        ) : null}
        {canEdit ? (
          <OstActionBar
            scope={s.code}
            workflow={
              s.convertedStoryId || !pmOnly
                ? []
                : [
                    {
                      label: "Convert to story",
                      onClick: () => ctx.openSolution(s.id),
                      hint: "Turn this solution into a user story",
                    },
                  ]
            }
            onEdit={() =>
              ctx.setDialog({ kind: "solution", opportunityId: s.opportunityId, existing: s })
            }
            onDelete={
              ctx.readOnly
                ? undefined
                : () => {
                    if (window.confirm(`Delete ${s.code}?`)) {
                      remove.mutate(s.id, { onError: (e) => toast.error(e.message) });
                    }
                  }
            }
          />
        ) : null}
      </Group>
    </div>
  );
}

function OpportunityNode({ o, ctx }: { o: OpportunityDto; ctx: OstCtx }) {
  const update = useUpdateOpportunity();
  const remove = useDeleteOpportunity();
  const solutions = ctx.tree.solutions.filter((s) => s.opportunityId === o.id);
  const thin = o.isTargeted && solutions.length < MIN_SOLUTIONS_PER_TARGET;
  // Add and edit are open to team members (the server scopes them to their projects); deleting, ticking
  // (validating) and converting stay with the PM.
  const canEdit = !ctx.readOnly;
  return (
    <Card withBorder p="sm" mb="xs">
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <div style={{ flex: 1, minWidth: 220 }}>
          <Group gap={6}>
            <Text fw={600}>{o.title}</Text>
            {o.isTargeted ? <Badge>Targeted</Badge> : null}
          </Group>
        </div>
        {canEdit ? (
          <OstActionBar
            scope="requirement"
            create={[
              {
                label: "Add solution",
                onClick: () => ctx.setDialog({ kind: "solution", opportunityId: o.id }),
              },
            ]}
            workflow={
              o.isTargeted
                ? []
                : [
                    {
                      label: "Target this",
                      hint: "Mark as the requirement to solve now",
                      onClick: () =>
                        update.mutate(
                          { id: o.id, patch: { isTargeted: true } },
                          { onError: (e) => toast.error(e.message) },
                        ),
                    },
                  ]
            }
            onEdit={() =>
              ctx.setDialog({ kind: "opportunity", outcomeId: o.outcomeId, existing: o })
            }
            onDelete={
              ctx.readOnly
                ? undefined
                : () => {
                    if (window.confirm(`Delete "${o.title}" with its solutions?`)) {
                      remove.mutate(o.id, { onError: (e) => toast.error(e.message) });
                    }
                  }
            }
          />
        ) : null}
      </Group>
      {thin ? (
        <Alert color="sun" mt="xs" p="xs">
          This is the targeted requirement but has {solutions.length} of {MIN_SOLUTIONS_PER_TARGET}{" "}
          solutions. Compare at least {MIN_SOLUTIONS_PER_TARGET} different ideas before committing.
        </Alert>
      ) : null}
      <Text size="xs" fw={700} tt="uppercase" c="dimmed" mt="xs">
        Solutions (actions)
      </Text>
      {solutions.length === 0 ? (
        <Text size="sm" c="dimmed">
          No solutions yet.
        </Text>
      ) : (
        solutions.map((s) => <SolutionRow key={s.id} s={s} ctx={ctx} />)
      )}
    </Card>
  );
}

/** The outcome, stated once: it is the side modal's header, with its own Edit and Delete. */
function OutcomeHeader({
  outcome,
  ctx,
  onDeleted,
}: {
  outcome: OutcomeDto;
  ctx: OstCtx;
  onDeleted: () => void;
}) {
  const remove = useDeleteOutcome();
  // Add and edit are open to team members (the server scopes them to their projects); deleting, ticking
  // (validating) and converting stay with the PM.
  const canEdit = !ctx.readOnly;
  return (
    <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
      <div style={{ minWidth: 0 }}>
        <Text size="xs" fw={700} tt="uppercase" c="dimmed">
          Outcome, {outcome.projectName}
        </Text>
        <Text fz={18} fw={700}>
          {outcome.title}
        </Text>
      </div>
      {canEdit ? (
        <OstActionBar
          scope="outcome"
          onEdit={() => ctx.setDialog({ kind: "outcome", existing: outcome })}
          onDelete={
            ctx.readOnly
              ? undefined
              : () => {
                  if (window.confirm(`Delete this outcome and everything under it?`)) {
                    remove.mutate(outcome.id, {
                      onSuccess: onDeleted,
                      onError: (e) => toast.error(e.message),
                    });
                  }
                }
          }
        />
      ) : null}
    </Group>
  );
}

/** Body of the side modal: requirements for this outcome, each with its solutions as the actions. */
function OutcomeDetail({ outcome, ctx }: { outcome: OutcomeDto; ctx: OstCtx }) {
  const opportunities = ctx.tree.opportunities.filter((o) => o.outcomeId === outcome.id);
  // Add and edit are open to team members (the server scopes them to their projects); deleting, ticking
  // (validating) and converting stay with the PM.
  const canEdit = !ctx.readOnly;

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center">
        <Text size="xs" fw={700} tt="uppercase" c="dimmed">
          Requirements
        </Text>
        {canEdit ? (
          <Button
            size="compact-xs"
            variant="light"
            onClick={() => ctx.setDialog({ kind: "opportunity", outcomeId: outcome.id })}
          >
            Add requirements
          </Button>
        ) : null}
      </Group>
      {opportunities.length === 0 ? (
        <Text size="sm" c="dimmed">
          No requirements yet. Add the requirements to make this outcome a reality.
        </Text>
      ) : (
        opportunities.map((o) => <OpportunityNode key={o.id} o={o} ctx={ctx} />)
      )}
    </Stack>
  );
}

/** Compact grid card; opens the requirements and their solution actions in a slide-over. */
export function OutcomeCard({ outcome, ctx }: { outcome: OutcomeDto; ctx: OstCtx }) {
  const [opened, setOpened] = useState(false);
  const { done, total } = solutionProgress(outcomeSolutions(ctx.tree, outcome.id));
  return (
    <>
      <Card withBorder p="md" h="100%">
        <UnstyledButton
          w="100%"
          onClick={() => setOpened(true)}
          aria-label={`View steps for ${outcome.title}`}
        >
          <Text size="xs" fw={700} tt="uppercase" c="dimmed">
            Outcome, {outcome.projectName}
          </Text>
          <Text fz={16} fw={700} lineClamp={2}>
            {outcome.title}
          </Text>
          <div style={{ marginTop: "var(--mantine-spacing-sm)" }}>
            <CompletionMeter done={done} total={total} />
          </div>
          <Text size="xs" c="dimmed" mt={6}>
            View steps
          </Text>
        </UnstyledButton>
      </Card>
      <SideModal
        opened={opened}
        onClose={() => setOpened(false)}
        title={<OutcomeHeader outcome={outcome} ctx={ctx} onDeleted={() => setOpened(false)} />}
        size="lg"
      >
        <OutcomeDetail outcome={outcome} ctx={ctx} />
      </SideModal>
    </>
  );
}

function QuickOstSolutionBar({
  projectId,
  tree,
  disabled,
}: {
  projectId: string | undefined;
  tree: OstCtx["tree"] | undefined;
  disabled: boolean;
}) {
  const projects = useProjects();
  const users = useUsers();
  const createProjectSol = useCreateProjectSolution();
  const [title, setTitle] = useState("");
  const [pickedProjectId, setPickedProjectId] = useState<string | null>(null);
  const [opportunityId, setOpportunityId] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [sprintKey, setSprintKey] = useState("");

  const projectOptions = useMemo(
    () =>
      (projects.data ?? [])
        .filter((p) => !p.archivedAt)
        .map((p) => ({ value: p.id, label: p.name })),
    [projects.data],
  );
  const activeProjectId =
    (pickedProjectId && projectOptions.some((p) => p.value === pickedProjectId)
      ? pickedProjectId
      : null) ??
    projectId ??
    projectOptions[0]?.value ??
    null;

  const tagGroups = useMemo(
    () => (tree && activeProjectId ? ostOpportunityTagGroups(tree, activeProjectId) : []),
    [tree, activeProjectId],
  );
  const staffOptions = useMemo(
    () =>
      (users.data ?? []).filter((u) => u.isActive).map((u) => ({ value: u.id, label: u.fullName })),
    [users.data],
  );

  if (disabled || !activeProjectId) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    createProjectSol.mutate(
      {
        projectId: activeProjectId,
        input: {
          title: trimmed,
          opportunityId: opportunityId || null,
          ownerId: ownerId || null,
          sprintKey: sprintKey || null,
        },
      },
      {
        onSuccess: () => {
          setTitle("");
          setOpportunityId(null);
          setOwnerId(null);
          setSprintKey("");
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Card withBorder p="sm" mb="md">
      <form onSubmit={submit}>
        <Group gap="xs" align="flex-end" wrap="wrap">
          <TextInput
            aria-label="Quick-add solution"
            placeholder="Quick-add a solution..."
            style={{ flex: 1, minWidth: 220 }}
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <Select
            aria-label="Quick-add project"
            placeholder="Project"
            allowDeselect={false}
            searchable
            w={180}
            data={projectOptions}
            value={activeProjectId}
            onChange={(nextPid) => {
              setPickedProjectId(nextPid);
              setOpportunityId(null);
            }}
          />
          <Select
            aria-label="Tag requirement (optional)"
            placeholder="Tag requirement (optional)"
            clearable
            searchable
            w={210}
            data={tagGroups}
            value={opportunityId}
            onChange={setOpportunityId}
          />
          <Select
            aria-label="Owner (optional)"
            placeholder="Owner"
            clearable
            searchable
            w={165}
            data={staffOptions}
            value={ownerId}
            onChange={setOwnerId}
          />
          <SprintSelect
            aria-label="Sprint (optional)"
            width={220}
            value={sprintKey}
            onChange={setSprintKey}
          />
          <Button type="submit" loading={createProjectSol.isPending} disabled={!title.trim()}>
            Add solution
          </Button>
        </Group>
      </form>
    </Card>
  );
}

export function OstPage() {
  const isPm = useIsPm();
  const [viewMode, setViewMode] = useViewMode("table");
  const [params, setParams] = useSearchParams();
  // PMs see every project's outcomes by default; others see one project at a time.
  const scope = params.get("project") ?? (isPm ? "all" : null);
  const isAll = scope === "all";
  const { project } = useCurrentProject(isAll ? null : scope);
  const setScope = (v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set("project", v);
    else next.delete("project");
    setParams(next, { replace: true });
  };
  const users = useUsers();
  const projects = useProjects();
  const query = useOstTree(isAll ? "all" : project?.id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [outcomeFilter, setOutcomeFilter] = useState<string | null>(null);
  const [opportunityFilter, setOpportunityFilter] = useState<string | null>(null);
  const readOnly = !project || !!project.archivedAt;

  const projectsById = useMemo(
    () => new Map((projects.data ?? []).map((p) => [p.id, { name: p.name, code: p.code }])),
    [projects.data],
  );
  const outcomeFilterOptions = useMemo(
    () => (query.data?.outcomes ?? []).map((o) => ({ value: o.id, label: o.title })),
    [query.data?.outcomes],
  );
  const opportunityFilterOptions = useMemo(() => {
    const groups = query.data ? ostOpportunityTagGroups(query.data, undefined) : [];
    const filteredGroups = outcomeFilter
      ? groups.filter((g) => {
          const out = query.data?.outcomes.find((o) => o.id === outcomeFilter);
          return out ? g.group === out.title : false;
        })
      : groups;
    return [
      { value: UNTAGGED_FILTER, label: "Untagged" },
      ...filteredGroups.flatMap((g) =>
        g.items.map((item) => ({ value: item.value, label: `${item.label} (${g.group})` })),
      ),
    ];
  }, [query.data, outcomeFilter]);

  const createOutcome = useCreateOutcome(project?.id ?? "");
  const updateOutcome = useUpdateOutcome();
  const createOpp = useCreateOpportunity();
  const updateOpp = useUpdateOpportunity();
  const createSol = useCreateSolution();
  const createProjectSol = useCreateProjectSolution();
  const updateSol = useUpdateSolution();
  const close = () => setDialog(null);
  const done = { onSuccess: close, onError: (e: Error) => toast.error(e.message) };

  const projectOptions = (projects.data ?? [])
    .filter((p) => !p.archivedAt)
    .map((p) => ({ value: p.id, label: p.name }));
  const outcomeFields: QuickField[] = [
    { key: "title", label: "Business outcome", required: true },
    { key: "description", label: "Description", kind: "textarea" },
    // An outcome stays in the project it was created in, so the choice only applies when adding.
    ...(dialog?.kind === "outcome" && dialog.existing
      ? []
      : [{ key: "projectId", label: "Project", kind: "select" as const, options: projectOptions }]),
  ];
  const solFields: QuickField[] = [
    { key: "title", label: "Potential solution", required: true },
    { key: "sprintKey", label: "Sprint", kind: "sprint" },
    {
      key: "ownerId",
      label: "Owner",
      kind: "select",
      options: (users.data ?? [])
        .filter((u) => u.isActive)
        .map((u) => ({ value: u.id, label: u.fullName })),
    },
  ];

  return (
    <>
      <PageHeader
        variant="ost"
        title="Opportunity Solution Tree (OST)"
        subtitle="Start from an outcome, map the requirements, and compare the solutions you could take as actions."
        actions={
          !readOnly ? (
            <Button onClick={() => setDialog({ kind: "outcome" })}>Add outcome</Button>
          ) : null
        }
      />
      <Group mb="md" align="flex-end" wrap="wrap">
        <Select
          label="Project"
          allowDeselect={false}
          w={200}
          data={[...(isPm ? [{ value: "all", label: "All projects" }] : []), ...projectOptions]}
          value={isAll ? "all" : (project?.id ?? null)}
          onChange={(v) => {
            setScope(v);
            setOutcomeFilter(null);
            setOpportunityFilter(null);
          }}
        />
        {viewMode === "table" ? (
          <>
            <Select
              label="Outcome"
              aria-label="Filter by outcome"
              clearable
              searchable
              placeholder="All outcomes"
              w={220}
              data={outcomeFilterOptions}
              value={outcomeFilter}
              onChange={(v) => {
                setOutcomeFilter(v);
                setOpportunityFilter(null);
              }}
            />
            <Select
              label="Requirement"
              aria-label="Filter by requirement"
              clearable
              searchable
              placeholder="All requirements"
              w={240}
              data={opportunityFilterOptions}
              value={opportunityFilter}
              onChange={setOpportunityFilter}
            />
          </>
        ) : null}
        <div style={{ marginInlineStart: "auto" }}>
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      </Group>
      <QuickOstSolutionBar
        key={isAll ? "all" : (project?.id ?? "none")}
        projectId={project?.id}
        tree={query.data}
        disabled={readOnly}
      />
      <QueryState
        query={query}
        isEmpty={(d) => d.outcomes.length === 0 && d.solutions.length === 0}
        empty={"No outcomes yet. Add the business outcome you want to move."}
      >
        {(tree) => {
          const ctx: OstCtx = { tree, isPm, readOnly, setDialog, openSolution: setOpenId };
          const open = tree.solutions.find((s) => s.id === openId);
          const untaggedSolutions = tree.solutions.filter((s) => s.opportunityId === null);
          return (
            <Stack>
              {viewMode === "table" ? (
                <OstTable
                  ctx={ctx}
                  opportunityFilter={opportunityFilter}
                  outcomeFilter={outcomeFilter}
                  projectsById={projectsById}
                />
              ) : (
                <>
                  {untaggedSolutions.length > 0 ? (
                    <Card withBorder p="md">
                      <Group justify="space-between" mb="xs">
                        <Text size="sm" fw={600}>
                          Untagged solutions
                        </Text>
                        <Badge size="xs" variant="light">
                          {untaggedSolutions.length}
                        </Badge>
                      </Group>
                      <Stack gap="xs">
                        {untaggedSolutions.map((s) => (
                          <SolutionRow key={s.id} s={s} ctx={ctx} />
                        ))}
                      </Stack>
                    </Card>
                  ) : null}
                  {tree.outcomes.length > 0 ? (
                    <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
                      {tree.outcomes.map((o) => (
                        <OutcomeCard key={o.id} outcome={o} ctx={ctx} />
                      ))}
                    </SimpleGrid>
                  ) : null}
                </>
              )}
              {open ? (
                <SolutionModal
                  solution={open}
                  isPm={isPm}
                  readOnly={readOnly}
                  onClose={() => setOpenId(null)}
                />
              ) : null}
            </Stack>
          );
        }}
      </QueryState>

      {dialog?.kind === "outcome" ? (
        <QuickModal
          opened
          title={dialog.existing ? "Edit outcome" : "Add outcome"}
          fields={outcomeFields}
          pending={createOutcome.isPending || updateOutcome.isPending}
          initial={
            dialog.existing
              ? {
                  title: dialog.existing.title,
                  description: dialog.existing.description ?? "",
                }
              : { projectId: project?.id ?? "" }
          }
          onClose={close}
          onSubmit={(v) => {
            const input = {
              title: v.title ?? "",
              description: v.description || null,
            };
            if (dialog.existing)
              updateOutcome.mutate({ id: dialog.existing.id, patch: input }, done);
            else
              createOutcome.mutate(
                { ...input, projectId: v.projectId || undefined },
                {
                  ...done,
                  // Show the project the outcome landed in, otherwise it looks like nothing happened.
                  onSuccess: () => {
                    if (!isAll && v.projectId) setScope(v.projectId);
                    close();
                  },
                },
              );
          }}
        />
      ) : null}
      {dialog?.kind === "opportunity" ? (
        <RequirementModal
          title={dialog.existing ? "Edit requirement" : "Add requirements"}
          initialTitle={dialog.existing?.title}
          initialSteps={
            dialog.existing
              ? stepsToDrafts(
                  query.data?.solutions.filter((s) => s.opportunityId === dialog.existing?.id) ??
                    [],
                )
              : []
          }
          staffOptions={(users.data ?? [])
            .filter((u) => u.isActive)
            .map((u) => ({ value: u.id, label: u.fullName }))}
          pending={createOpp.isPending || updateOpp.isPending}
          onClose={close}
          onSubmit={(input) => {
            if (dialog.existing) updateOpp.mutate({ id: dialog.existing.id, patch: input }, done);
            else createOpp.mutate({ outcomeId: dialog.outcomeId, input }, done);
          }}
        />
      ) : null}
      {dialog?.kind === "solution" ? (
        <QuickModal
          opened
          title={dialog.existing ? "Edit solution" : "Add solution"}
          fields={solFields}
          pending={createSol.isPending || createProjectSol.isPending || updateSol.isPending}
          initial={dialog.existing ? solutionToForm(dialog.existing) : undefined}
          onClose={close}
          onSubmit={(v) => {
            // The form shows a Sprint field, so the body must carry it (it was silently dropped before).
            const input = formToSolutionInput(v);
            if (dialog.existing) updateSol.mutate({ id: dialog.existing.id, patch: input }, done);
            else if (dialog.opportunityId)
              createSol.mutate({ opportunityId: dialog.opportunityId, input }, done);
            else if (project) createProjectSol.mutate({ projectId: project.id, input }, done);
          }}
        />
      ) : null}
    </>
  );
}
