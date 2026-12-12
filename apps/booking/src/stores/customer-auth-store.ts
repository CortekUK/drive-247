import { create } from 'zustand';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { isEmailBlocked, linkCustomerAccount } from "@/lib/booking-server";
import { otpRedirectOrigin } from "@nw/lib/otp-redirect";

export interface CustomerData {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  identity_verification_status: string | null;
  type: string;
  tenant_id: string | null;
  profile_photo_url: string | null;
  date_of_birth: string | null;
  timezone: string | null;
  address_street: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  license_number: string | null;
  license_state: string | null;
  is_blocked: boolean | null;
}

export interface CustomerUser {
  id: string;
  auth_user_id: string;
  customer_id: string;
  tenant_id: string | null;
  customer: CustomerData;
  created_at: string;
  updated_at: string;
}

interface CustomerAuthState {
  user: User | null;
  session: Session | null;
  customerUser: CustomerUser | null;
  loading: boolean;
  initialized: boolean;
  tenantId: string | null;

  // Actions
  setUser: (user: User | null) => void;
  setSession: (session: Session | null) => void;
  setCustomerUser: (customerUser: CustomerUser | null) => void;
  setLoading: (loading: boolean) => void;
  setTenantId: (id: string | null) => void;

  signUp: (
    email: string,
    password: string,
    options?: {
      tenantId?: string;
      customerName?: string;
      customerPhone?: string;
    }
  ) => Promise<{ error: any; data?: any; isBlocked?: boolean }>;

  verifyOTP: (
    email: string,
    code: string,
    password: string,
    tenantId: string
  ) => Promise<{ error: any; verified?: boolean }>;

  resendOTP: (
    email: string,
    tenantId: string
  ) => Promise<{ error: any }>;

  signIn: (email: string, password: string, tenantId?: string) => Promise<{ error: any; isBlocked?: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string, tenantId?: string) => Promise<{ error: any }>;
  verifyPasswordResetOTP: (
    email: string,
    code: string,
    newPassword: string,
    tenantId?: string
  ) => Promise<{ error: any; verified?: boolean }>;
  initialize: () => Promise<void>;
  refetchCustomerUser: () => Promise<void>;
}

// Flag to prevent auth state listener from interfering during explicit auth operations
let _authOpInProgress = false;

const fetchCustomerUser = async (authUser: User, tenantId?: string): Promise<CustomerUser | null> => {
  try {
    let query = supabase
      .from('customer_users')
      .select(`
        *,
        customer:customers (
          id,
          name,
          email,
          phone,
          identity_verification_status,
          type,
          tenant_id,
          profile_photo_url,
          date_of_birth,
          timezone,
          address_street,
          address_city,
          address_state,
          address_zip,
          license_number,
          license_state,
          is_gig_driver,
          is_blocked
        )
      `)
      .eq('auth_user_id', authUser.id);

    // If tenant ID provided, filter by tenant
    if (tenantId) {
      query = query.eq('tenant_id', tenantId);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      console.error('Error fetching customer user:', error);
      return null;
    }

    return data as CustomerUser | null;
  } catch (error) {
    console.error('Error in fetchCustomerUser:', error);
    return null;
  }
};

/**
 * Email the six-digit sign-up code: Supabase's own single-use code. `?otp=1` asks
 * custom-auth-email for digits instead of a link.
 */
const sendEmailCode = async (email: string, tenantId: string): Promise<{ error: { message: string } | null }> => {
  const { data: tenant } = await supabase.from('tenants').select('slug').eq('id', tenantId).maybeSingle();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: false, emailRedirectTo: `${otpRedirectOrigin(tenant?.slug)}/?otp=1` },
  });
  // Asked again within a minute: the code already in the inbox still works.
  if (!error || (error.code === 'over_email_send_rate_limit' && /\d+ seconds?/.test(error.message))) return { error: null };
  console.error('Sign-up code not sent:', error.message);
  return {
    error: {
      message: error.status === 429
        ? 'Too many codes were requested. Please wait a few minutes and try again.'
        : 'We could not send the code. Please try again in a moment.',
    },
  };
};

