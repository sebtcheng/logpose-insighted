import { useMemo, useState } from "react";
import { Alert, Badge, Button, Divider, Group, Modal, Select, Stack, Text } from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SOURCE_MODULE_LABELS, type ScheduleStatus, type WorkItem } from "@myapp/shared";
import { api } from "../api/client";
import { useProjects, useToggleWorkItem } from "../api/hooks";
import { WORK_ITEM_KEYS } from "../api/workItems";
import { useAuth, useIsPm } from "../auth";
import { isCheckable } from "../lib/workItemToggle";
import { fmtDate, toast } from "./ui";
import { approvalGateProps, PmApprovalBadge } from "./PmApprovalBadge";
import { useGovernedUpdate } from "./useGovernedUpdate";

const TASK_UPDATE_PATH: Record<WorkItem["sourceModule"], (id: string) => string> = {
  project: (id) => `/activities/${id}`,
  user_story: (id) => `/story-map/features/${id}`,
  ost: (id) => `/ost/solutions/${id}`,
  kano: (id) => `/kano/specs/${id}`,
  raid: (id) => `/raid/mitigating-actions/${id}`,
};

const SCHEDULE_LABELS: Record<ScheduleStatus, { label: string; color: string }> = {
  completed_on_time: { label: "On time", color: "teal" },
  completed_delayed: { label: "Delayed", color: "coral" },
  completed: { label: "Completed", color: "teal" },
  ongoing_on_time: { label: "On time", color: "teal" },
  delayed: { label: "Delayed", color: "coral" },
  no_due_date: { label: "Ongoing", color: "navy" },
};

