/**
 * One read of the company record for everybody who asks at the same moment (feat-047, 01.2).
 *
 * A dozen parts of a page each need a few columns of the same row, and each asked for
 * them alone. Here the ones that ask within a few milliseconds share one read. Nothing
 * is kept afterwards: each part keeps its own cache and its own refresh, so a change
 * still shows wherever it did before.
 *
 * Pure: no imports, so Vitest runs it.
 */
export type CompanyAnswer = { data: any; error: any };
type Ask = (companyId: string, columns: string) => PromiseLike<CompanyAnswer>;
type Asker = { columns: string; done: (a: CompanyAnswer) => void; failed: (e: unknown) => void };

export const splitColumns = (columns: string): string[] => columns.split(",").map((c) => c.trim()).filter(Boolean);

export function makeCompanyReader(ask: Ask, waitMs = 15) {
  const waiting = new Map<string, Asker[]>();

  const alone = (companyId: string, asker: Asker) => Promise.resolve(ask(companyId, asker.columns)).then(asker.done, asker.failed);

  async function send(companyId: string) {
    const askers = waiting.get(companyId) ?? [];
    waiting.delete(companyId);
    if (askers.length === 1) return void alone(companyId, askers[0]);
    const columns = [...new Set(askers.flatMap((a) => splitColumns(a.columns)))].join(", ");
    try {
      const answer = await ask(companyId, columns);
      // One column nobody may read refuses the whole row. Then each asks for its own,
      // as before, so one part's problem never reaches another.
      if (answer.error) askers.forEach((a) => void alone(companyId, a));
      else askers.forEach((a) => a.done(answer));
    } catch {
      askers.forEach((a) => void alone(companyId, a));
    }
  }

  return (companyId: string, columns: string): Promise<CompanyAnswer> =>
    new Promise((done, failed) => {
      const askers = waiting.get(companyId);
      if (askers) return void askers.push({ columns, done, failed });
      waiting.set(companyId, [{ columns, done, failed }]);
      setTimeout(() => void send(companyId), waitMs);
    });
}
