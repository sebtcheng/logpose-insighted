import {
  Badge,
  Button,
  Checkbox,
  Divider,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useMemo, useState, type ReactNode } from "react";
import {
  ENUM_LABELS,
  RAID_TYPES,
  type RaidItemDto,
  type RaidMitigatingActionDto,
  type RaidType,
} from "@myapp/shared";
import {
  useCreateRaid,
  useDeleteMitigatingAction,
  useProjects,
  useUpdateMitigatingAction,
  useUsers,
} from "../api/hooks";
import {
  filterAndSortRaidRows,
  flattenRaidRows,
  type FlatRaidRow,
  type ProjectLookup,
  type RaidTableSortKey,
} from "../lib/flatModuleTables";
import { ColumnHeader, toggleSortConfig, type SortConfig } from "./ColumnHeader";
import { raidTagLabel } from "./MitigatingActions";
import { approvalGateProps } from "./PmApprovalBadge";
import { SideModal } from "./SideModal";
import { SprintSelect, sprintDraftValue } from "./SprintSelect";
import { fmtDate, toast } from "./ui";

const DASH = "—";
const todayIso = () => new Date().toISOString().slice(0, 10);
const level = (n: number | null) => (n ? ENUM_LABELS.level[n as 1 | 2 | 3] : "Not set");

const TYPE_OPTIONS = RAID_TYPES.map((t) => ({ value: t, label: ENUM_LABELS.raidType[t] }));
const LEVELS = [
  { value: "1", label: "Low" },
  { value: "2", label: "Medium" },
  { value: "3", label: "High" },
];

