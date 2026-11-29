"use client";

import { factoryDay } from "@rps/shared";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/store";
import { usePaidThrough, useSetPaidThrough } from "../hooks";

/** "2026-11" → [2026, 11]. */
function ym(month: string): [number, number] {
  return [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
}

/** "2026-11" → the month before it, "2026-10". */
function prevMonth(month: string): string {
  const [y, m] = ym(month);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** "2026-11" → "November 2026". */
function monthName(month: string): string {
  const [y, m] = ym(month);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Owner only: "Mark <last month> salaries paid". Once marked, the worker app shows nothing from that month or earlier
 * (the counts were settled); the admin's screens keep everything. Always offers the last month that has ended —
 * "paid through" covers every month before it, so a forgotten month is never in the way. Undo steps back one month.
 */
export function SalariesPaid() {
  const isOwner = useAuth((s) => s.user?.role === "owner");
  const { data } = usePaidThrough(isOwner);
  const set = useSetPaidThrough();
  if (!isOwner || !data) return null;

  const lastEnded = prevMonth(factoryDay().slice(0, 7));
  const paid = data.month;
  const canMark = !paid || paid < lastEnded;

  const save = async (month: string | null, done: string) => {
    try {
      await set.mutateAsync(month);
      toast.success(done);
    } catch (err) {
      toast.error("Couldn't save", { description: (err as Error).message });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {paid && (
        <span className="text-small text-muted-foreground">
          Paid through {monthName(paid)} ·{" "}
          <button
            type="button"
            className="underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
            disabled={set.isPending}
            onClick={() =>
              save(prevMonth(paid), `Undone — workers see ${monthName(paid)} again in their app`)
            }
          >
            Undo
          </button>
        </span>
      )}
      {canMark && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={set.isPending}>
              <Wallet className="h-4 w-4" aria-hidden /> Mark {monthName(lastEnded).split(" ")[0]} salaries
              paid
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Mark {monthName(lastEnded)} salaries paid?</AlertDialogTitle>
              <AlertDialogDescription>
                Every worker's app stops showing their counts for {monthName(lastEnded)} and earlier. Your
                reports and worker pages here keep the full history. You can undo this.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Not yet</AlertDialogCancel>
              <AlertDialogAction
                type="button"
                onClick={() =>
                  save(lastEnded, `${monthName(lastEnded)} marked paid — workers no longer see it`)
                }
              >
                Mark paid
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
