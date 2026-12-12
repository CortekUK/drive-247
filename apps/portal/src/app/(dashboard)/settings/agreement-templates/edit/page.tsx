'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft,
  Save,
  Loader2,
  Eye,
  Edit3,
  RotateCcw,
  Lock,
} from 'lucide-react';

import {
  useTemplateSelection,
  type TemplateType,
  type TemplateCategory,
  DEFAULT_TEMPLATE_NAME,
  CUSTOM_TEMPLATE_NAME,
} from '@/hooks/use-agreement-templates';
import { getDefaultTemplateForCategory } from '@/lib/default-agreement-template';
import {
  getSampleData,
  replaceVariables,
} from '@/lib/template-variables';
import { stripUnresolvedPlaceholders } from '@/lib/unresolved-placeholders';
import { toast } from '@/hooks/use-toast';
import { TipTapEditor } from '@/components/settings/tiptap-editor';
import { useTenant } from '@/contexts/TenantContext';
import { useV2 } from '@/lib/v2-context';
import { injectAgreementClauses } from '@/lib/agreement-injection';
import { BONZAH_INSURANCE_ADDENDUM_HTML } from '@/lib/bonzah-addendum';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes-warning';
import { UnsavedChangesDialog } from '@/components/shared/unsaved-changes-dialog';
import { AgreementTemplateEditorV2 } from '@/components/settings-v2/agreement-templates-v2';
import { SettingsSectionSkeleton } from '@/components/settings-v2/section-states';
const DEPOSIT_CLAUSE_SAMPLE = "<h2>Security deposit</h2><p>A refundable security deposit of <strong>$200.00</strong> is charged to the Renter&rsquo;s payment method at the start of the rental period. This is a charge, not a temporary authorisation hold. It is refunded after the vehicle is returned and inspected, less any deductions.</p>";


const PLATFORM_DISCLAIMER_HTML = `<hr style="margin: 24px 0; border-color: #e5e7eb;" /><p><strong>Platform Disclaimer</strong></p><p>The parties acknowledge that Drive247 is a software platform operated by Cortek Systems Ltd, which provides technology services solely to facilitate booking, documentation, and administrative processes for vehicle rental companies.</p><p>Drive247 and Cortek Systems Ltd are not a party to this Rental Agreement and do not own, lease, manage, insure, or control any vehicles listed on the platform.</p><p>All contractual obligations, responsibilities, and liabilities relating to the rental transaction, including vehicle condition, insurance coverage, payment collection, disputes, and claims, exist solely between the Rental Company and the Renter.</p><p>Drive247 and Cortek Systems Ltd shall have no liability for any losses, damages, claims, disputes, or obligations arising from or relating to this rental transaction, the performance of either party, or any third-party services integrated into the platform.</p>`;

