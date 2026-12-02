import {
  Badge,
  Button,
  Divider,
  Group,
  Select,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useMemo, useState } from "react";
import { VALIDATION_LABELS, type OstTreeDto } from "@myapp/shared";
import {
  useCreateOpportunity,
  useCreateOutcome,
  useDeleteSolution,
  useProjects,
  useUpdateSolution,
  useUsers,
} from "../api/hooks";
import {
  filterAndSortOstRows,
  flattenOstRows,
  type FlatOstRow,
  type OstTableSortKey,
  type ProjectLookup,
} from "../lib/flatModuleTables";
import { ColumnHeader, toggleSortConfig, type SortConfig } from "./ColumnHeader";
import type { OstCtx } from "./ostTypes";
import { OstActionBar } from "./OstActionBar";
import { SideModal } from "./SideModal";
import { SolutionCheck } from "./SolutionCheck";
import { VALIDATION_COLOR } from "./SolutionModal";
import { SprintSelect, sprintDraftValue } from "./SprintSelect";
import { fmtDate, toast } from "./ui";

const DASH = "—";

/** Groups a project's OST requirements by their parent outcome title for Mantine Select. */
export function ostOpportunityTagGroups(
  tree: OstTreeDto,
  projectId: string | undefined,
): Array<{ group: string; items: Array<{ value: string; label: string }> }> {
  const outcomes = projectId
    ? tree.outcomes.filter((o) => o.projectId === projectId)
    : tree.outcomes;
  return outcomes
    .map((out) => ({
      group: out.title,
      items: tree.opportunities
        .filter((opp) => opp.outcomeId === out.id)
        .map((opp) => ({ value: opp.id, label: opp.title })),
    }))
    .filter((g) => g.items.length > 0);
}

