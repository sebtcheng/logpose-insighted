import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  CreateRaidInput,
  CreateRaidMitigatingActionInput,
  RaidItemDto,
  RaidListResponse,
  RaidMitigatingActionDto,
  UpdateRaidInput,
  UpdateRaidMitigatingActionInput,
} from "@myapp/shared";
import { api } from "./client";
import { useAdminMutation } from "./internal";
import { WORK_ITEM_KEYS } from "./workItems";

// ---------------------------------------------------------------- RAID log (Phase 5)
export type RaidFilters = {
  itemType?: RaidItemDto["itemType"];
  status?: RaidItemDto["status"];
  ownerId?: string;
  openOnly?: boolean;
};
/** `projectId` "all" lists every project's items and untagged actions. */
export const useRaid = (projectId: string | undefined, f: RaidFilters) =>
  useQuery({
    queryKey: ["raid", projectId, f],
    enabled: !!projectId,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<RaidListResponse> => {
      const res = await api.get<{
        items: RaidItemDto[];
        untaggedActions?: RaidMitigatingActionDto[];
      }>(projectId === "all" ? "/raid" : `/projects/${projectId}/raid`, {
        itemType: f.itemType,
        status: f.status,
        ownerId: f.ownerId,
        openOnly: f.openOnly ? "true" : undefined,
      });
      return { items: res.items, untaggedActions: res.untaggedActions ?? [] };
    },
  });
export const useCreateRaid = (projectId: string) =>
  useAdminMutation(
    (v: CreateRaidInput) => api.post<RaidItemDto>(`/projects/${projectId}/raid`, v),
    ["raid"],
  );
export const useUpdateRaid = () =>
  useAdminMutation(
    (v: { id: string; patch: UpdateRaidInput }) => api.patch<RaidItemDto>(`/raid/${v.id}`, v.patch),
    ["raid"],
  );
export const useCreateMitigatingAction = () =>
  useAdminMutation(
    (v: { projectId: string; input: CreateRaidMitigatingActionInput }) =>
      api.post<RaidMitigatingActionDto>(
        `/projects/${v.projectId}/raid/mitigating-actions`,
        v.input,
      ),
    ["raid"],
  );
export const useUpdateMitigatingAction = () =>
  useAdminMutation(
    (v: { actionId: string; patch: UpdateRaidMitigatingActionInput }) =>
      api.patch<RaidMitigatingActionDto>(`/raid/mitigating-actions/${v.actionId}`, v.patch),
    [...WORK_ITEM_KEYS, "admin-log"],
  );
export const useToggleMitigatingAction = () =>
  useAdminMutation(
    (v: { raidItemId: string; actionId: string; isCompleted: boolean }) =>
      api.patch<RaidMitigatingActionDto>(`/raid/${v.raidItemId}/mitigating-actions/${v.actionId}`, {
        isCompleted: v.isCompleted,
      }),
    WORK_ITEM_KEYS,
  );
export const useDeleteMitigatingAction = () =>
  useAdminMutation(
    (actionId: string) => api.delete(`/raid/mitigating-actions/${actionId}`),
    ["raid"],
  );
export const useDeleteRaid = () =>
  useAdminMutation((id: string) => api.delete(`/raid/${id}`), ["raid"]);