export default function EditAgreementTemplatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const templateType = (searchParams.get('type') as TemplateType) || 'default';
  const categoryParam = searchParams.get('category');
  const templateCategory: TemplateCategory = categoryParam === 'payg' || categoryParam === 'extension' ? categoryParam : 'standard';

  const {
    defaultTemplate,
    customTemplate,
    isLoading,
    updateContentAsync,
    isUpdating,
    resetDefaultAsync,
    isResetting,
  } = useTemplateSelection(templateCategory);

  const [templateContent, setTemplateContent] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const { tenant } = useTenant();
  // v2 chrome (northwind only; fails closed to v1). Used only to put this page's
  // header on the sidebar switch's row at md; every other tenant renders the
  // classes it did before. Above the early returns, as every hook must be.
  const v2Chrome = useV2('chrome');
  // Agreements v2 (northwind only; fails closed to v1): templates are edited on
  // the Agreements tab, so this route sends v2 there. v1 is unchanged.
  const v2Agreements = useV2('agreements');
  useEffect(() => {
    if (v2Agreements) router.replace('/agreements?view=templates');
  }, [v2Agreements, router]);
  const sampleData = getSampleData();

  const currentTemplate = templateType === 'default' ? defaultTemplate : customTemplate;
  const templateName = templateType === 'default' ? DEFAULT_TEMPLATE_NAME : CUSTOM_TEMPLATE_NAME;
  const isDefault = templateType === 'default';
  const categoryLabel =
    templateCategory === 'payg'
      ? 'Pay As You Go'
      : templateCategory === 'extension'
        ? 'Extension'
        : 'Standard';

  const defaultContentForCategory = getDefaultTemplateForCategory(templateCategory);

  // Load template content when data is available
  useEffect(() => {
    if (!isLoading && !loaded) {
      if (currentTemplate && currentTemplate.template_content) {
        // Template exists in database with content, use it
        setTemplateContent(currentTemplate.template_content);
      } else if (isDefault) {
        // Default template - use category-specific default content from codebase
        setTemplateContent(defaultContentForCategory);
      } else {
        // Custom template - start blank
        setTemplateContent('');
      }
      setLoaded(true);
    }
  }, [currentTemplate, loaded, isLoading, isDefault, defaultContentForCategory]);

  // Track changes
  useEffect(() => {
    if (loaded) {
      const originalContent = currentTemplate?.template_content || (isDefault ? defaultContentForCategory : '');
      setHasChanges(templateContent !== originalContent);
    }
  }, [templateContent, currentTemplate, loaded, isDefault, defaultContentForCategory]);

  // Save content without navigation (for unsaved changes warning)
  const saveContent = async (): Promise<boolean> => {
    if (!templateContent.trim()) {
      toast({ title: 'Error', description: 'Template content cannot be empty', variant: 'destructive' });
      return false;
    }
    try {
      await updateContentAsync({ type: templateType, content: templateContent });
      setHasChanges(false);
      return true;
    } catch {
      return false;
    }
  };

  const {
    isDialogOpen,
    confirmLeave,
    saveAndLeave,
    cancelLeave,
    isSaving: isSavingNav,
  } = useUnsavedChangesWarning({ hasChanges: hasChanges && !v2Chrome, onSave: saveContent });

  const handleSave = async () => {
    const success = await saveContent();
    if (success) {
      router.push(`/settings/agreement-templates${templateCategory !== 'standard' ? `?category=${templateCategory}` : ''}`);
    }
  };

  const handleReset = async () => {
    if (isDefault) {
      try {
        await resetDefaultAsync();
        setTemplateContent(defaultContentForCategory);
        setHasChanges(false);
      } catch (error) {
        // Error handled by hook
      }
    }
  };

  const handleContentChange = (content: string) => {
    setTemplateContent(content);
  };

  // Preview what will actually be SENT, not just the stored template. The
  // Bonzah addendum is spliced in at render time for Bonzah-enabled tenants, so
  // a preview that skipped injection showed no addendum while the real PDF had
  // one — and an operator "fixing" that by pasting the clause in by hand would
  // get it twice, since the idempotency guard looks for the placeholder, not
  // the prose. Mileage/terms stay out of the preview: those depend on a
  // specific rental, which the template editor has no concept of.
  const isBonzahTenant = tenant?.integration_bonzah === true;
  // Preview mirrors what a charged-deposit tenant will actually sign.
  const isChargedDepositTenant = (tenant as any)?.deposit_charge_enabled === true;
  // Anything nothing fills in goes out blank, so it shows blank here too.
  const previewContent = stripUnresolvedPlaceholders(replaceVariables(
    injectAgreementClauses(templateContent, {
      hasMileage: false,
      hasTerms: false,
      hasBonzahAddendum: isBonzahTenant,
      hasDepositClause: isChargedDepositTenant,
      // This preview promises to show what the customer will actually sign, so
      // it must show the collection/return block the send path injects into
      // templates that predate the time placeholders. Unconditionally true here
      // because a preview has no rental to check for a real handover — the send
      // path still gates on one existing.
      hasHandoverTimes: true,
    }),
    { ...sampleData, bonzah_insurance_addendum: isBonzahTenant ? BONZAH_INSURANCE_ADDENDUM_HTML : '', deposit_terms_clause: isChargedDepositTenant ? DEPOSIT_CLAUSE_SAMPLE : '' },
  )).html
    .replace(
      /\{\{@sig1\}\}/g,
      '<span style="display:inline-block;border:2px dashed #6366f1;border-radius:6px;padding:8px 24px;color:#6366f1;font-size:12px;font-weight:600;background:#eef2ff;">Signature</span>'
    )
    .replace(
      /\{\{@date1\}\}/g,
      '<span style="display:inline-block;border:2px dashed #2563eb;border-radius:6px;padding:4px 16px;color:#2563eb;font-size:12px;font-weight:600;background:#eff6ff;">Date Signed</span>'
    )
    .replace(
      /\{\{@init1\}\}/g,
      '<span style="display:inline-block;border:2px dashed #d97706;border-radius:6px;padding:4px 16px;color:#d97706;font-size:12px;font-weight:600;background:#fffbeb;">Initials</span>'
    );
  const isSaving = isUpdating;

  if (v2Agreements) return <SettingsSectionSkeleton variant="form" rows={3} label="Opening agreement templates" />;

  // v2 (northwind): the editor rebuilt on the state kit. After every hook above.
  if (v2Chrome) {
    return <AgreementTemplateEditorV2 disclaimerHtml={PLATFORM_DISCLAIMER_HTML} depositClauseSample={DEPOSIT_CLAUSE_SAMPLE} />;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // v2, md and up (switch row alignment): <main> starts at y=50. 14px of top
  // padding here plus a 14px header top (16 in v1) puts the header's top edge on
  // the top bar's bottom (64) and centres the 28px title line at 64 + 14 + 14 =
  // 92, the sidebar switch's row. The height is re-derived for that start: the
  // viewport less 50 above and main's 16px bottom padding, so 100vh - 66px with
  // the padding inside. The old 100vh - 4rem ran 32px past the viewport under
  // the v2 top bar. v1 keeps both class strings byte for byte.
  return (
    <div className={`h-[calc(100vh-4rem)] flex flex-col${v2Chrome ? ' md:h-[calc(100vh-66px)] md:pt-[14px]' : ''}`}>
      {/* Header */}
      <div className={`flex items-center justify-between px-6 py-4 border-b bg-background${v2Chrome ? ' md:pt-[14px]' : ''}`}>
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push(`/settings/agreement-templates${templateCategory !== 'standard' ? `?category=${templateCategory}` : ''}`)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2">
              Edit {categoryLabel} {templateName}
              {hasChanges && (
                <Badge variant="secondary" className="text-xs">Unsaved changes</Badge>
              )}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isDefault
                ? `Customize the ${
                    templateCategory === 'payg'
                      ? 'pay-as-you-go'
                      : templateCategory === 'extension'
                        ? 'extension'
                        : 'standard rental'
                  } agreement template`
                : `Create your own custom ${
                    templateCategory === 'payg'
                      ? 'pay-as-you-go'
                      : templateCategory === 'extension'
                        ? 'extension'
                        : 'rental'
                  } agreement`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isDefault && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" disabled={isResetting}>
                  {isResetting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Reset to Original
                    </>
                  )}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset Default Template?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will restore the default template to its original content.
                    Any customizations you've made will be lost.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleReset}>
                    Reset Template
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button variant="outline" onClick={() => router.push(`/settings/agreement-templates${templateCategory !== 'standard' ? `?category=${templateCategory}` : ''}`)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving || !hasChanges}>
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Template
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Editor and Preview - Side by Side */}
      <div className="flex-1 grid grid-cols-2 min-h-0 overflow-hidden">
        {/* Editor */}
        <div className="flex flex-col border-r overflow-hidden">
          <div className="px-4 py-2 border-b bg-muted/30 flex items-center gap-2">
            <Edit3 className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Editor</span>
          </div>
          <div className="flex-1 overflow-auto flex flex-col min-h-0">
            <div className="flex-1 overflow-hidden">
              <TipTapEditor
                content={templateContent}
                onChange={handleContentChange}
                placeholder="Start typing your agreement template..."
              />
            </div>
            {/* Fixed platform disclaimer — read-only, cannot be deleted */}
            <div className="border-t bg-muted/20 px-4 py-3">
              <div className="flex items-center gap-1.5 mb-2">
                <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Platform Disclaimer · Fixed
                </span>
              </div>
              <div className="text-xs text-muted-foreground space-y-1.5 select-none">
                <p>The parties acknowledge that Drive247 is a software platform operated by Cortek Systems Ltd, which provides technology services solely to facilitate booking, documentation, and administrative processes for vehicle rental companies.</p>
                <p>Drive247 and Cortek Systems Ltd are not a party to this Rental Agreement and do not own, lease, manage, insure, or control any vehicles listed on the platform.</p>
                <p>All contractual obligations, responsibilities, and liabilities relating to the rental transaction, including vehicle condition, insurance coverage, payment collection, disputes, and claims, exist solely between the Rental Company and the Renter.</p>
                <p>Drive247 and Cortek Systems Ltd shall have no liability for any losses, damages, claims, disputes, or obligations arising from or relating to this rental transaction, the performance of either party, or any third-party services integrated into the platform.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Preview */}
        <div className="flex flex-col overflow-hidden">
          <div className="px-4 py-2 border-b bg-muted/30 flex items-center gap-2">
            <Eye className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Preview</span>
            <Badge variant="secondary" className="text-xs">Sample Data</Badge>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-6 preview-content">
              {templateContent ? (
                <div
                  className="prose prose-sm max-w-none dark:prose-invert"
                  dangerouslySetInnerHTML={{ __html: previewContent }}
                />
              ) : (
                <p className="text-muted-foreground italic">Start typing to see preview...</p>
              )}
              {/* Fixed platform disclaimer always visible in preview */}
              <div
                className="prose prose-sm max-w-none dark:prose-invert mt-0"
                dangerouslySetInnerHTML={{ __html: PLATFORM_DISCLAIMER_HTML }}
              />
            </div>
          </ScrollArea>
        </div>
      </div>

      <UnsavedChangesDialog
        open={isDialogOpen}
        onCancel={cancelLeave}
        onDiscard={confirmLeave}
        onSave={saveAndLeave}
        isSaving={isSavingNav}
      />

      {/* Preview Styles */}
      <style jsx global>{`
        .preview-content h1 {
          font-size: 1.75rem;
          font-weight: 700;
          margin-bottom: 0.75rem;
          margin-top: 0;
        }
        .preview-content h2 {
          font-size: 1.375rem;
          font-weight: 600;
          margin-bottom: 0.5rem;
          margin-top: 1.25rem;
          padding-bottom: 0.25rem;
          border-bottom: 1px solid hsl(var(--border));
        }
        .preview-content h3 {
          font-size: 1.125rem;
          font-weight: 600;
          margin-bottom: 0.5rem;
          margin-top: 1rem;
        }
        .preview-content p {
          margin-bottom: 0.5rem;
        }
        .preview-content ul {
          padding-left: 1.5rem;
          margin-bottom: 0.75rem;
          list-style-type: disc;
        }
        .preview-content ol {
          padding-left: 1.5rem;
          margin-bottom: 0.75rem;
          list-style-type: decimal;
        }
        .preview-content li {
          margin-bottom: 0.25rem;
        }
        .preview-content hr {
          border: none;
          border-top: 1px solid hsl(var(--border));
          margin: 1rem 0;
        }
        .preview-content table {
          border-collapse: collapse;
          margin: 0.75rem 0;
          width: 100%;
        }
        .preview-content th, .preview-content td {
          border: 1px solid hsl(var(--border));
          padding: 0.5rem 0.75rem;
          text-align: left;
        }
        .preview-content th {
          background-color: hsl(var(--muted));
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
