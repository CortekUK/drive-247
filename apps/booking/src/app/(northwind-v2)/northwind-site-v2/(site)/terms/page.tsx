import { pageMetadata } from '@nw/lib/cms/metadata';
import { LegalPage } from '@nw/site-v2/sections/legal-page';

/** Northwind booking site v2 — /terms. */

export function generateMetadata() {
  return pageMetadata('terms', 'Terms & Conditions');
}

export default function TermsPage() {
  return (
    <>
      <LegalPage slug="terms" sectionKey="terms_content" fallbackTitle="Terms & Conditions" />
    </>
  );
}
