'use client';

/**
 * Northwind booking site v2 — the contact form, in the `.pv2` language.
 *
 * The rules are the current form's, imported rather than copied: the vehicle
 * choices, the zod schema, the empty values and the submit all come from
 * `components/forms/contact-form-logic.ts`, so both versions accept and send
 * exactly the same thing. Only the markup is new.
 *
 * Outcomes are stated in the card itself (a sent panel, or a line above the
 * button), not toasted: no `<Toaster />` is mounted on the public site, so a
 * toast would be a message nobody sees.
 */

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Check, ChevronDown } from 'lucide-react-nw';

import { Button } from '@nw/components/ui/button';
import { useTenant } from '@nw/contexts/TenantContext';
import {
  CONTACT_DEFAULT_VALUES,
  VEHICLE_OPTIONS,
  contactSchema,
  submitContact,
  type ContactValues,
} from '@nw/components/forms/contact-form-logic';
import { Editable, cmsFields, cmsSection } from '@nw/lib/cms/editable';
import { cn } from '@nw/lib/utils';
import { CONTACT_FORM_COPY } from '@nw/site-v2/forms/contact-form-copy';
import { CARD, FIELD, FIELD_LABEL } from '@nw/site-v2/kit';

type FormCopy = typeof CONTACT_FORM_COPY;

export function ContactForm({ copy = CONTACT_FORM_COPY, editing = false }: { copy?: FormCopy; editing?: boolean }) {
  const { tenant } = useTenant();
  const [submitted, setSubmitted] = useState(false);
  const [failed, setFailed] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: CONTACT_DEFAULT_VALUES,
  });

  async function onSubmit(values: ContactValues) {
    setFailed(false);
    try {
      await submitContact(values, { tenantId: tenant?.id, email: tenant?.contact_email });
      setSubmitted(true);
    } catch {
      setFailed(true);
    }
  }

  if (submitted) {
    return (
      <div className={cn(CARD, 'pv2-enter flex flex-col items-center gap-3 px-6 py-12 text-center')}>
        <span className="grid size-12 place-items-center rounded-2xl bg-pv-success-light text-pv-success">
          <Check aria-hidden className="size-5" strokeWidth={2} />
        </span>
        <p className="text-[15px] font-semibold text-pv-fg">{copy.sent_title}</p>
        <p className="max-w-xs text-[13px] text-pv-muted-fg">{copy.sent_text}</p>
        <Button
          type="button"
          variant="brand-outline"
          className="mt-2 h-11 px-5"
          onClick={() => {
            reset(CONTACT_DEFAULT_VALUES);
            setSubmitted(false);
          }}
        >
          {copy.again}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      {...cmsSection('contact.form', 'Message form')}
      {...(editing
        ? cmsFields('form hints and messages', [
            { path: 'contact.form.name_hint', label: 'Hint in the name box', value: copy.name_hint },
            { path: 'contact.form.email_hint', label: 'Hint in the email box', value: copy.email_hint },
            { path: 'contact.form.phone_hint', label: 'Hint in the phone box', value: copy.phone_hint },
            { path: 'contact.form.vehicle_hint', label: 'Hint in the vehicle list', value: copy.vehicle_hint },
            { path: 'contact.form.details_hint', label: 'Hint in the message box', value: copy.details_hint },
            { path: 'contact.form.sending', label: 'Button while sending', value: copy.sending },
            { path: 'contact.form.sent_title', label: 'Title after sending', value: copy.sent_title },
            { path: 'contact.form.sent_text', label: 'Message after sending', value: copy.sent_text, long: true },
            { path: 'contact.form.again', label: 'Button to send another', value: copy.again },
            { path: 'contact.form.failed', label: 'Message when sending fails', value: copy.failed, long: true },
          ])
        : {})}
      className={cn(CARD, 'flex h-full flex-col gap-5 p-5 sm:p-8')}
    >
      <div>
        <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.04em] text-pv-fg md:text-[36px]">
          <Editable path="contact.form.title">{copy.title}</Editable>
        </h2>
        {copy.subtitle.trim() || editing ? (
          <p className="mt-1.5 text-[14.5px] text-pv-muted-fg">
            <Editable path="contact.form.subtitle" placeholder="A short line under the title">
              {copy.subtitle}
            </Editable>
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="cf-fullName" label={<Editable path="contact.form.name_label">{copy.name_label}</Editable>} error={errors.fullName?.message}>
          <input
            id="cf-fullName"
            autoComplete="name"
            placeholder={copy.name_hint}
            aria-invalid={!!errors.fullName}
            className={FIELD}
            {...register('fullName')}
          />
        </Field>
        <Field id="cf-email" label={<Editable path="contact.form.email_label">{copy.email_label}</Editable>} error={errors.email?.message}>
          <input
            id="cf-email"
            type="email"
            autoComplete="email"
            placeholder={copy.email_hint}
            aria-invalid={!!errors.email}
            className={FIELD}
            {...register('email')}
          />
        </Field>
        <Field id="cf-phone" label={<Editable path="contact.form.phone_label">{copy.phone_label}</Editable>} error={errors.phone?.message}>
          <input
            id="cf-phone"
            type="tel"
            autoComplete="tel"
            placeholder={copy.phone_hint}
            aria-invalid={!!errors.phone}
            className={FIELD}
            {...register('phone')}
          />
        </Field>
        <Field id="cf-vehicle" label={<Editable path="contact.form.vehicle_label">{copy.vehicle_label}</Editable>} error={errors.vehicleOfInterest?.message}>
          <div className="relative">
            <select
              id="cf-vehicle"
              aria-invalid={!!errors.vehicleOfInterest}
              className={cn(FIELD, 'cursor-pointer appearance-none pr-9')}
              {...register('vehicleOfInterest')}
            >
              <option value="" disabled>
                {copy.vehicle_hint}
              </option>
              {VEHICLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-pv-muted-fg"
            />
          </div>
        </Field>
      </div>

      {/* The message box takes whatever height is left, so beside a taller
          column (hours and map on /contact) the card ends level with it. */}
      <Field id="cf-details" label={<Editable path="contact.form.details_label">{copy.details_label}</Editable>} grow>
        <textarea
          id="cf-details"
          rows={4}
          placeholder={copy.details_hint}
          className={cn(FIELD, 'h-auto min-h-[112px] flex-1 resize-y py-2.5 leading-relaxed')}
          {...register('details')}
        />
      </Field>

      {failed ? (
        <p role="alert" className="rounded-[10px] bg-pv-danger-light px-3 py-2.5 text-[13px] text-pv-danger">
          {copy.failed}
        </p>
      ) : null}

      <Button type="submit" variant="brand" disabled={isSubmitting} className="h-11 w-full px-6 sm:w-auto sm:self-start">
        {isSubmitting ? copy.sending : <Editable path="contact.form.button">{copy.button}</Editable>}
      </Button>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  grow = false,
  children,
}: {
  id: string;
  label: React.ReactNode;
  error?: string;
  /** Fill the form's spare height (the message box). */
  grow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', grow && 'flex-1')}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-pv-danger">{error}</p> : null}
    </div>
  );
}
