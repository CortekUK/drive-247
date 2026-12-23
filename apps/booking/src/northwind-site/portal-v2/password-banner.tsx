'use client';

/**
 * One line at the top of the customer portal while they have no password of
 * their own (feat-024 spec 08). It opens the change-password form, and goes by
 * itself once a password is saved.
 *
 *   temporary_password: true   they sign in with the one we emailed them
 *   never set, booked online   `simple-booking` made their login (it is the only
 *                              one that notes `tenant_slug`) and a code let them
 *                              in, so they may have none. This one can be closed.
 */

import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';

import { AlertStripe } from './alert-bar';

const HREF = '/portal/settings?section=account&change=password';

export function PasswordBanner() {
  const { user } = useCustomerAuth();
  const meta = user?.user_metadata ?? {};
  const temporary = meta.temporary_password === true;
  if (!temporary && !(meta.temporary_password === undefined && meta.tenant_slug)) return null;

  return (
    <AlertStripe
      className="mb-4"
      dismissible={!temporary}
      item={{
        key: temporary ? 'temporary-password' : 'no-password',
        variant: temporary ? 'yellow' : 'grey',
        title: temporary ? 'You can update your password from here' : 'You can set your password from here',
        description: temporary ? "You're still using the temporary one we emailed you" : "You'll need it to sign in next time",
        action: { label: temporary ? 'Change password' : 'Set password', href: HREF },
      }}
    />
  );
}
