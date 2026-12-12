// A stand-in for the database: each table answers with fixed rows, and every read and write is listed.
type Answer = { data: unknown; error?: unknown };

export function fakeDb(tables: Record<string, Answer>) {
  const log: string[] = [];
  const from = (table: string) => {
    const answer = { data: tables[table]?.data ?? null, error: tables[table]?.error ?? null };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = { then: (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok) };
    for (const m of ["select", "eq", "is", "gt", "not", "maybeSingle"]) q[m] = () => q;
    q.in = (column: string, values: string[]) => (log.push(`${column} in ${values.join(",")}`), q);
    q.update = (row: unknown) => (log.push(`update ${JSON.stringify(row)}`), q);
    log.push(table);
    return q;
  };
  return { db: { from }, log };
}
