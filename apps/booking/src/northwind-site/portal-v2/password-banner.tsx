'use client';

/**
 * One line at the top of the customer portal while they have no password of
 * their own (feat-024 spec 08). It opens the change-password window over the page they are
 * on, and goes by itself once a password is saved.
 *
 *   temporary_password: true   they sign in with the one we emailed them
 *   never set, booked online   `simple-booking` made their login (it is the only
 *                              one that notes `tenant_slug`) and a code let them
 *                              in, so they may have none. This one can be closed.
 */

import { useState } from 'react';

import { useCustomerAuth } from '@nw/contexts/CustomerAuthContext';

import { AlertStripe } from './alert-bar';
import { ChangePasswordDialog } from './change-password-dialog';

export function PasswordBanner() {
  const { user } = useCustomerAuth();
  const [open, setOpen] = useState(false);
  const meta = user?.user_metadata ?? {};
  const temporary = meta.temporary_password === true;
  const shown = temporary || (meta.temporary_password === undefined && !!meta.tenant_slug);
  if (!shown && !open) return null;

  return (
    <>
      {shown ? (
        <AlertStripe
          className="mb-4"
          dismissible={!temporary}
          item={{
            key: temporary ? 'temporary-password' : 'no-password',
            variant: temporary ? 'yellow' : 'grey',
            title: temporary ? 'You can update your password from here' : 'You can set your password from here',
            description: temporary ? "You're still using the temporary one we emailed you" : "You'll need it to sign in next time",
            action: { label: temporary ? 'Change password' : 'Set password', onPress: () => setOpen(true) },
          }}
        />
      ) : null}
      <ChangePasswordDialog open={open} hasPassword={temporary} onClose={() => setOpen(false)} />
    </>
  );
}