function OstSolutionDetailModal({
  row,
  ctx,
  onClose,
}: {
  row: FlatOstRow;
  ctx: OstCtx;
  onClose: () => void;
}) {
  const { solution: s, outcome, projectName } = row;
  const editable = !ctx.readOnly;
  const projects = useProjects();
  const users = useUsers();
  const updateSolution = useUpdateSolution();

  const [projectId, setProjectId] = useState(s.projectId);
  const createOutcome = useCreateOutcome(projectId);
  const createOpportunity = useCreateOpportunity();

  const [title, setTitle] = useState(s.title);
  const [ownerId, setOwnerId] = useState<string | null>(s.ownerId);
  const [sprintKey, setSprintKey] = useState(sprintDraftValue(s.sprintKey, s.targetDate));
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(outcome?.id ?? null);
  const [opportunityId, setOpportunityId] = useState<string | null>(s.opportunityId);

  // Inline creation of a new Outcome and/or Requirement directly from the solution drawer.
  const [addingOutcome, setAddingOutcome] = useState(false);
  const [newOutcomeTitle, setNewOutcomeTitle] = useState("");
  const [newOutcomeDesc, setNewOutcomeDesc] = useState("");
  const [addingReq, setAddingReq] = useState(false);
  const [newReqTitle, setNewReqTitle] = useState("");

  const projectOptions = useMemo(() => {
    const list = (projects.data ?? [])
      .filter((p) => !p.archivedAt || p.id === projectId)
      .map((p) => ({ value: p.id, label: p.name }));
    if (!list.some((p) => p.value === projectId)) {
      list.unshift({ value: projectId, label: projectName || projectId });
    }
    return list;
  }, [projects.data, projectId, projectName]);

  const projectOutcomes = useMemo(
    () => ctx.tree.outcomes.filter((o) => o.projectId === projectId),
    [ctx.tree.outcomes, projectId],
  );
  const outcomeOptions = useMemo(
    () => projectOutcomes.map((o) => ({ value: o.id, label: o.title })),
    [projectOutcomes],
  );
  const opportunityOptions = useMemo(() => {
    const allowedOutcomeIds = selectedOutcomeId
      ? new Set([selectedOutcomeId])
      : new Set(projectOutcomes.map((o) => o.id));
    return ctx.tree.opportunities
      .filter((opp) => allowedOutcomeIds.has(opp.outcomeId))
      .map((opp) => {
        const out = projectOutcomes.find((o) => o.id === opp.outcomeId);
        return {
          value: opp.id,
          label: selectedOutcomeId || !out ? opp.title : `${opp.title} (${out.title})`,
        };
      });
  }, [ctx.tree.opportunities, projectOutcomes, selectedOutcomeId]);
  const staffOptions = useMemo(
    () =>
      (users.data ?? [])
        .filter((u) => u.isActive || u.id === ownerId)
        .map((u) => ({ value: u.id, label: u.fullName })),
    [users.data, ownerId],
  );

  const pending =
    updateSolution.isPending || createOutcome.isPending || createOpportunity.isPending;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      let targetOutcomeId = selectedOutcomeId;
      if (addingOutcome && newOutcomeTitle.trim()) {
        const createdOutcome = await createOutcome.mutateAsync({
          title: newOutcomeTitle.trim(),
          description: newOutcomeDesc.trim() || null,
        });
        targetOutcomeId = createdOutcome.id;
      }

      let targetOpportunityId = opportunityId;
      if ((addingReq || addingOutcome) && newReqTitle.trim() && targetOutcomeId) {
        const createdOpp = await createOpportunity.mutateAsync({
          outcomeId: targetOutcomeId,
          input: { title: newReqTitle.trim() },
        });
        targetOpportunityId = createdOpp.id;
      }

      await updateSolution.mutateAsync({
        id: s.id,
        patch: {
          ...(projectId !== s.projectId ? { projectId } : {}),
          title: trimmed,
          ownerId: ownerId || null,
          sprintKey: sprintKey || null,
          opportunityId: targetOpportunityId,
        },
      });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const canSubmit =
    Boolean(title.trim()) &&
    (!addingOutcome || (Boolean(newOutcomeTitle.trim()) && Boolean(newReqTitle.trim()))) &&
    (!addingReq || (Boolean(newReqTitle.trim()) && Boolean(selectedOutcomeId || addingOutcome)));

  return (
    <SideModal opened onClose={onClose} title={`${s.code} — Solution details`} size="lg">
      <form onSubmit={(e) => void handleSave(e)}>
        <Stack>
          <Select
            label="Project"
            allowDeselect={false}
            searchable
            disabled={!editable}
            data={projectOptions}
            value={projectId}
            onChange={(nextProj) => {
              if (!nextProj || nextProj === projectId) return;
              setProjectId(nextProj);
              setSelectedOutcomeId(null);
              setOpportunityId(null);
            }}
          />
          <TextInput
            label="Solution"
            required
            disabled={!editable}
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <Group grow align="flex-start">
            <Select
              label="Owner"
              clearable
              searchable
              disabled={!editable}
              placeholder="Unassigned"
              data={staffOptions}
              value={ownerId}
              onChange={setOwnerId}
            />
            <SprintSelect
              label="Sprint"
              aria-label="Solution sprint"
              disabled={!editable}
              width="100%"
              value={sprintKey}
              onChange={setSprintKey}
            />
          </Group>

          <Divider label="Outcome & Requirement" labelPosition="left" />

          {!addingOutcome ? (
            <Stack gap="xs">
              <Select
                label="Outcome"
                clearable
                searchable
                disabled={!editable}
                placeholder="Any outcome"
                data={outcomeOptions}
                value={selectedOutcomeId}
                onChange={(nextOut) => {
                  setSelectedOutcomeId(nextOut);
                  if (
                    nextOut &&
                    opportunityId &&
                    ctx.tree.opportunities.find((o) => o.id === opportunityId)?.outcomeId !==
                      nextOut
                  ) {
                    setOpportunityId(null);
                  }
                }}
              />
              {editable ? (
                <div>
                  <Button
                    type="button"
                    size="compact-xs"
                    variant="light"
                    onClick={() => {
                      setAddingOutcome(true);
                      setAddingReq(true);
                    }}
                  >
                    + Create new outcome & requirement
                  </Button>
                </div>
              ) : null}
            </Stack>
          ) : (
            <Stack gap="xs">
              <TextInput
                label="New outcome title"
                placeholder="Business outcome"
                value={newOutcomeTitle}
                onChange={(e) => setNewOutcomeTitle(e.currentTarget.value)}
              />
              <Textarea
                label="Outcome description (optional)"
                autosize
                minRows={2}
                value={newOutcomeDesc}
                onChange={(e) => setNewOutcomeDesc(e.currentTarget.value)}
              />
              <Button
                type="button"
                size="compact-xs"
                variant="subtle"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  setAddingOutcome(false);
                  setAddingReq(false);
                  setNewOutcomeTitle("");
                  setNewOutcomeDesc("");
                  setNewReqTitle("");
                }}
              >
                Choose existing outcome instead
              </Button>
            </Stack>
          )}

          {!addingReq && !addingOutcome ? (
            <Stack gap="xs">
              <Select
                label="Requirement"
                clearable
                searchable
                disabled={!editable}
                placeholder="Untagged (standalone)"
                data={opportunityOptions}
                value={opportunityId}
                onChange={(nextOpp) => {
                  setOpportunityId(nextOpp);
                  if (nextOpp) {
                    const opp = ctx.tree.opportunities.find((o) => o.id === nextOpp);
                    if (opp) setSelectedOutcomeId(opp.outcomeId);
                  }
                }}
              />
              {editable && selectedOutcomeId ? (
                <div>
                  <Button
                    type="button"
                    size="compact-xs"
                    variant="light"
                    onClick={() => setAddingReq(true)}
                  >
                    + Create new requirement under this outcome
                  </Button>
                </div>
              ) : null}
            </Stack>
          ) : (
            <Stack gap="xs">
              <TextInput
                label="New requirement title"
                placeholder="Describe the requirement to create and link"
                value={newReqTitle}
                onChange={(e) => setNewReqTitle(e.currentTarget.value)}
              />
              {!addingOutcome ? (
                <Button
                  type="button"
                  size="compact-xs"
                  variant="subtle"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => {
                    setAddingReq(false);
                    setNewReqTitle("");
                  }}
                >
                  Choose existing requirement instead
                </Button>
              ) : null}
            </Stack>
          )}

          <Group justify="flex-end" className="side-modal-footer">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            {editable ? (
              <Button type="submit" loading={pending} disabled={!canSubmit}>
                Save
              </Button>
            ) : null}
          </Group>
        </Stack>
      </form>
    </SideModal>
  );
}

