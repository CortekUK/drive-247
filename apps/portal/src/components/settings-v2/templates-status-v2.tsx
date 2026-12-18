"use client";

/**
 * v2 Settings › Customer messages: one status line per template row, so an
 * operator can tell a configured account from an untouched one without
 * opening each page. v2 ONLY (rendered from the settings page's v2 branch).
 */

import { useState } from "react";
import { EMAIL_TEMPLATE_TYPES_V2 } from "@/lib/email-template-variables";
import { useEmailTemplatesStrict } from "@/hooks/use-template-reads-v2";
import { useTemplateSelection } from "@/hooks/use-agreement-templates";
import { AutoSkeleton } from "@/components/skeleton-v2/auto-skeleton";
import { useSkeletonLoading } from "@/hooks/use-skeleton-loading";

/**
 * A failed status read, with a retry. A plain <button>: this line sits in a row
 * description, outside any read-only fieldset, and retrying a read is not a
 * change, so view-only users can use it too.
 */
function StatusError({ text, onRetry }: { text: string; onRetry: () => Promise<unknown> }) {
  const [retrying, setRetrying] = useState(false);
  return (
    <span role="alert" className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-destructive">
      <span>{text}</span>
      <button
        type="button"
        disabled={retrying}
        onClick={() => {
          setRetrying(true);
          void onRetry().finally(() => setRetrying(false));
        }}
        className="font-medium text-foreground underline underline-offset-2 hover:no-underline disabled:cursor-default disabled:opacity-60"
      >
        {retrying ? "Checking…" : "Try again"}
      </button>
    </span>
  );
}

/**
 * The status line while it is being checked: a line of the same kind, under
 * <AutoSkeleton>, so the bone is as long as the answer will be.
 */
function Pending({ placeholder }: { placeholder: string }) {
  return (
    <AutoSkeleton loading>
      <span role="status" className="mt-0.5 block">
        <span className="sr-only">Checking</span>
        <span aria-hidden>{placeholder}</span>
      </span>
    </AutoSkeleton>
  );
}

export function EmailTemplatesStatusV2() {
  const { data, isError, refetch } = useEmailTemplatesStrict();
  const pending = useSkeletonLoading(!data && !isError);
  if (!data && isError) {
    return <StatusError text="Couldn't check which emails are customized." onRetry={() => refetch()} />;
  }
  if (pending || !data) return <Pending placeholder="All emails use the default wording." />;
  const keys = new Set(data.map((t) => t.template_key));
  const count = EMAIL_TEMPLATE_TYPES_V2.filter((t) => keys.has(t.key)).length;
  return (
    <span className="mt-0.5 block" data-status="email-templates">
      {count === 0 ? "All emails use the default wording." : `${count} of ${EMAIL_TEMPLATE_TYPES_V2.length} emails customized.`}
    </span>
  );
}

export function AgreementTemplateStatusV2() {
  const { activeType, customTemplate, isLoading, error, refetch } = useTemplateSelection("standard");
  const pending = useSkeletonLoading(isLoading);
  if (error) {
    return <StatusError text="Couldn't check which agreement is active." onRetry={() => refetch()} />;
  }
  if (pending) return <Pending placeholder="Customers sign the default agreement." />;
  const custom = activeType === "custom" && !!customTemplate?.template_content?.trim();
  return (
    <span className="mt-0.5 block" data-status="agreement">
      {custom ? "Customers sign your custom agreement." : "Customers sign the default agreement."}
    </span>
  );
}
