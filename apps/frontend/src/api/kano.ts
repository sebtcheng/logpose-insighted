import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  CreateKanoInput,
  CreateKanoSpecInput,
  KanoCategory,
  KanoDto,
  KanoListResponse,
  KanoSpecDto,
  ToggleKanoSpecInput,
  UpdateKanoInput,
  UpdateKanoSpecInput,
} from "@myapp/shared";
import { api } from "./client";
import { useAdminMutation } from "./internal";
import { WORK_ITEM_KEYS } from "./workItems";

// ---------------------------------------------------------------- Kano Request Tracker (Phase 7)
export type KanoFilters = {
  kanoCategory?: KanoCategory;
  unevaluated?: boolean;
  sort?: "newest" | "code";
};
export const useKano = (projectId: string | undefined, f: KanoFilters) =>
  useQuery({
    queryKey: ["kano", projectId, f],
    enabled: !!projectId,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<KanoListResponse> => {
      const res = await api.get<{ items: KanoDto[]; untaggedSpecs?: KanoSpecDto[] }>(
        projectId === "all" ? "/kano" : `/projects/${projectId}/kano`,
        {
          kanoCategory: f.kanoCategory,
          unevaluated: f.unevaluated ? "true" : undefined,
          sort: f.sort,
        },
      );
      return { items: res.items, untaggedSpecs: res.untaggedSpecs ?? [] };
    },
  });
export const useCreateKano = (projectId: string) =>
  useAdminMutation(
    (v: CreateKanoInput) => api.post<KanoDto>(`/projects/${projectId}/kano`, v),
    ["kano"],
  );
export const useUpdateKano = () =>
  useAdminMutation(
    (v: { id: string; patch: UpdateKanoInput }) => api.patch<KanoDto>(`/kano/${v.id}`, v.patch),
    ["kano"],
  );
export const useCreateKanoSpec = () =>
  useAdminMutation(
    (v: { projectId: string; input: CreateKanoSpecInput }) =>
      api.post<KanoSpecDto>(`/projects/${v.projectId}/kano/specs`, v.input),
    ["kano"],
  );
export const useUpdateKanoSpec = () =>
  useAdminMutation(
    (v: { specId: string; patch: UpdateKanoSpecInput }) =>
      api.patch<KanoSpecDto>(`/kano/specs/${v.specId}`, v.patch),
    [...WORK_ITEM_KEYS, "admin-log"],
  );
export const useToggleKanoSpec = () =>
  useAdminMutation(
    (v: { requestId: string; specId: string; isCompleted: boolean }) =>
      api.patch<KanoDto>(`/kano/${v.requestId}/specs/${v.specId}`, {
        isCompleted: v.isCompleted,
      } satisfies ToggleKanoSpecInput),
    ["kano"],
  );
export const useDeleteKanoSpec = () =>
  useAdminMutation((specId: string) => api.delete(`/kano/specs/${specId}`), ["kano"]);
export const useDeleteKano = () =>
  useAdminMutation((id: string) => api.delete(`/kano/${id}`), ["kano"]);