function SolutionTableRow({
  row,
  ctx,
  onSelect,
}: {
  row: FlatOstRow;
  ctx: OstCtx;
  onSelect: () => void;
}) {
  const { solution: s, projectName } = row;
  const remove = useDeleteSolution();
  // Add and edit are open to team members; deleting, ticking (validating) and converting stay with the PM.
  const canEdit = !ctx.readOnly;
  const pmOnly = ctx.isPm && !ctx.readOnly;
  return (
    <Table.Tr style={{ cursor: "pointer" }} onClick={onSelect}>
      <Table.Td maw={360}>
        <div onClick={(e) => e.stopPropagation()}>
          <SolutionCheck solution={s} editable={canEdit} />
        </div>
      </Table.Td>
      <Table.Td>
        <Text size="sm">{projectName}</Text>
      </Table.Td>
      <Table.Td>
        <Text size="sm" c={s.ownerName ? undefined : "dimmed"}>
          {s.ownerName ?? DASH}
        </Text>
      </Table.Td>
      <Table.Td>
        <Text size="xs" c={s.targetDate ? undefined : "dimmed"}>
          {s.targetDate ? (s.sprintLabel ?? fmtDate(s.targetDate)) : DASH}
        </Text>
      </Table.Td>
      <Table.Td>
        <Badge
          size="sm"
          variant="light"
          color={VALIDATION_COLOR[s.validationStatus]}
          style={{ flexShrink: 0, whiteSpace: "nowrap" }}
        >
          {VALIDATION_LABELS[s.validationStatus]}
        </Badge>
      </Table.Td>
      <Table.Td ta="right" onClick={(e) => e.stopPropagation()}>
        <OstActionBar
          scope={s.code}
          workflow={
            pmOnly && !s.convertedStoryId
              ? [
                  {
                    label: "Convert to story",
                    hint: "Turn this solution into a user story",
                    onClick: () => ctx.openSolution(s.id),
                  },
                ]
              : []
          }
          onEdit={
            canEdit
              ? () =>
                  ctx.setDialog({ kind: "solution", opportunityId: s.opportunityId, existing: s })
              : undefined
          }
          onDelete={
            pmOnly
              ? () => {
                  if (window.confirm(`Delete ${s.code}?`)) {
                    remove.mutate(s.id, { onError: (e) => toast.error(e.message) });
                  }
                }
              : undefined
          }
        />
      </Table.Td>
    </Table.Tr>
  );
}