function RaidActionDetailModal({
  row,
  items,
  editable,
  onClose,
}: {
  row: FlatRaidRow;
  items: RaidItemDto[];
  editable: boolean;
  onClose: () => void;
}) {
  const { action, projectName } = row;
  const projects = useProjects();
  const users = useUsers();
  const updateAction = useUpdateMitigatingAction();

  const [projectId, setProjectId] = useState(action.projectId);
  const createRaid = useCreateRaid(projectId);
  const [description, setDescription] = useState(action.description);
  const [responsibleId, setResponsibleId] = useState<string | null>(action.responsibleId);
  const [sprintKey, setSprintKey] = useState(sprintDraftValue(action.sprintKey, action.targetDate));
  const [raidItemId, setRaidItemId] = useState<string | null>(action.raidItemId);

  // Inline creation of a new parent RAID item directly from the task drawer.
  const [addingParent, setAddingParent] = useState(false);
  const [newType, setNewType] = useState<RaidType>("risk");
  const [newRaidDesc, setNewRaidDesc] = useState("");
  const [newImpact, setNewImpact] = useState("2");
  const [newLikelihood, setNewLikelihood] = useState<string | null>(null);

  const projectOptions = useMemo(() => {
    const list = (projects.data ?? [])
      .filter((p) => !p.archivedAt || p.id === projectId)
      .map((p) => ({ value: p.id, label: p.name }));
    if (!list.some((p) => p.value === projectId)) {
      list.unshift({ value: projectId, label: projectName || projectId });
    }
    return list;
  }, [projects.data, projectId, projectName]);

  const raidOptions = useMemo(
    () =>
      items
        .filter((r) => r.projectId === projectId)
        .map((r) => ({ value: r.id, label: raidTagLabel(r) })),
    [items, projectId],
  );
  const staffOptions = useMemo(
    () =>
      (users.data ?? [])
        .filter((u) => u.isActive || u.id === responsibleId)
        .map((u) => ({ value: u.id, label: u.fullName })),
    [users.data, responsibleId],
  );

  const pending = updateAction.isPending || createRaid.isPending;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = description.trim();
    if (!trimmed) return;

    const saveAction = (targetRaidId: string | null) => {
      updateAction.mutate(
        {
          actionId: action.id,
          patch: {
            ...(projectId !== action.projectId ? { projectId } : {}),
            description: trimmed,
            raidItemId: targetRaidId,
            responsibleId: responsibleId || null,
            sprintKey: sprintKey || null,
          },
        },
        {
          onSuccess: onClose,
          onError: (err) => toast.error(err.message),
        },
      );
    };

    if (addingParent && newRaidDesc.trim()) {
      createRaid.mutate(
        {
          itemType: newType,
          description: newRaidDesc.trim(),
          impact: Number(newImpact),
          likelihood: newLikelihood ? Number(newLikelihood) : null,
        },
        {
          onSuccess: (created) => saveAction(created.id),
          onError: (err) => toast.error(err.message),
        },
      );
      return;
    }

    saveAction(raidItemId);
  };

  return (
    <SideModal opened onClose={onClose} title="Mitigating action details" size="lg">
      <form onSubmit={handleSave}>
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
              setRaidItemId(null);
            }}
          />
          <TextInput
            label="Mitigating action"
            required
            disabled={!editable}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
          />
          <Group grow align="flex-start">
            <Select
              label="Responsible"
              clearable
              searchable
              disabled={!editable}
              placeholder="Unassigned"
              data={staffOptions}
              value={responsibleId}
              onChange={setResponsibleId}
            />
            <SprintSelect
              label="Sprint"
              aria-label="Action sprint"
              disabled={!editable}
              width="100%"
              value={sprintKey}
              onChange={setSprintKey}
            />
          </Group>

          <Divider label="Parent RAID item" labelPosition="left" />

          {!addingParent ? (
            <Stack gap="xs">
              <Select
                label="Tagged parent RAID item"
                clearable
                searchable
                disabled={!editable}
                placeholder="Untagged (standalone)"
                data={raidOptions}
                value={raidItemId}
                onChange={setRaidItemId}
              />
              {editable ? (
                <div>
                  <Button
                    type="button"
                    size="compact-xs"
                    variant="light"
                    onClick={() => setAddingParent(true)}
                  >
                    + Create new parent RAID item
                  </Button>
                </div>
              ) : null}
            </Stack>
          ) : (
            <Stack gap="xs">
              <Select
                label="Type"
                allowDeselect={false}
                data={TYPE_OPTIONS}
                value={newType}
                onChange={(v) => v && setNewType(v as RaidType)}
              />
              <Textarea
                label="New RAID item description"
                placeholder="Describe the risk, assumption, issue, or dependency"
                autosize
                minRows={2}
                value={newRaidDesc}
                onChange={(e) => setNewRaidDesc(e.currentTarget.value)}
              />
              <SimpleGrid cols={2}>
                <Select
                  label="Impact"
                  allowDeselect={false}
                  data={LEVELS}
                  value={newImpact}
                  onChange={(v) => v && setNewImpact(v)}
                />
                <Select
                  label="Likelihood"
                  clearable
                  placeholder="Not set"
                  data={LEVELS}
                  value={newLikelihood}
                  onChange={setNewLikelihood}
                />
              </SimpleGrid>
              <Group justify="flex-start">
                <Button
                  type="button"
                  size="compact-xs"
                  variant="subtle"
                  onClick={() => {
                    setAddingParent(false);
                    setNewRaidDesc("");
                  }}
                >
                  Choose existing RAID item instead
                </Button>
              </Group>
            </Stack>
          )}

          <Group justify="flex-end" className="side-modal-footer">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            {editable ? (
              <Button
                type="submit"
                loading={pending}
                disabled={!description.trim() || (addingParent && !newRaidDesc.trim())}
              >
                Save
              </Button>
            ) : null}
          </Group>
        </Stack>
      </form>
    </SideModal>
  );
}

