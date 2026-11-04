import { z } from "zod";
import { routes, type Routes } from "./routes.js";

type OutputOf<K extends keyof Routes> =
  Routes[K]["response"] extends z.ZodType<infer O> ? O : never;
type ParamOf<K extends keyof Routes> =
  Routes[K] extends { params: z.ZodType<infer P> } ? P : undefined;
type QueryOf<K extends keyof Routes> =
  Routes[K] extends { query: z.ZodType<infer Q> } ? Q : undefined;
type BodyOf<K extends keyof Routes> =
  Routes[K] extends { body: z.ZodType<infer B> } ? B : undefined;
type FieldsOf<K extends keyof Routes> =
  Routes[K] extends { fields: z.ZodType<infer F> } ? F : undefined;

export type CallInput<K extends keyof Routes> = {
  params?: ParamOf<K>;
  query?: QueryOf<K>;
  body?: BodyOf<K>;
  /** Form field values for multipart routes. */
  fields?: FieldsOf<K>;
  /** Receipt files for multipart routes (`files` part name from the route def). */
  files?: Array<File>;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** The parsed error body, e.g. `{ attemptsLeft, retryAfterMs }` from unlock. */
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/**
 * The one HTTP client used by the frontend. Requests are shaped by the route
 * definitions and every response is re-validated against its schema, so a
 * backend drift fails loudly instead of rendering nonsense.
 */
export type ClientOptions = {
  /** Unlocked session id, sent as `x-session-id`. Held in memory only. */
  getSessionId?: () => string | null;
  /** Called on 401 from a guarded route (session expired or API restarted). */
  onLocked?: () => void;
};

export function createApiClient(baseUrl: string, options: ClientOptions = {}) {
  const auth = (): Record<string, string> => {
    const id = options.getSessionId?.();
    return id ? { "x-session-id": id } : {};
  };
  return {
    async call<K extends keyof Routes>(key: K, input: CallInput<K> = {}): Promise<OutputOf<K>> {
      const def = routes[key];
      const filled = def.path.replace(/:(\w+)/g, (_, name: string) =>
        encodeURIComponent(String((input.params as Record<string, unknown>)?.[name] ?? "")),
      );
      const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
      const url = new URL(filled, base);

      const query = input.query as Record<string, unknown> | undefined;
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
        }
      }

      let res: Response;
      if ("fields" in def) {
        const fd = new FormData();
        for (const [k, v] of Object.entries((input.fields ?? {}) as Record<string, unknown>)) {
          if (v === undefined) continue;
          fd.append(k, v === null ? "" : String(v));
        }
        for (const f of input.files ?? []) fd.append("files", f, f.name);
        res = await fetch(url, { method: def.method, body: fd, headers: auth() });
      } else if (input.body !== undefined) {
        res = await fetch(url, {
          method: def.method,
          headers: { "content-type": "application/json", ...auth() },
          body: JSON.stringify(input.body),
        });
      } else {
        res = await fetch(url, { method: def.method, headers: auth() });
      }

      if (!res.ok) {
        let message = `${res.status} ${res.statusText}`;
        let data: Record<string, unknown> = {};
        try {
          data = (await res.json()) as Record<string, unknown>;
          if (typeof data.message === "string") message = data.message;
        } catch {
          // not json — keep the status line
        }
        if (res.status === 401 && options.getSessionId?.()) options.onLocked?.();
        throw new ApiError(res.status, message, data);
      }

      const data = await res.json();
      return def.response.parse(data) as OutputOf<K>;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
