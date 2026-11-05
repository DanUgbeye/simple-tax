import { createFileRoute, redirect } from "@tanstack/react-router";

/** Salary merged into Income (spec §9): each employer is now an income source. */
export const Route = createFileRoute("/_app/salary/")({
  validateSearch: (search: Record<string, unknown>) => (search.year != null ? { year: Number(search.year) } : {}) as { year?: number },
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/income", search });
  },
});
