import type { FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { ApiError } from "@simple-tax/registry";

/**
 * Shared form plumbing for the create/edit pages: collects the form into an
 * object, sends it (plus any selected files) through the registry client and
 * invalidates the router so loaders refetch.
 */
export function useFormSubmit() {
  const router = useRouter();

  return async function submit(
    event: FormEvent<HTMLFormElement>,
    send: (fields: Record<string, unknown>, files: File[]) => Promise<unknown>,
    after?: () => void,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const fields: Record<string, unknown> = {};
    for (const [key, value] of data.entries()) {
      if (value instanceof File) continue;
      if (!(key in fields)) fields[key] = value;
    }
    const files = [...data.getAll("files")].filter((f): f is File => f instanceof File && f.size > 0);

    try {
      await send(fields, files);
      form.reset();
      await router.invalidate();
      after?.();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : String(err);
      alert(message);
    }
  };
}

export async function runMutation(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    const message =
      err instanceof ApiError ? err.message : err instanceof Error ? err.message : String(err);
    alert(message);
  }
}
