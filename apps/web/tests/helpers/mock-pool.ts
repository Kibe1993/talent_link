import { vi } from "vitest";

export type QueryHandler = (params: unknown[]) => unknown[];

interface Handler {
  match: RegExp | string;
  respond: QueryHandler;
  calls: unknown[][];
}

export class FakePool {
  private handlers: Handler[] = [];
  public query = vi.fn(async (text: string, params: unknown[] = []): Promise<unknown[]> => {
    for (const h of this.handlers) {
      const matched =
        typeof h.match === "string" ? text.includes(h.match) : h.match.test(text);
      if (matched) {
        h.calls.push(params);
        return h.respond(params);
      }
    }
    return [];
  });

  public transaction = vi.fn(
    async <T>(callback: (tx: { query: FakePool["query"] }) => Promise<T>): Promise<T> => {
      return callback({ query: this.query });
    },
  );

  public ping = vi.fn(async (): Promise<boolean> => true);

  when(match: RegExp | string, respond: QueryHandler | unknown[]): this {
    const handler: Handler = {
      match,
      respond: Array.isArray(respond) ? () => respond : (respond as QueryHandler),
      calls: [],
    };
    this.handlers.push(handler);
    return this;
  }

  callsFor(match: RegExp | string): unknown[][] {
    const h = this.handlers.find((h) =>
      typeof match === "string" ? h.match === match : h.match === match,
    );
    return h?.calls ?? [];
  }

  reset(): void {
    this.handlers = [];
    this.query.mockClear();
    this.transaction.mockClear();
    this.ping.mockClear();
  }
}

export function createFakePool(): FakePool {
  return new FakePool();
}