/** Flat database-style table: strictly one row per mitigating action. Click any row to manage parent RAID item in a side modal. */
export function RaidTable({
  items,
  untaggedActions,
  editable,
  canDelete,
  parentFilter,
  projectsById,
  renderStatus,
  renderParentActions,
}: {
  items: RaidItemDto[];
  untaggedActions: RaidMitigatingActionDto[];
  editable: boolean;
  canDelete: boolean;
  parentFilter: string | null;
  projectsById?: ProjectLookup;
  renderStatus: (item: RaidItemDto) => ReactNode;
  renderParentActions: (item: RaidItemDto) => ReactNode;
}) {
  const updateAction = useUpdateMitigatingAction();
  const removeAction = useDeleteMitigatingAction();
  const [sort, setSort] = useState<SortConfig<RaidTableSortKey>>({ key: null, direction: "asc" });
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);

  const flatRows = useMemo(
    () => flattenRaidRows(items, untaggedActions, projectsById),
    [items, untaggedActions, projectsById],
  );
  const rows = useMemo(
    () => filterAndSortRaidRows(flatRows, parentFilter, sort),
    [flatRows, parentFilter, sort],
  );
  const selectedRow = useMemo(
    () =>
      selectedActionId ? (flatRows.find((r) => r.action.id === selectedActionId) ?? null) : null,
    [flatRows, selectedActionId],
  );
  const onSort = (key: RaidTableSortKey) => setSort((prev) => toggleSortConfig(prev, key));

  return (
    <>
      <div className="raid-card">
        <div style={{ maxHeight: 560, overflowY: "auto" }}>
          <Table.ScrollContainer minWidth={960}>
            <Table verticalSpacing="xs" highlightOnHover className="raid-table">
              <Table.Thead>
                <Table.Tr>
                  <ColumnHeader
                    label="Mitigating Action"
                    colKey="task"
                    sort={sort}
                    onSort={onSort}
                  />
                  <Table.Th>Type</Table.Th>
                  <Table.Th>Impact & Likelihood</Table.Th>
                  <ColumnHeader
                    label="Sprint / Target"
                    colKey="sprint"
                    sort={sort}
                    onSort={onSort}
                  />
                  <ColumnHeader
                    label="Responsible"
                    colKey="responsible"
                    sort={sort}
                    onSort={onSort}
                  />
                  <Table.Th>Status</Table.Th>
                  <Table.Th ta="right">Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={7}>
                      <Text size="sm" c="dimmed" ta="center" py="sm">
                        No mitigating actions match these filters.
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ) : (
                  rows.map(({ action, parent }) => {
                    const gate = approvalGateProps(action.pmApproval);
                    const overdue =
                      !action.isCompleted &&
                      action.targetDate !== null &&
                      action.targetDate < todayIso();
                    return (
                      <Table.Tr
                        key={action.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedActionId(action.id)}
                      >
                        <Table.Td maw={360}>
                          <div onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              size="xs"
                              className="raid-action-check"
                              checked={action.isCompleted}
                              disabled={!editable || updateAction.isPending || gate.disabled}
                              aria-disabled={gate["aria-disabled"]}
                              title={gate.title}
                              label={<span className="raid-action-text">{action.description}</span>}
                              onChange={(e) =>
                                updateAction.mutate(
                                  {
                                    actionId: action.id,
                                    patch: { isCompleted: e.currentTarget.checked },
                                  },
                                  { onError: (err) => toast.error(err.message) },
                                )
                              }
                            />
                          </div>
                        </Table.Td>
                        <Table.Td>
                          {parent ? (
                            ENUM_LABELS.raidType[parent.itemType]
                          ) : (
                            <Text size="sm" c="dimmed">
                              {DASH}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          {parent ? (
                            <Group gap={6} wrap="nowrap">
                              <Badge
                                className="raid-badge"
                                data-severity={parent.impact}
                                variant="light"
                              >
                                {level(parent.impact)}
                              </Badge>
                              <Text size="xs" className="raid-sub">
                                {level(parent.likelihood)}
                              </Text>
                            </Group>
                          ) : (
                            <Text size="sm" c="dimmed">
                              {DASH}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          {action.targetDate ? (
                            <Text size="xs" c={overdue ? "coral" : undefined}>
                              {action.sprintLabel ?? fmtDate(action.targetDate)}
                            </Text>
                          ) : (
                            <Text size="xs" c="dimmed">
                              {DASH}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm" c={action.responsibleName ? undefined : "dimmed"}>
                            {action.responsibleName ?? "Unassigned"}
                          </Text>
                          {parent?.ownerName && parent.ownerName !== action.responsibleName ? (
                            <Text size="xs" className="raid-sub">
                              Owner: {parent.ownerName}
                            </Text>
                          ) : null}
                        </Table.Td>
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          {parent ? (
                            <>
                              {renderStatus(parent)}
                              {parent.isOverdue ? (
                                <Text size="xs" c="coral">
                                  Overdue
                                </Text>
                              ) : null}
                            </>
                          ) : (
                            <Text size="sm" c="dimmed">
                              {DASH}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td ta="right" onClick={(e) => e.stopPropagation()}>
                          {parent ? (
                            editable ? (
                              renderParentActions(parent)
                            ) : null
                          ) : canDelete ? (
                            <Button
                              size="compact-xs"
                              variant="subtle"
                              className="raid-action raid-delete"
                              onClick={() => {
                                if (window.confirm(`Delete "${action.description}"?`)) {
                                  removeAction.mutate(action.id, {
                                    onError: (err) => toast.error(err.message),
                                  });
                                }
                              }}
                            >
                              Delete
                            </Button>
                          ) : (
                            <Text size="sm" c="dimmed">
                              {DASH}
                            </Text>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    );
                  })
                )}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </div>
      </div>
      {selectedRow ? (
        <RaidActionDetailModal
          key={selectedRow.action.id}
          row={selectedRow}
          items={items}
          editable={editable}
          onClose={() => setSelectedActionId(null)}
        />
      ) : null}
    </>
  );
}