export function TaskDetailModal({
  item,
  projectName,
  onClose,
}: {
  item: WorkItem | null;
  projectName?: string;
  onClose: () => void;
}) {
  const user = useAuth();
  const isPm = useIsPm();
  const qc = useQueryClient();
  const projects = useProjects();
  const toggle = useToggleWorkItem();
  const gov = useGovernedUpdate(item?.id ?? "");
  const [override, setOverride] = useState<{
    id: string;
    completed: boolean;
    base: boolean;
  } | null>(null);
  const [projectOverride, setProjectOverride] = useState<{
    id: string;
    projectId: string;
    base: string;
  } | null>(null);

  const updateProject = useMutation({
    mutationFn: (v: { target: WorkItem; projectId: string }) =>
      api.patch<unknown>(TASK_UPDATE_PATH[v.target.sourceModule](v.target.id), {
        projectId: v.projectId,
      }),
    onSettled: () =>
      Promise.all(
        [...WORK_ITEM_KEYS, "admin-log"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      ),
  });

  const currentProjectId =
    item && projectOverride?.id === item.id && projectOverride.base === item.projectId
      ? projectOverride.projectId
      : (item?.projectId ?? "");

  const projectOptions = useMemo(() => {
    const list = (projects.data ?? [])
      .filter((p) => !p.archivedAt || p.id === currentProjectId)
      .map((p) => ({ value: p.id, label: p.name }));
    if (currentProjectId && !list.some((p) => p.value === currentProjectId)) {
      list.unshift({ value: currentProjectId, label: projectName ?? currentProjectId });
    }
    return list;
  }, [projects.data, currentProjectId, projectName]);

  if (!item) return null;

  const completed =
    override?.id === item.id && override.base === item.isCompleted
      ? override.completed
      : item.isCompleted;
  const sched = SCHEDULE_LABELS[item.scheduleStatus];
  const isProject = item.sourceModule === "project";
  const canEdit = !isProject || isPm || item.assigneeId === user.id;
  const canEditProject = !isProject || isPm;
  const gate = approvalGateProps(item.pmApproval);
  const checkable = isCheckable(item);
  const isPending = toggle.isPending || gov.isPending || updateProject.isPending;
  const disabled = !checkable || !canEdit || isPending || gate.disabled;

  const handleClose = () => {
    setOverride(null);
    setProjectOverride(null);
    gov.clear();
    onClose();
  };

  const handleProjectChange = (nextProjectId: string | null) => {
    if (!nextProjectId || nextProjectId === currentProjectId) return;
    updateProject.mutate(
      { target: item, projectId: nextProjectId },
      {
        onSuccess: () => {
          setProjectOverride({ id: item.id, projectId: nextProjectId, base: item.projectId });
          toast.ok("Project updated");
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const handleToggle = () => {
    const next = !completed;
    if (isProject) {
      void gov.run({ status: next ? "done" : "in_progress" }).then((res) => {
        if (res) setOverride({ id: item.id, completed: next, base: item.isCompleted });
      });
      return;
    }
    toggle.mutate(
      { item, isCompleted: next },
      {
        onSuccess: () => setOverride({ id: item.id, completed: next, base: item.isCompleted }),
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Modal
      opened={!!item}
      onClose={handleClose}
      title={item.title}
      size="md"
      centered
      styles={{
        header: { alignItems: "flex-start" },
        title: { fontSize: "18px", lineHeight: 1.35, fontWeight: 700, wordBreak: "break-word" },
        body: { maxHeight: "85vh", overflowY: "auto", paddingTop: "14px" },
      }}
    >
      <Stack gap="sm">
        <Group gap="xs" wrap="wrap">
          <Badge variant="outline" color="navy">
            {SOURCE_MODULE_LABELS[item.sourceModule]}
          </Badge>
          <Badge variant="light" color={sched.color}>
            {sched.label}
          </Badge>
          <PmApprovalBadge value={item.pmApproval} />
        </Group>

        <Divider />

        <Stack gap={6}>
          <Group justify="space-between" wrap="nowrap" gap="md" align="center">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Project
            </Text>
            {canEditProject ? (
              <Select
                aria-label="Project"
                size="xs"
                allowDeselect={false}
                searchable
                disabled={updateProject.isPending}
                data={projectOptions}
                value={currentProjectId}
                onChange={handleProjectChange}
                styles={{ root: { minWidth: 180, maxWidth: 260 } }}
              />
            ) : (
              <Text size="sm" ta="right" style={{ wordBreak: "break-word" }}>
                {projectName ?? "—"}
              </Text>
            )}
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="md" align="flex-start">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Parent Context
            </Text>
            <Text size="sm" ta="right" style={{ wordBreak: "break-word" }}>
              {item.parentTitle ?? "—"}
            </Text>
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="md" align="flex-start">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Assignee
            </Text>
            <Text size="sm" ta="right" style={{ wordBreak: "break-word" }}>
              {item.assigneeName ?? "Unassigned"}
            </Text>
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="md" align="flex-start">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Due Date
            </Text>
            <Text size="sm" ta="right">
              {item.dueDate ? fmtDate(item.dueDate) : "No due date"}
            </Text>
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="md" align="flex-start">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Schedule Status
            </Text>
            <Text size="sm" ta="right">
              {sched.label}
            </Text>
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="md" align="flex-start">
            <Text size="xs" c="dimmed" fw={600} style={{ flexShrink: 0 }}>
              Completion
            </Text>
            <Text size="sm" ta="right">
              {completed
                ? item.completedAt
                  ? `Completed (${fmtDate(item.completedAt)})`
                  : "Completed"
                : "Incomplete"}
            </Text>
          </Group>
        </Stack>

        {gov.dodMissing ? (
          <Alert color="sun" title="Definition of Done is incomplete" role="alert">
            Tick these items on the activity checklist before marking this task completed:{" "}
            {gov.dodMissing.join(", ")}
          </Alert>
        ) : null}

        <Divider />

        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={handleClose}>
            Close
          </Button>
          <Button
            color={completed ? "gray" : "teal"}
            disabled={disabled}
            loading={isPending}
            title={gate.title}
            onClick={handleToggle}
          >
            {completed ? "Mark as incomplete" : "Mark as completed"}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
