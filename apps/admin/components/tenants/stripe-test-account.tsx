'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/sonner';

interface TestAccount {
  id: string;
  label: string;
  klarna: boolean;
}
interface State {
  accounts: TestAccount[];
  current: string | null;
}

async function ask(body: { tenantId: string; action: 'status' | 'use'; accountId?: string }): Promise<State> {
  const { data, error } = await supabase.functions.invoke('stripe-test-account', { body });
  if (!error) return data as State;
  const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
  throw new Error(reason?.error ?? 'The test account could not be read.');
}

/**
 * Which Stripe TEST account Northwind's payments run on (feat-026): the US one
 * for testing Klarna, the UAE one for everything made before it.
 */
export function StripeTestAccount({ tenantId }: { tenantId: string }) {
  const [state, setState] = useState<State | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  const load = useCallback(() => {
    setProblem(null);
    ask({ tenantId, action: 'status' }).then(setState, (e: Error) => setProblem(e.message));
  }, [tenantId]);
  useEffect(load, [load]);

  const use = async (account: TestAccount) => {
    setMoving(account.id);
    try {
      setState(await ask({ tenantId, action: 'use', accountId: account.id }));
      toast.success(`Northwind now uses the ${account.label} test account`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setMoving(null);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <p className="text-sm font-medium">Stripe test account</p>
      {problem ? (
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          {problem}
          <Button size="sm" variant="outline" onClick={load}>Try again</Button>
        </div>
      ) : !state ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {state.accounts.map((account) => {
            const inUse = account.id === state.current;
            return (
              <Button
                key={account.id}
                variant={inUse ? 'default' : 'outline'}
                aria-pressed={inUse}
                disabled={moving !== null}
                onClick={() => !inUse && void use(account)}
                className="h-auto flex-col gap-0.5 py-2.5"
              >
                <span className="flex items-center gap-2">
                  {moving === account.id ? <Loader2 className="size-4 animate-spin" /> : null}
                  {account.label}
                </span>
                <span className="text-xs font-normal opacity-80">{account.klarna ? 'Klarna works' : 'No Klarna'}</span>
              </Button>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Test money only. Saved cards, deposit holds and refunds stay on the account they were made on. Switching to UAE turns Klarna off.
      </p>
    </div>
  );
}