export const useCustomerAuthStore = create<CustomerAuthState>()((set, get) => ({
  user: null,
  session: null,
  customerUser: null,
  loading: true,
  initialized: false,
  tenantId: null,

  setUser: (user) => set({ user }),
  setSession: (session) => set({ session }),
  setCustomerUser: (customerUser) => set({ customerUser }),
  setLoading: (loading) => set({ loading }),
  setTenantId: (tenantId) => {
    const prev = get().tenantId;
    set({ tenantId });
    // If tenant changed and we have a session, re-validate customerUser against new tenant
    if (tenantId && tenantId !== prev) {
      const { user } = get();
      if (user) {
        fetchCustomerUser(user, tenantId).then(customerUser => {
          set({ customerUser }); // null if user doesn't belong to this tenant
        });
      }
    }
  },

  signUp: async (email, password, options = {}) => {
    _authOpInProgress = true;
    try {
      set({ loading: true });

      // Check if email is blocked before creating auth user
      if (await isEmailBlocked(email)) {
        return { error: { message: 'Your account has been blocked. Please contact support.' }, isBlocked: true };
      }

      if (!options.tenantId) {
        return { error: { message: 'We could not identify this site. Please reload and try again.' } };
      }

      // The server creates the login, and the customer when this company does not know the email
      // yet. An email it does know (a guest booking, an invite) is joined only after the code.
      const { error: fnError } = await supabase.functions.invoke('customer-signup', {
        body: {
          email,
          password,
          tenant_id: options.tenantId,
          customer_name: options.customerName || undefined,
          customer_phone: options.customerPhone || undefined,
        },
      });

      if (fnError) {
        console.error('Sign up error:', fnError);
        const reported = await (fnError as { context?: Response }).context?.json?.().catch(() => null);
        return { error: { message: reported?.error || 'Failed to create account' } };
      }

      const { error: codeError } = await sendEmailCode(email, options.tenantId);
      if (codeError) return { error: codeError };

      return { error: null, data: { user: null, session: null, needsOTPVerification: true, email } };
    } catch (error) {
      console.error('Unexpected sign up error:', error);
      return { error: { message: 'An unexpected error occurred' } };
    } finally {
      _authOpInProgress = false;
      set({ loading: false });
    }
  },

  verifyOTP: async (email, code, password, tenantId) => {
    _authOpInProgress = true;
    try {
      set({ loading: true });

      // The code signs them in, and that session proves the email is theirs: only such a
      // session may be joined to an existing customer (the booking server checks).
      const { data, error: codeError } = await supabase.auth.verifyOtp({
        type: 'email',
        email: email.trim().toLowerCase(),
        token: code,
      });

      if (codeError || !data.session || !data.user) {
        return { error: { message: 'Invalid or expired code' } };
      }

      // The password they chose, before the join. On a brand-new account it is set already.
      const { error: passwordError } = await supabase.auth.updateUser({ password });
      if (passwordError && passwordError.code !== 'same_password') {
        console.error('Could not set the password:', passwordError);
        await supabase.auth.signOut({ scope: 'local' });
        return { error: { message: passwordError.message || 'Failed to sign in' } };
      }

      {
        let customerUser = await fetchCustomerUser(data.user, tenantId);

        // Connect their customer record, creating it when there is none (booking server).
        if (!customerUser && (await linkCustomerAccount(data.session.access_token, true))) {
          customerUser = await fetchCustomerUser(data.user, tenantId);
        }

        if (!customerUser) {
          await supabase.auth.signOut({ scope: 'local' });
          return { error: { message: 'We could not open your account. Please contact us.' } };
        }

        set({
          user: data.user,
          session: data.session,
          customerUser,
          loading: false,
        });
      }

      return { error: null, verified: true };
    } catch (error) {
      console.error('Unexpected OTP error:', error);
      return { error: { message: 'An unexpected error occurred' } };
    } finally {
      _authOpInProgress = false;
      set({ loading: false });
    }
  },

  resendOTP: async (email, tenantId) => {
    try {
      return await sendEmailCode(email, tenantId);
    } catch (error) {
      return { error: { message: 'An unexpected error occurred' } };
    }
  },

  signIn: async (email, password, tenantId?) => {
    try {
      set({ loading: true });

      const effectiveTenantId = tenantId || get().tenantId || undefined;

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error('Sign in error:', error);
        return { error };
      }

      if (data.user) {
        let customerUser = await fetchCustomerUser(data.user, effectiveTenantId);

        if (!customerUser) {
          // User exists in auth but no customer_users link for this tenant
          // If this company holds a customer record for their email, connect it (booking server).
          if (data.session && (await linkCustomerAccount(data.session.access_token))) {
            customerUser = await fetchCustomerUser(data.user, effectiveTenantId);
          }

          if (!customerUser) {
            // No customer account for this tenant - sign out the Supabase session
            // to prevent a dangling authenticated session on the wrong tenant
            await supabase.auth.signOut();
            return { error: { message: 'No customer account found for this site. Please register first.' } };
          }
        }

        // Check if customer is blocked (tenant-level)
        if (customerUser.customer?.is_blocked) {
          await supabase.auth.signOut();
          return { error: { message: 'Your account has been blocked. Please contact support.' }, isBlocked: true };
        }

        // Platform and company blocklists
        if (await isEmailBlocked(email)) {
          await supabase.auth.signOut();
          return { error: { message: 'Your account has been blocked. Please contact support.' }, isBlocked: true };
        }

        set({
          user: data.user,
          session: data.session,
          customerUser,
          loading: false
        });
      }

      return { error: null };
    } catch (error) {
      console.error('Unexpected sign in error:', error);
      return { error: { message: 'An unexpected error occurred' } };
    } finally {
      set({ loading: false });
    }
  },

  signOut: async () => {
    try {
      await supabase.auth.signOut();
      set({ user: null, session: null, customerUser: null });

      // Clear booking data on sign-out (dynamic import avoids circular dependency)
      const { useBookingStore } = await import('./booking-store');
      useBookingStore.getState().clearBooking();
    } catch (error) {
      console.error('Sign out error:', error);
    }
  },

  resetPassword: async (email, tenantId) => {
    try {
      const { error } = await supabase.functions.invoke('send-verification-otp', {
        body: { email, tenant_id: tenantId || null, type: 'password_reset' },
      });
      return { error };
    } catch (error) {
      console.error('Password reset error:', error);
      return { error: { message: 'An unexpected error occurred' } };
    }
  },

  verifyPasswordResetOTP: async (email, code, newPassword, tenantId) => {
    try {
      // Verify the OTP
      const { data: verifyResult, error: verifyError } = await supabase.functions.invoke('verify-otp', {
        body: { email, code, tenant_id: tenantId || null },
      });
      if (verifyError) {
        return { error: { message: 'Failed to verify code' }, verified: false };
      }
      if (!verifyResult?.verified) {
        return { error: { message: verifyResult?.error || 'Invalid verification code' }, verified: false };
      }

      // OTP verified — reset password via admin API
      const { data: resetResult, error: resetError } = await supabase.functions.invoke('reset-password-with-otp', {
        body: { email, new_password: newPassword },
      });
      if (resetError) {
        return { error: { message: 'Failed to reset password' }, verified: true };
      }

      return { error: null, verified: true };
    } catch (error) {
      console.error('Password reset OTP error:', error);
      return { error: { message: 'An unexpected error occurred' }, verified: false };
    }
  },

  refetchCustomerUser: async () => {
    const { user, tenantId } = get();
    if (user) {
      const customerUser = await fetchCustomerUser(user, tenantId || undefined);
      set({ customerUser });
    }
  },

  initialize: async () => {
    const { initialized } = get();
    if (initialized) return;

    // Set up auth state listener
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Customer auth state changed:', event, session?.user?.email);

      // Captured BEFORE the set below overwrites it.
      const previousUserId = get().user?.id ?? null;

      set({ session, user: session?.user ?? null });

      /*
       * THE SAME PERSON, AGAIN — do nothing.
       *
       * Supabase re-emits `SIGNED_IN` whenever a tab regains focus and
       * revalidates the session, and `TOKEN_REFRESHED` every hour. With no
       * guard, each one ran `fetchCustomerUser` AND `isGloballyBlacklisted`:
       * two network round-trips, every time the renter switched back to the
       * portal tab, for an answer that had not changed. Reported alongside the
       * portal feeling slow to come back to.
       *
       * Keyed on the user id rather than the event name so it holds for any
       * event Supabase chooses to re-emit. A different user, or a first
       * resolution where `customerUser` is still null, falls through and does
       * the full check — including the block and blacklist tests, which must
       * never be skipped for someone we have not yet resolved.
       */
      if (session?.user && get().customerUser && session.user.id === previousUserId) {
        return;
      }

      if (session?.user) {
        // Use setTimeout to avoid potential Supabase deadlock
        setTimeout(async () => {
          try {
            const customerUser = await fetchCustomerUser(session.user, get().tenantId || undefined);

            // If customer is blocked, sign them out
            if (customerUser && customerUser.customer?.is_blocked) {
              console.log('Blocked customer session detected, signing out');
              await supabase.auth.signOut();
              set({ user: null, session: null, customerUser: null, loading: false });
              return;
            }

            // Check global blacklist
            if (session.user.email) {
              if (await isEmailBlocked(session.user.email)) {
                console.log('Globally blacklisted customer session detected, signing out');
                await supabase.auth.signOut();
                set({ user: null, session: null, customerUser: null, loading: false });
                return;
              }
            }

            set({ customerUser, loading: false });
          } catch (error) {
            console.error('Error fetching customer user in auth state change:', error);
            set({ loading: false });
          }
        }, 0);
      } else {
        set({ customerUser: null, loading: false });
      }
    });

    // Check for existing session
    const {
      data: { session },
    } = await supabase.auth.getSession();

    set({ session, user: session?.user ?? null });

    if (session?.user) {
      try {
        const customerUser = await fetchCustomerUser(session.user, get().tenantId || undefined);
        set({ customerUser, loading: false, initialized: true });
      } catch (error) {
        console.error('Error fetching customer user in initial session:', error);
        set({ loading: false, initialized: true });
      }
    } else {
      set({ loading: false, initialized: true });
    }

    // Return cleanup function (store doesn't actually use this, but it's available)
    return () => subscription.unsubscribe();
  },
}));

// Convenience hook for common auth operations
export const useCustomerAuth = () => {
  const store = useCustomerAuthStore();
  return {
    user: store.user,
    session: store.session,
    customerUser: store.customerUser,
    loading: store.loading,
    initialized: store.initialized,
    signUp: store.signUp,
    signIn: store.signIn,
    signOut: store.signOut,
    resetPassword: store.resetPassword,
    verifyPasswordResetOTP: store.verifyPasswordResetOTP,
    refetchCustomerUser: store.refetchCustomerUser,
    setTenantId: store.setTenantId,
    isAuthenticated: !!store.customerUser && !!store.session,
  };
};
