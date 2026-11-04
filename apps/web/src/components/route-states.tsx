import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { AppIcon } from "./app-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/format";

/** Load failure → Retry (flow 19). Shown in place of a page whose loader failed. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center gap-4 rounded-card bg-wash px-6 py-12 text-center">
      <AppIcon name="circle-alert" className="size-8 text-muted-foreground" />
      <p className="text-intro font-semibold text-ink">Couldn’t load records</p>
      <p className="max-w-md text-body text-muted-foreground">
        SimpleTax’s local service didn’t answer. Check it’s running, then try again. {error ? `(${errorMessage(error)})` : ""}
      </p>
      <Button
        variant="outline"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        <AppIcon name="refresh-cw" />
        Retry
      </Button>
    </div>
  );
}

/** Skeleton while a page's records load: header, summary band, table rows. */
export function RoutePending() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48 bg-wash" />
        <Skeleton className="h-5 w-80 max-w-full bg-wash" />
      </div>
      <Skeleton className="h-28 w-full rounded-card bg-wash" />
      <div className="space-y-2 rounded-card border border-rule p-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-9 w-full bg-wash" />
        ))}
      </div>
    </div>
  );
}
