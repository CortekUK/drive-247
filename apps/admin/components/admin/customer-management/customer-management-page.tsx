'use client';

/**
 * Customer Management Service — the three scheduled operator emails.
 *
 * ── THE SUB-TABS ARE IN THE SIDEBAR, NOT ACROSS THE TOP ─────────────────────
 *
 * Asked for Sep 25 2026 and already the house pattern: a page's own sections
 * live in the navigation rail (components/admin/sidebar-sections.tsx), which is
 * how Northwind's rail works and how /admin/promo-codes carries its five. So
 * the brief's three sub-tabs are registered rather than rendered as a
 * `TabsList`, and they appear under this page's nav entry.
 *
 * ── WHAT THE MODULE IS ──────────────────────────────────────────────────────
 *
 * Three automations that nothing on the platform sends today — there is no drip
 * engine anywhere in supabase/functions and nothing warns an operator before a
 * renewal charge. The runner (`customer-management-run`) does the work on a
 * minutely cron; this page is where its timelines, its copy, its audience and
 * its rehearsal mode are set, and where its log is read.
 *
 * It is deliberately NOT part of lib/notifications-v2/, which is a switchboard
 * over mail the codebase already sends and requires `evidence` (file:line) for
 * every entry. These three have no existing sender to point at.
 */

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2, MailCheck } from 'lucide-react';

import { useAuthStore } from '@/store/authStore';
import { useRegisterSidebarSections } from '@/components/admin/sidebar-sections';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { AUTOMATIONS } from '@/lib/customer-management/catalog';
import { loadSettings, loadSteps, NotInstalledError } from '@/lib/customer-management/api';
import type {
  AutomationId,
  CustomerManagementSettings,
  CustomerManagementStep,
} from '@/lib/customer-management/types';

import { AutomationTab } from './automation-tab';
import { CancellationsTab } from './cancellations-tab';
import { RetentionOffersTab } from './retention-offers-tab';
import { LifecycleCheckinsTab } from './lifecycle-checkins-tab';
import { WebinarPollTab } from './webinar-poll-tab';
import { MarketingEmailsTab } from './marketing-emails-tab';
import { WebinarsTab } from './webinars-tab';
import { MilestonesTab } from './milestones-tab';
import { AbandonedRecoveryTab } from './abandoned-recovery-tab';
import { NpsProgramTab } from './nps-program-tab';
import { SundayNewsletterTab } from './sunday-newsletter-tab';
import { AdvisoryBoardTab } from './advisory-board-tab';
import { PausingAccountsTab } from './pausing-accounts-tab';
import { TestimonialsTab } from './testimonials-tab';
import { CreatorRewardsTab } from './creator-rewards-tab';
import { TenureRewardsTab } from './tenure-rewards-tab';
import { CustomDomainTab } from './custom-domain-tab';
import { OnboardingCallsTab } from './onboarding-calls-tab';
import { SignupsTab } from './signups-tab';
import { ScopeCard } from './scope-card';
import { CustomerHealthTab } from './customer-health-tab';
import { HealthGroupsTab } from './health-groups-tab';
import { LogRailLayout } from './log-rail';
import { SendLog } from './logs-table';
import { PAGE_DESCRIPTION } from '@/components/admin/header-buttons';
import { cn } from '@/lib/utils';

type Section = AutomationId | 'cancellations' | 'retention' | 'lifecycle' | 'poll' | 'marketing' | 'webinars' | 'milestones' | 'abandoned' | 'nps' | 'newsletter' | 'advisory' | 'pausing' | 'testimonials' | 'rewards' | 'tenure' | 'domain' | 'health' | 'onboarding-calls' | 'signup-list';

const SECTION_IDS = new Set<string>([
  'health', 'cancellations', 'retention', 'lifecycle', 'poll', 'marketing', 'webinars', 'milestones',
  'abandoned', 'nps', 'newsletter', 'advisory', 'pausing', 'testimonials', 'rewards', 'tenure', 'domain', 'onboarding-calls', 'signup-list',
  ...AUTOMATIONS.map((a) => a.id),
]);

