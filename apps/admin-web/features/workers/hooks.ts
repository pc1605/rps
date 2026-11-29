import type { WorkerUpdateInput } from "@rps/shared";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { live } from "@/lib/live";
import { workerApi } from "./api";
import type { CreateWorkerInput } from "./types";

export function useWorkers() {
  return useQuery({ queryKey: ["workers"], queryFn: workerApi.list, ...live() });
}

/** Salaries paid through (owner only — `enabled` keeps supervisors from asking and getting 403). */
export function usePaidThrough(enabled: boolean) {
  return useQuery({ queryKey: ["paid-through"], queryFn: workerApi.paidThrough, enabled });
}

export function useSetPaidThrough() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (month: string | null) => workerApi.setPaidThrough(month),
    onSuccess: (data) => qc.setQueryData(["paid-through"], data),
  });
}

export function useCreateWorker() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorkerInput) => workerApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workers"] }),
  });
}

// Worker page (U1). "Now" changes with the floor → poll like the batch views.
export const useWorker = (id: string) =>
  useQuery({
    queryKey: ["worker", id],
    queryFn: () => workerApi.detail(id),
    ...live(10_000),
    refetchOnWindowFocus: true,
  });

export const useWorkerSummary = (id: string, from: string, to: string) =>
  useQuery({
    queryKey: ["worker-summary", id, from, to],
    queryFn: () => workerApi.summary(id, from, to),
    placeholderData: keepPreviousData,
    ...live(),
  });

export const useWorkerHistory = (id: string) =>
  useInfiniteQuery({
    queryKey: ["worker-history", id],
    queryFn: ({ pageParam }) => workerApi.history(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor,
    ...live(),
  });

export function useUpdateWorker(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WorkerUpdateInput) => workerApi.update(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["worker", id] });
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
  });
}

export function useResetPin(id: string) {
  return useMutation({ mutationFn: (pin?: string) => workerApi.resetPin(id, pin) });
}