/** Flat database-style table: strictly one row per solution. Click any row to manage Outcome & Requirement in a side modal. */
export function OstTable({
  ctx,
  opportunityFilter = null,
  outcomeFilter = null,
  projectsById,
}: {
  ctx: OstCtx;
  opportunityFilter?: string | null;
  outcomeFilter?: string | null;
  projectsById?: ProjectLookup;
}) {
  const [sort, setSort] = useState<SortConfig<OstTableSortKey>>({ key: null, direction: "asc" });
  const [selectedSolutionId, setSelectedSolutionId] = useState<string | null>(null);

  const flatRows = useMemo(() => flattenOstRows(ctx.tree, projectsById), [ctx.tree, projectsById]);
  const rows = useMemo(
    () => filterAndSortOstRows(flatRows, opportunityFilter, outcomeFilter, sort),
    [flatRows, opportunityFilter, outcomeFilter, sort],
  );
  const selectedRow = useMemo(
    () =>
      selectedSolutionId
        ? (flatRows.find((r) => r.solution.id === selectedSolutionId) ?? null)
        : null,
    [flatRows, selectedSolutionId],
  );
  const onSort = (key: OstTableSortKey) => setSort((prev) => toggleSortConfig(prev, key));

  return (
    <>
      <Table.ScrollContainer minWidth={900}>
        <Table verticalSpacing="xs" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <ColumnHeader label="Solution" colKey="solution" sort={sort} onSort={onSort} />
              <ColumnHeader label="Project" colKey="project" sort={sort} onSort={onSort} />
              <ColumnHeader label="Owner" colKey="owner" sort={sort} onSort={onSort} />
              <ColumnHeader label="Sprint / Target" colKey="sprint" sort={sort} onSort={onSort} />
              <Table.Th>Status</Table.Th>
              <Table.Th ta="right" miw={220}>
                Actions
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={6}>
                  <Text size="sm" c="dimmed" ta="center" py="sm">
                    No solutions match these filters.
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : (
              rows.map((row) => (
                <SolutionTableRow
                  key={row.solution.id}
                  row={row}
                  ctx={ctx}
                  onSelect={() => setSelectedSolutionId(row.solution.id)}
                />
              ))
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {selectedRow ? (
        <OstSolutionDetailModal
          key={selectedRow.solution.id}
          row={selectedRow}
          ctx={ctx}
          onClose={() => setSelectedSolutionId(null)}
        />
      ) : null}
    </>
  );
}