/**
 * Descriptions a size down on every tab (owner, Oct 23 2026): the card
 * descriptions and the line under each tab's own heading, 13px instead of 14.
 * Set once here rather than in each of the twenty tabs.
 */
const SMALLER_DESCRIPTIONS = '[&_[data-slot=card-description]]:text-[13px] [&_h1+p]:text-[13px]';

/**
 * Phones: CardTitle's default 24px wraps "Who receives these emails" onto two
 * lines in a 300px card, so titles still at that default step down to 20px.
 * Titles a tab already sized (`text-lg` …) no longer carry `text-2xl` after
 * tailwind-merge, so they are left alone.
 */
const PHONE_CARD_TITLES = 'max-md:[&_h3.text-2xl]:text-xl';

export function CustomerManagementPage() {
  return (
    <div className={`${SMALLER_DESCRIPTIONS} ${PHONE_CARD_TITLES}`}>
      <CustomerManagementSections />
    </div>
  );
}

function CustomerManagementSections() {
  const { user } = useAuthStore();
  const canEdit = !!user?.is_super_admin;

  /** The three automations, the Cancellations report and the retention offers. */
  // `?section=` opens one section directly (the old /admin/customer-health
  // route redirects to `?section=health`).
  const requested = useSearchParams().get('section');
  const [tab, setTab] = useState<Section>(
    requested && SECTION_IDS.has(requested) ? (requested as Section) : 'signup',
  );
  const [settings, setSettings] = useState<CustomerManagementSettings | null>(null);
  const [steps, setSteps] = useState<CustomerManagementStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [notInstalled, setNotInstalled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useRegisterSidebarSections(
    '/admin/customer-management',
    [
      // 0–100 per company: who might leave, so someone calls them first.
      { id: 'health', label: 'Customer Health Score' },
      // Everyone who signed up on drive-247.com, finished or not, with their
      // phone and answers (Bryan, 2026-11-25).
      { id: 'signup-list', label: 'Signups' },
      ...AUTOMATIONS.map((a) => ({ id: a.id, label: a.label })),
      { id: 'cancellations', label: 'Cancellations' },
      { id: 'retention', label: 'Tiered retention offers' },
      { id: 'lifecycle', label: 'Lifecycle check-ins' },
      { id: 'onboarding-calls', label: 'Onboarding calls' },
      { id: 'poll', label: 'Webinar Poll' },
      { id: 'marketing', label: 'Marketing Instructions Emails' },
      { id: 'webinars', label: 'Webinars' },
      { id: 'milestones', label: 'Milestone Celebrations' },
      { id: 'abandoned', label: 'Abandoned Recovery' },
      { id: 'nps', label: 'NPS Program' },
      { id: 'newsletter', label: 'Sunday Newsletter' },
      { id: 'advisory', label: 'Advisory Board' },
      { id: 'pausing', label: 'Pausing Accounts' },
      { id: 'testimonials', label: 'Testimonials' },
      { id: 'rewards', label: 'Rewards' },
      { id: 'tenure', label: 'Tenure Rewards' },
      { id: 'domain', label: 'Custom Domain' },
    ],
    tab,
    (id) => setTab(id as Section),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextSettings, nextSteps] = await Promise.all([loadSettings(), loadSteps()]);
      setSettings(nextSettings);
      setSteps(nextSteps);
      setNotInstalled(false);
    } catch (e) {
      if (e instanceof NotInstalledError) setNotInstalled(true);
      else setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshSteps = useCallback(async () => {
    try {
      setSteps(await loadSteps());
    } catch {
      /* The toast on the failing action already said so. */
    }
  }, []);

  // The report needs none of the email settings, so it never waits on them
  // (or on the module being installed).
  if (tab === 'health') {
    // feat-009: the three groups first, the 0–100 score underneath.
    return (
      <div className="space-y-10">
        <HealthGroupsTab />
        <CustomerHealthTab />
      </div>
    );
  }
  if (tab === 'signup-list') {
    return <SignupsTab />;
  }
  if (tab === 'cancellations') {
    return <CancellationsTab canEdit={canEdit} />;
  }
  if (tab === 'retention') {
    return <RetentionOffersTab canEdit={canEdit} />;
  }
  if (tab === 'lifecycle') {
    return <LifecycleCheckinsTab canEdit={canEdit} />;
  }
  if (tab === 'poll') {
    return <WebinarPollTab canEdit={canEdit} />;
  }
  if (tab === 'marketing') {
    return <MarketingEmailsTab canEdit={canEdit} />;
  }
  if (tab === 'webinars') {
    return <WebinarsTab canEdit={canEdit} />;
  }
  if (tab === 'milestones') {
    return <MilestonesTab canEdit={canEdit} />;
  }
  if (tab === 'abandoned') {
    return <AbandonedRecoveryTab canEdit={canEdit} />;
  }
  if (tab === 'nps') {
    return <NpsProgramTab canEdit={canEdit} />;
  }
  if (tab === 'newsletter') {
    return <SundayNewsletterTab canEdit={canEdit} />;
  }
  if (tab === 'advisory') {
    return <AdvisoryBoardTab canEdit={canEdit} />;
  }
  if (tab === 'pausing') {
    return <PausingAccountsTab canEdit={canEdit} />;
  }
  if (tab === 'testimonials') {
    return <TestimonialsTab canEdit={canEdit} />;
  }
  if (tab === 'rewards') {
    return <CreatorRewardsTab canEdit={canEdit} />;
  }
  if (tab === 'tenure') {
    return <TenureRewardsTab canEdit={canEdit} />;
  }
  if (tab === 'domain') {
    return <CustomDomainTab canEdit={canEdit} />;
  }
  if (tab === 'onboarding-calls') {
    return <OnboardingCallsTab canEdit={canEdit} />;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  /*
   * The migration is written and deliberately not applied, so this is the
   * normal state on a fresh database rather than an error. Naming the file
   * beats "Something went wrong" — it is the next thing the reader has to do.
   */
  if (notInstalled) {
    return (
      <div className="space-y-6">
        <Header />
        <Card>
          <CardHeader>
            <CardTitle>Not installed yet</CardTitle>
            <CardDescription>
              This module needs its tables before it can do anything.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Run{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                supabase/migrations/PENDING_20261006_customer_management_service.sql.txt
              </code>{' '}
              against the database, then deploy{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">customer-management-run</code>.
            </p>
            <p>
              Applying it sends nothing on its own: it creates the tables, seeds the default
              emails, and leaves the audience set to the Northwind rehearsal tenant. The cron
              schedule at the foot of that file is commented out, because the moment to start
              mailing operators is a decision rather than a side effect of running a migration.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="space-y-6">
        <Header />
        <Card>
          <CardHeader>
            <CardTitle>Could not load</CardTitle>
            <CardDescription>{error || 'No settings row.'}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Header />

      {!canEdit && (
        <p className="text-sm text-muted-foreground">
          Read-only: changing these needs a super admin account.
        </p>
      )}

      {/* The log is the right-hand column (log-rail.tsx), beside the audience and the timeline. */}
      <LogRailLayout rail={<SendLog automation={tab} />}>
        <div className="space-y-6">
          <ScopeCard settings={settings} canEdit={canEdit} onChange={setSettings} />

          <AutomationTab
            automation={tab}
            steps={steps}
            settings={settings}
            canEdit={canEdit}
            onSettingsChange={setSettings}
            onStepsChange={refreshSteps}
          />
        </div>
      </LogRailLayout>
    </div>
  );
}

function Header() {
  return (
    <div className="space-y-1">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Customer Management Service</h1>
      <p className={cn('text-[13px] text-muted-foreground', PAGE_DESCRIPTION)}>
        Scheduled emails to operators.
      </p>
    </div>
  );
}
