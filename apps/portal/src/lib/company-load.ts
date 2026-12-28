/**
 * Why the portal could not read its company (feat-046, spec 02). Pure, so Vitest runs it.
 *
 * "No row" is the only answer that means the address is wrong. Anything else (no
 * internet, a busy database, an expired session) says nothing about the address.
 */
type LoadError = { code?: string | null } | null | undefined;

export const isNoSuchCompany = (error: LoadError): boolean => error?.code === "PGRST116";

/** The request never got a proper answer, so asking again the same way is worth it. */
export const isConnectionProblem = (error: LoadError): boolean =>
  !!error && (!error.code || /^PGRST00\d$/.test(error.code) || error.code === "57014");

/** Ask again after a short wait while the connection is the problem: 3 tries in all. */
export async function askAgain<T extends { error: LoadError }>(
  ask: () => PromiseLike<T>,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((done) => setTimeout(done, ms)),
): Promise<T> {
  let answer = await ask();
  for (const ms of [500, 1500]) {
    if (!isConnectionProblem(answer.error)) break;
    await wait(ms);
    answer = await ask();
  }
  return answer;
}
