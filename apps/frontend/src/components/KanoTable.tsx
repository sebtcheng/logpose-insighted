import {
  Badge,
  Button,
  Checkbox,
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
import { KANO_LABELS, type KanoCategory, type KanoDto, type KanoSpecDto } from "@myapp/shared";
import { useCreateKano, useProjects, useUpdateKanoSpec, useUsers } from "../api/hooks";
import {
  filterAndSortKanoRows,
  flattenKanoRows,
  type FlatKanoRow,
  type KanoTableSortKey,
  type ProjectLookup,
} from "../lib/flatModuleTables";
import { ColumnHeader, toggleSortConfig, type SortConfig } from "./ColumnHeader";
import { kanoTagLabel } from "./KanoSpecs";
import { approvalGateProps } from "./PmApprovalBadge";
import { SideModal } from "./SideModal";
import { SprintSelect, sprintDraftValue } from "./SprintSelect";
import { fmtDate, toast } from "./ui";

const DASH = "—";

const CATEGORY_COLOR: Record<KanoCategory, string> = {
  must_be: "red",
  performance: "blue",
  attractive: "teal",
  indifferent: "gray",
  reverse: "orange",
};

function KanoSpecDetailModal({
  row,
  items,
  editable,
  onClose,
  onEditParent,
}: {
  row: FlatKanoRow;
  items: KanoDto[];
  editable: boolean;
  onClose: () => void;
  onEditParent: (r: KanoDto) => void;
}) {
  const { spec, parent, projectName } = row;
  const projects = useProjects();
  const users = useUsers();
  const updateSpec = useUpdateKanoSpec();

  const [projectId, setProjectId] = useState(spec.projectId);
  const createKano = useCreateKano(projectId);
  const [label, setLabel] = useState(spec.label);
  const [responsibleId, setResponsibleId] = useState<string | null>(spec.responsibleId);
  const [sprintKey, setSprintKey] = useState(sprintDraftValue(spec.sprintKey, spec.targetDate));
  const [kanoRequestId, setKanoRequestId] = useState<string | null>(spec.kanoRequestId);

  // Inline creation of a new parent Kano request directly from the task drawer.
  const [addingParent, setAddingParent] = useState(false);
  const [newRequestText, setNewRequestText] = useState("");

  const projectOptions = useMemo(() => {
    const list = (projects.data ?? [])
      .filter((p) => !p.archivedAt || p.id === projectId)
      .map((p) => ({ value: p.id, label: p.name }));
    if (!list.some((p) => p.value === projectId)) {
      list.unshift({ value: projectId, label: projectName || projectId });
    }
    return list;
  }, [projects.data, projectId, projectName]);

  const requestOptions = useMemo(
    () =>
      items
        .filter((r) => r.projectId === projectId)
        .map((r) => ({ value: r.id, label: kanoTagLabel(r) })),
    [items, projectId],
  );
  const staffOptions = useMemo(
    () =>
      (users.data ?? [])
        .filter((u) => u.isActive || u.id === responsibleId)
        .map((u) => ({ value: u.id, label: u.fullName })),
    [users.data, responsibleId],
  );

  const pending = updateSpec.isPending || createKano.isPending;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) return;

    const saveSpec = (targetRequestId: string | null) => {
      updateSpec.mutate(
        {
          specId: spec.id,
          patch: {
            ...(projectId !== spec.projectId ? { projectId } : {}),
            label: trimmed,
            kanoRequestId: targetRequestId,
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

    if (addingParent && newRequestText.trim()) {
      createKano.mutate(
        { revisionRequest: newRequestText.trim() },
        {
          onSuccess: (created) => saveSpec(created.id),
          onError: (err) => toast.error(err.message),
        },
      );
      return;
    }

    saveSpec(kanoRequestId);
  };

  return (
    <SideModal opened onClose={onClose} title="Revision spec details" size="lg">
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
              setKanoRequestId(null);
            }}
          />
          <TextInput
            label="Task / Spec"
            required
            disabled={!editable}
            maxLength={500}
            value={label}
            onChange={(e) => setLabel(e.currentTarget.value)}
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
              aria-label="Spec sprint"
              disabled={!editable}
              width="100%"
              value={sprintKey}
              onChange={setSprintKey}
            />
          </Group>

          <Divider label="Parent Request" labelPosition="left" />

          {!addingParent ? (
            <Stack gap="xs">
              <Select
                label="Tagged parent request"
                clearable
                searchable
                disabled={!editable}
                placeholder="Untagged (standalone)"
                data={requestOptions}
                value={kanoRequestId}
                onChange={setKanoRequestId}
              />
              {editable ? (
                <Group justify="space-between">
                  <Button
                    type="button"
                    size="compact-xs"
                    variant="light"
                    onClick={() => setAddingParent(true)}
                  >
                    + Create new parent request
                  </Button>
                  {parent ? (
                    <Button
                      type="button"
                      size="compact-xs"
                      variant="subtle"
                      onClick={() => {
                        onClose();
                        onEditParent(parent);
                      }}
                    >
                      Edit {parent.code}
                    </Button>
                  ) : null}
                </Group>
              ) : null}
            </Stack>
          ) : (
            <Stack gap="xs">
              <Textarea
                label="New parent revision request"
                placeholder="Describe the parent revision request to create and link"
                autosize
                minRows={2}
                value={newRequestText}
                onChange={(e) => setNewRequestText(e.currentTarget.value)}
              />
              <Group justify="flex-start">
                <Button
                  type="button"
                  size="compact-xs"
                  variant="subtle"
                  onClick={() => {
                    setAddingParent(false);
                    setNewRequestText("");
                  }}
                >
                  Choose existing request instead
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
                disabled={!label.trim() || (addingParent && !newRequestText.trim())}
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

/** Flat database-style table: strictly one row per revision spec. Click any row to manage parent request in a side modal. */
export function KanoTable({
  items,
  untaggedSpecs,
  editable,
  parentFilter,
  projectsById,
  onEditParent,
}: {
  items: KanoDto[];
  untaggedSpecs: KanoSpecDto[];
  editable: boolean;
  parentFilter: string | null;
  projectsById?: ProjectLookup;
  onEditParent: (r: KanoDto) => void;
}) {
  const updateSpec = useUpdateKanoSpec();
  const [sort, setSort] = useState<SortConfig<KanoTableSortKey>>({ key: null, direction: "asc" });
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);

  const flatRows = useMemo(
    () => flattenKanoRows(items, untaggedSpecs, projectsById),
    [items, untaggedSpecs, projectsById],
  );
  const rows = useMemo(
    () => filterAndSortKanoRows(flatRows, parentFilter, sort),
    [flatRows, parentFilter, sort],
  );
  const selectedRow = useMemo(
    () => (selectedSpecId ? (flatRows.find((r) => r.spec.id === selectedSpecId) ?? null) : null),
    [flatRows, selectedSpecId],
  );
  const onSort = (key: KanoTableSortKey) => setSort((prev) => toggleSortConfig(prev, key));

  return (
    <>
      <Table.ScrollContainer minWidth={820}>
        <Table verticalSpacing="xs" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <ColumnHeader label="Task / Spec" colKey="task" sort={sort} onSort={onSort} />
              <ColumnHeader label="Project" colKey="project" sort={sort} onSort={onSort} />
              <ColumnHeader label="Sprint / Target" colKey="sprint" sort={sort} onSort={onSort} />
              <ColumnHeader label="Responsible" colKey="responsible" sort={sort} onSort={onSort} />
              <Table.Th>Category</Table.Th>
              <Table.Th ta="right">Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={6}>
                  <Text size="sm" c="dimmed" ta="center" py="sm">
                    No revision specs match.
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : (
              rows.map(({ spec, parent, projectName }) => {
                const gate = approvalGateProps(spec.pmApproval);
                return (
                  <Table.Tr
                    key={spec.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedSpecId(spec.id)}
                  >
                    <Table.Td maw={360}>
                      <div onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          size="xs"
                          checked={spec.isCompleted}
                          disabled={!editable || updateSpec.isPending || gate.disabled}
                          aria-disabled={gate["aria-disabled"]}
                          title={gate.title}
                          label={spec.label}
                          onChange={(e) =>
                            updateSpec.mutate(
                              { specId: spec.id, patch: { isCompleted: e.currentTarget.checked } },
                              { onError: (err) => toast.error(err.message) },
                            )
                          }
                        />
                      </div>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{projectName}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c={spec.targetDate ? undefined : "dimmed"}>
                        {spec.targetDate ? (spec.sprintLabel ?? fmtDate(spec.targetDate)) : DASH}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {spec.responsibleName ? (
                        <Text size="sm">{spec.responsibleName}</Text>
                      ) : (
                        <Text size="sm" c="dimmed">
                          Unassigned
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {parent ? (
                        parent.kanoCategory ? (
                          <Badge
                            color={CATEGORY_COLOR[parent.kanoCategory]}
                            variant="light"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {KANO_LABELS[parent.kanoCategory]}
                          </Badge>
                        ) : (
                          <Text size="sm" c="dimmed">
                            Not evaluated
                          </Text>
                        )
                      ) : (
                        <Text size="sm" c="dimmed">
                          {DASH}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td ta="right" onClick={(e) => e.stopPropagation()}>
                      {editable && parent ? (
                        <Button
                          size="compact-xs"
                          variant="default"
                          onClick={() => onEditParent(parent)}
                        >
                          Evaluate
                        </Button>
                      ) : (
                        <Button
                          size="compact-xs"
                          variant="subtle"
                          onClick={() => setSelectedSpecId(spec.id)}
                        >
                          Details
                        </Button>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {selectedRow ? (
        <KanoSpecDetailModal
          key={selectedRow.spec.id}
          row={selectedRow}
          items={items}
          editable={editable}
          onClose={() => setSelectedSpecId(null)}
          onEditParent={onEditParent}
        />
      ) : null}
    </>
  );
}
