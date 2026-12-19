import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'
import { getConnectAccountId, getChargePlatformAccount, getStripeClientForAccount, type StripeMode, type PlatformAccount } from '../_shared/stripe-client.ts'
import { getCustomerIdForAccount, setCustomerIdForAccount, CUSTOMER_ACCOUNT_COLUMNS } from '../_shared/customer-account.ts'
import { formatCurrency } from '../_shared/format-utils.ts'
import { tryProviderCheckout } from '../_shared/payments/checkout.ts'
import { klarnaOffered } from '../_shared/klarna.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-requested-with, x-tenant-slug',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
  'Access-Control-Max-Age': '86400',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders, status: 200 })
  }

  try {
    const { bookingId, rentalId, customerEmail, customerName, customerId, totalAmount, tenantSlug, tenantId: bodyTenantId, bonzahPolicyId, successUrl, cancelUrl, targetCategories, extensionId, source, placeDepositHoldAfter, holdAsCredit, keepRentalOnExpiry } = await req.json()

    // Get tenant slug from header or body
    const slug = tenantSlug || req.headers.get('x-tenant-slug')

    const origin = req.headers.get('origin') || 'http://localhost:5173'

    // Support both bookingId (legacy) and rentalId (portal integration)
    const referenceId = rentalId || bookingId

    // Callers pass a COMPUTED total (charges.reduce(...), rentalFee + tax, ...) which
    // can legitimately evaluate to 0 when every selected charge is $0.00. Stripe happily
    // accepts a 0-amount line item, so we'd hand the operator a live checkout link that
    // collects nothing — and whose completion still fires checkout.session.completed.
    // Reject it here with a message that says what to do. (Deposit card-capture does NOT
    // come through this function; it uses create-hold-checkout / create-preauth-checkout.)
    // Amounts that are positive but under Stripe's per-currency minimum are left to
    // Stripe, whose own error names the exact threshold for the tenant's currency.
    const amountNum = Number(totalAmount)
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      throw new Error(
        `Cannot create a payment link for an amount of ${totalAmount ?? 0}. ` +
        `Select at least one charge with an amount greater than zero.`
      )
    }

    // Initialize Supabase client to fetch tenant info
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Fetch tenant details for customization
    let tenantId: string | null = bodyTenantId || null
    let companyName = 'Drive 917'
    let currencyCode = 'gbp'
    let stripeMode: StripeMode = 'test' // Default to test mode for safety
    let tenantData: any = null
    let depositHoldAmount = 0
    let securityDepositEnabled = false
    let depositChargeEnabled = false

    // Try to get tenant by slug first, then by ID, then from rental
    if (slug) {
      const { data: tenant, error: tenantError } = await supabaseClient
        .from('tenants')
        .select('id, company_name, currency_code, stripe_mode, stripe_account_id, stripe_onboarding_complete, payment_model, own_stripe_account_id, own_stripe_test_account_id, security_deposit_enabled, global_deposit_amount, deposit_charge_enabled')
        .eq('slug', slug)
        .eq('status', 'active')
        .single()

      if (tenant && !tenantError) {
        tenantId = tenant.id
        companyName = tenant.company_name || companyName
        currencyCode = (tenant.currency_code || 'USD').toLowerCase()
        stripeMode = (tenant.stripe_mode as StripeMode) || 'test'
        tenantData = tenant
        securityDepositEnabled = !!tenant.security_deposit_enabled
        depositChargeEnabled = tenant.deposit_charge_enabled === true
        depositHoldAmount = Number(tenant.global_deposit_amount) || 0
        console.log('Tenant loaded from slug:', tenantId, 'mode:', stripeMode)
      }
    } else if (tenantId) {
      // Lookup tenant by ID if slug not provided
      const { data: tenant, error: tenantError } = await supabaseClient
        .from('tenants')
        .select('id, company_name, currency_code, stripe_mode, stripe_account_id, stripe_onboarding_complete, payment_model, own_stripe_account_id, own_stripe_test_account_id, security_deposit_enabled, global_deposit_amount, deposit_charge_enabled')
        .eq('id', tenantId)
        .eq('status', 'active')
        .single()

      if (tenant && !tenantError) {
        companyName = tenant.company_name || companyName
        currencyCode = (tenant.currency_code || 'USD').toLowerCase()
        stripeMode = (tenant.stripe_mode as StripeMode) || 'test'
        tenantData = tenant
        securityDepositEnabled = !!tenant.security_deposit_enabled
        depositChargeEnabled = tenant.deposit_charge_enabled === true
        depositHoldAmount = Number(tenant.global_deposit_amount) || 0
        console.log('Tenant loaded from ID:', tenantId, 'mode:', stripeMode)
      }
    } else if (rentalId) {
      // Fallback: get tenant from rental
      const { data: rental } = await supabaseClient
        .from('rentals')
        .select('tenant_id')
        .eq('id', rentalId)
        .single()

      if (rental?.tenant_id) {
        tenantId = rental.tenant_id

        const { data: tenant } = await supabaseClient
          .from('tenants')
          .select('company_name, currency_code, stripe_mode, stripe_account_id, stripe_onboarding_complete, payment_model, own_stripe_account_id, own_stripe_test_account_id, security_deposit_enabled, global_deposit_amount, deposit_charge_enabled')
          .eq('id', tenantId)
          .single()

        if (tenant) {
          companyName = tenant.company_name || companyName
          currencyCode = (tenant.currency_code || 'USD').toLowerCase()
          stripeMode = (tenant.stripe_mode as StripeMode) || 'test'
          tenantData = tenant
          securityDepositEnabled = !!tenant.security_deposit_enabled
        depositChargeEnabled = tenant.deposit_charge_enabled === true
          depositHoldAmount = Number(tenant.global_deposit_amount) || 0
          console.log('Tenant loaded from rental:', tenantId, 'mode:', stripeMode)
        }
      }
    }

    // Per-rental deposit override beats the tenant default. The operator can
    // edit the deposit amount on the Pre-Auth input when creating a rental;
    // that value lives on rentals.deposit_amount_override. We surface the
    // override in the Stripe Checkout disclosure so the customer sees the
    // right number (instead of the global default).
    if (rentalId) {
      const { data: rentalRow } = await supabaseClient
        .from('rentals')
        .select('deposit_amount_override, auto_extend_enabled')
        .eq('id', rentalId)
        .single()
      const override = rentalRow?.deposit_amount_override
      // Any non-null override wins — including an explicit 0, which means the
      // operator unchecked the deposit for this rental. Previously the `> 0`
      // guard treated 0 as "unset" and kept the $150 tenant default, so the
      // customer was shown a deposit notice and a hold was placed despite the
      // opt-out. The `depositHoldAmount > 0` notice gate below now suppresses
      // the disclosure correctly when the override is 0.
      if (override !== null && override !== undefined) {
        depositHoldAmount = Number(override)
        console.log('Deposit amount override applied:', depositHoldAmount, 'for rental', rentalId)
      }
      // Long-running rentals carry NO deposit (this wins over any override) — no
      // notice is shown and no hold is placed (place-deposit-hold skips them too):
      // auto-extend rentals AND any rental that's been extended.
      const { count: extensionsCount } = await supabaseClient
        .from('rental_extensions')
        .select('id', { count: 'exact', head: true })
        .eq('rental_id', rentalId)
      if ((rentalRow as any)?.auto_extend_enabled || (extensionsCount ?? 0) > 0) {
        depositHoldAmount = 0
      }
    }

    // Whether to show the deposit-hold transparency notice on Stripe Checkout.
    // We do this when the caller signals placeDepositHoldAfter AND the tenant
    // actually has a non-zero security deposit configured. Without both being
    // true the notice would be misleading (no hold is going to be placed).
    // A charged-deposit tenant never has a hold placed, so promising one in the
    // Stripe checkout copy would be a false statement to the customer at the
    // exact moment they hand over their card.
    const shouldShowDepositNotice = !!placeDepositHoldAfter && securityDepositEnabled
      && !depositChargeEnabled && depositHoldAmount > 0;
    // formatCurrency renders proper symbols ($3.00 / £3.00 / €3.00) per the
    // tenant's currency_code instead of the raw "USD 3.00" output.
    const formattedDeposit = shouldShowDepositNotice
      ? formatCurrency(depositHoldAmount, currencyCode.toUpperCase())
      : '';
    const depositNoticeText = shouldShowDepositNotice
      ? `After payment, a ${formattedDeposit} security deposit hold (not a charge) will be authorised on the same card. Released when your rental ends.`
      : null;

    // Customer resolution — HOISTED above the dispatch, not duplicated.
    //
    // It used to sit further down, inside the Stripe section. It is entirely
    // provider-neutral (a rentals lookup), and payments.customer_id is NOT NULL,
    // so the Square pre-insert cannot happen without it.
    //
    // Moving rather than copying keeps the Stripe path's behaviour identical: it
    // reads the same value from the same query, just computed earlier.
    let resolvedCustomerId = customerId;
    if (!resolvedCustomerId && referenceId) {
      const { data: rental } = await supabaseClient
        .from('rentals')
        .select('customer_id')
        .eq('id', referenceId)
        .single();
      resolvedCustomerId = rental?.customer_id;
    }

    // ---- PROVIDER DISPATCH (Square) -------------------------------------
    // Everything above this line is provider-neutral: request parsing, tenant
    // resolution, currency and the deposit disclosure. Everything below is the
    // Stripe rail and is BYTE-IDENTICAL to what it was before Square existed.
    //
    // handled === false means "this tenant is on Stripe" and execution simply
    // continues into the untouched body below. That is why this is an insertion
    // and not a refactor: the Stripe path cannot regress because it was not
    // edited.
    //
    // WHY requiresStoredCredential IS COMPUTED, NOT HARDCODED
    //
    // The Stripe session below sets setup_future_usage:'off_session'
    // unconditionally, so a first reading says "this flow always vaults, and
    // Square cannot vault, therefore Square can never use it". Hardcoding true
    // on that reading is what made the whole booking flow unavailable to Square
    // tenants — and this is the function the booking app calls to take payment,
    // so it meant their customers could not book at all.
    //
    // The vault is not needed by the payment itself. It exists for what happens
    // AFTER it, and there is exactly one such consumer:
    //   * a later deposit HOLD  — only when the tenant is on held deposits
    //
    // A Square tenant has none. They are created with
    // deposit_charge_enabled = true (their deposit is an ordinary charge, not an
    // authorisation) and with auto-extend forced off,
    // because Square cannot vault a card. So for a Square tenant this is a plain
    // one-off payment, which Square serves perfectly well.
    //
    // Expressed as a property of THIS REQUEST rather than a test of the provider
    // name, so a third processor needs no new branch here.
    const needsStoredCredential =
      !depositChargeEnabled || !!holdAsCredit

    if (tenantId) {
      const routed = await tryProviderCheckout(supabaseClient, tenantId, {
        amountCents: Math.round(amountNum * 100),
        currency: currencyCode,
        description: `Payment${referenceId ? ` for ${referenceId}` : ''}`,
        redirectUrl: successUrl,
        reference: { paymentId: String(referenceId ?? '') },
        requiresStoredCredential: needsStoredCredential,
        // The payments row the seam must create BEFORE calling Square.
        //
        // Mirrors the Stripe insert further down this file, minus the Stripe
        // handle. It is passed rather than written here because the row has to
        // exist before the link does: square-webhook correlates on
        // square_order_id, and a buyer who pays immediately would otherwise hit
        // a webhook with no row to match.
        //
        // capture_status is 'requires_capture' on the Stripe path because that
        // session authorises first. A Square payment link charges outright, so
        // the row starts with no capture state and the webhook sets it.
        paymentRow: resolvedCustomerId ? {
          // payments.customer_id is NOT NULL, so a row cannot be created without
          // it. Passing no paymentRow at all (the ternary's else) makes the seam
          // create a link with no row — which is now caught below rather than
          // silently producing an uncorrelatable payment.
          ...(rentalId ? { rental_id: rentalId } : {}),
          customer_id: resolvedCustomerId,
          tenant_id: tenantId,
          amount: Math.round(amountNum * 100) / 100,
          remaining_amount: Math.round(amountNum * 100) / 100,
          payment_date: new Date().toISOString().split('T')[0],
          method: 'Card',
          payment_type: 'Payment',
          verification_status: 'pending',
          booking_source: source === 'portal' ? 'admin' : 'website',
          ...(targetCategories && targetCategories.length > 0 ? { target_categories: targetCategories } : {}),
          ...(extensionId ? { extension_id: extensionId } : {}),
        } : undefined,
      })
      if (routed.error) {
        return new Response(
          JSON.stringify({ error: routed.reason, ...(routed.body ?? {}) }),
          { status: routed.httpStatus ?? 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      // A SKIP here is not a success. skip() is shaped for crons, which want a
      // quiet no-op; this endpoint's entire job is to return a payment link, so
      // returning 200 with no link would show the operator — or the customer
      // mid-booking — a success that did not happen.
      //
      // Reaching this means the request needs a vaulted card (a
      // tenant on held deposits) on a provider that cannot
      // vault one. Those features are switched off for Square at tenant
      // creation, so this is a backstop, and it names the actual reason.
      if (routed.handled && routed.skipped) {
        return new Response(
          JSON.stringify({
            error:
              'This payment needs a saved card, which this tenant\'s payment provider cannot store. ' +
              'Held deposits are not available on this provider.',
            code: routed.reason ?? 'provider_cannot_store_credential',
            ...(routed.body ?? {}),
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (routed.handled) {
        return new Response(
          JSON.stringify(routed.body ?? {}),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }
    // ---- END PROVIDER DISPATCH — Stripe code below is unchanged ------------

    // Get Stripe client for the tenant's platform account + mode
    // ('managed' tenants → legacy UK platform, 'own' tenants → UAE platform)
    const platformAccount: PlatformAccount = tenantData ? getChargePlatformAccount(tenantData) : 'uk'
    const stripe = getStripeClientForAccount(platformAccount, stripeMode)

    // Determine which Connect account to use based on tenant mode/model
    const stripeAccountId = tenantData ? getConnectAccountId(tenantData) : null

    console.log('Checkout session - tenantId:', tenantId, 'mode:', stripeMode, 'connectAccount:', stripeAccountId)

    // Create or reuse Stripe Customer so we can save the payment method for deposit holds
    const stripeOptions = stripeAccountId ? { stripeAccount: stripeAccountId } : undefined;
    let stripeCustomerId: string | null = null;

    if (resolvedCustomerId) {
      // Check if customer already has a Stripe customer ID for THIS platform
      // account. Per-account resolution (validated live) so a UAE re-mint can
      // never clobber the UK id and vice-versa; self-heals from the legacy
      // shared id when it belongs to this account.
      const { data: existingCustomer } = await supabaseClient
        .from('customers')
        .select(CUSTOMER_ACCOUNT_COLUMNS)
        .eq('id', resolvedCustomerId)
        .single();

      if (existingCustomer) {
        stripeCustomerId = await getCustomerIdForAccount({
          supabase: supabaseClient,
          stripe,
          account: platformAccount,
          stripeAccount: stripeAccountId,
          customerRowId: resolvedCustomerId,
          customer: existingCustomer,
        });
        if (stripeCustomerId) {
          console.log('Using existing Stripe customer:', stripeCustomerId);
        }
      }

      if (!stripeCustomerId) {
        // Create new Stripe customer for this platform account
        const customer = await stripe.customers.create({
          email: customerEmail,
          name: customerName,
          metadata: {
            drive247_customer_id: resolvedCustomerId,
            tenant_id: tenantId || '',
          },
        }, stripeOptions);

        stripeCustomerId = customer.id;
        console.log('Created new Stripe customer:', stripeCustomerId);

        // Save to the per-account column (never the shared legacy column)
        await setCustomerIdForAccount(supabaseClient, resolvedCustomerId, platformAccount, stripeCustomerId);
      }
    }

    // Klarna next to the card, when the company has it on and this pays the
    // rental in full. Everyone else gets the card-only page they always had.
    const withKlarna = await klarnaOffered(supabaseClient, {
      tenantId,
      rentalId,
      amount: amountNum,
      notForFullPayment: !!extensionId || !!holdAsCredit,
    })

    // Create Stripe Checkout Session
    const sessionConfig: any = {
      payment_method_types: withKlarna ? ['card', 'klarna'] : ['card'],
      line_items: [
        {
          price_data: {
            currency: currencyCode,
            product_data: {
              name: 'Vehicle Rental',
              // Description shows directly under the amount on the Stripe
              // Checkout page. Stays minimal when no deposit is configured;
              // appends the hold disclosure when one will be placed so the
              // customer isn't surprised by a second authorisation.
              description: shouldShowDepositNotice
                ? `Rental fees — ${companyName}. ${depositNoticeText}`
                : `Rental fees — ${companyName}`,
            },
            unit_amount: Math.round(totalAmount * 100), // Convert to cents
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      // Use Stripe Customer if available, otherwise fall back to email
      ...(stripeCustomerId ? { customer: stripeCustomerId } : { customer_email: customerEmail }),
      // Save payment method for future deposit holds
      // (with Klarna beside it, only the card can be saved, so it is asked for by name)
      ...(withKlarna
        ? { payment_method_options: { card: { setup_future_usage: 'off_session' } } }
        : { payment_intent_data: { setup_future_usage: 'off_session' } }),
      // Surface the deposit-hold notice as official Stripe Checkout copy: shows
      // up right next to the Pay button so the customer can't miss it.
      ...(shouldShowDepositNotice ? {
        custom_text: {
          submit: { message: withKlarna ? `${depositNoticeText} If you pay with Klarna, you add a card for it afterwards.` : depositNoticeText! },
        },
      } : {}),
      // The webhook cancels a still-Pending rental when a session carrying this id expires. A link
      // staff send for money on a rental that is already booked must not do that: the webhook
      // still matches the payment by metadata.rental_id.
      ...(keepRentalOnExpiry === true && rentalId ? {} : { client_reference_id: referenceId }),
      success_url: successUrl || (rentalId
        ? `${origin}/booking-success?session_id={CHECKOUT_SESSION_ID}&rental_id=${rentalId}`
        : `${origin}/booking-success?session_id={CHECKOUT_SESSION_ID}`),
      cancel_url: cancelUrl || (rentalId
        ? `${origin}/booking-cancelled?rental_id=${rentalId}`
        : `${origin}/booking-cancelled`),
      metadata: {
        booking_id: bookingId,
        rental_id: rentalId,
        customer_name: customerName,
        tenant_id: tenantId,
        tenant_slug: slug,
        stripe_mode: stripeMode, // Track which mode was used
        ...(bonzahPolicyId ? { bonzah_policy_id: bonzahPolicyId } : {}),
        ...(source ? { source } : {}),
        ...(targetCategories && targetCategories.length > 0 ? { target_categories: JSON.stringify(targetCategories) } : {}),
        ...(extensionId ? { extension_id: extensionId } : {}),
        // Tells the Stripe webhook to invoke place-deposit-hold once the
        // payment captures, so the deposit is authorised off-session on the
        // same saved card (capture_method='manual'). Stripe metadata values
        // are always strings.
        ...(placeDepositHoldAfter ? { place_deposit_hold: 'true' } : {}),
        // Account-level "collect then decide" flow: tells the webhook to commit
        // the captured money as UNALLOCATED account credit (apply-payment with
        // holdAsCredit) instead of FIFO-ing it onto charges. Carries the
        // customer id since there's no rental to resolve it from.
        ...(holdAsCredit ? { hold_as_credit: 'true', customer_id: resolvedCustomerId || customerId || '' } : {}),
      },
    }

    // For direct charges: create checkout session on connected account
    if (stripeAccountId) {
      console.log(`Creating checkout session on connected account (${stripeMode} mode):`, stripeAccountId)
    } else {
      console.log(`Creating checkout session on platform account (${stripeMode} mode)`)
    }

    const session = await stripe.checkout.sessions.create(sessionConfig, stripeOptions).catch((error: unknown) => {
      // Stripe can stop taking Klarna on an account, or for an amount, at any
      // time. The customer still gets a page that takes a card.
      if (!withKlarna) throw error
      console.error('[klarna] checkout refused, card only instead:', error instanceof Error ? error.message : error)
      const { payment_method_options: _klarnaOnly, ...rest } = sessionConfig
      return stripe.checkout.sessions.create({
        ...rest,
        payment_method_types: ['card'],
        payment_intent_data: { setup_future_usage: 'off_session' },
        ...(shouldShowDepositNotice ? { custom_text: { submit: { message: depositNoticeText! } } } : {}),
      }, stripeOptions)
    })

    // CRITICAL FIX: Save stripe_checkout_session_id to payment record
    // This allows the webhook to find and update the payment when checkout completes
    if (referenceId) {
      // Category-targeted and extension flows MUST get their own dedicated
      // payment record — never reuse a generic Pending row. Reusing would
      // overwrite amount, hijack target_categories/extension_id, and is the
      // root cause of "I paid for Tax but Tax shows Not Paid": the payment
      // ends up tied to whatever Pending row was sitting around (potentially
      // for a different category or extension), and apply-payment then either
      // allocates to the wrong place.
      const isTargetedFlow = !!(targetCategories && targetCategories.length > 0) || !!extensionId
      // First try to update existing PENDING payment record (portal flow)
      // Only update payments that match status=Pending to avoid corrupting existing paid records
      const updateData: any = {
        stripe_checkout_session_id: session.id,
        platform_account: platformAccount,
        updated_at: new Date().toISOString(),
      }
      // Persist targetCategories on the payment record for reliable retrieval by webhook/fallback
      if (targetCategories && targetCategories.length > 0) {
        updateData.target_categories = targetCategories
      }
      if (extensionId) {
        updateData.extension_id = extensionId
      }
      // For targeted flows, skip UPDATE entirely so we always INSERT a fresh
      // payment with the exact amount and target_categories the caller asked for.
      let updatedPayment: { id: string }[] | null = null
      let updateError: any = null
      if (!isTargetedFlow) {
        const updateResult = await supabaseClient
          .from('payments')
          .update(updateData)
          .eq('rental_id', referenceId)
          .is('stripe_checkout_session_id', null)
          .eq('status', 'Pending')
          .is('target_categories', null)
          .is('extension_id', null)
          .select('id')
        updatedPayment = updateResult.data
        updateError = updateResult.error
      } else {
        console.log('Targeted/extension flow — skipping payment UPDATE, will INSERT a dedicated row',
          targetCategories ? `(categories: ${targetCategories.join(', ')})` : '',
          extensionId ? `(extension: ${extensionId})` : '')
      }

      if (updateError) {
        console.error('Failed to update payment with session ID:', updateError)
      } else if (updatedPayment && updatedPayment.length > 0) {
        console.log('✅ Updated existing payment with session ID:', updatedPayment[0].id, 'session:', session.id)
      } else {
        // No existing payment found - create one (booking app flow)
        console.log('No existing payment found, creating new payment record for rental:', referenceId)

        // Get rental details
        const { data: rental } = await supabaseClient
          .from('rentals')
          .select('customer_id, vehicle_id, monthly_amount, tenant_id')
          .eq('id', referenceId)
          .single()

        if (rental) {
          const paymentAmount = Math.round(totalAmount * 100) / 100 // From checkout session
          const today = new Date().toISOString().split('T')[0]

          const insertData: any = {
              rental_id: referenceId,
              customer_id: rental.customer_id,
              vehicle_id: rental.vehicle_id,
              tenant_id: rental.tenant_id || tenantId,
              amount: paymentAmount,
              payment_date: today,
              method: 'Card',
              payment_type: 'Payment',
              status: 'Pending',
              remaining_amount: paymentAmount,
              verification_status: 'pending',
              stripe_checkout_session_id: session.id,
              capture_status: 'requires_capture',
              platform_account: platformAccount,
              booking_source: source === 'portal' ? 'admin' : 'website',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
          }
          if (targetCategories && targetCategories.length > 0) {
            insertData.target_categories = targetCategories
          }
          if (extensionId) {
            insertData.extension_id = extensionId
          }
          const { data: createdPayment, error: createError } = await supabaseClient
            .from('payments')
            .insert(insertData)
            .select('id')
            .single()

          if (createError) {
            console.error('Failed to create payment record:', createError)
          } else {
            console.log('✅ Created new payment with session ID:', createdPayment.id, 'session:', session.id)
          }
        }
      }
    } else if (holdAsCredit && resolvedCustomerId) {
      // Account-level collect-then-decide: no rental, so create a customer-level
      // Pending payment keyed to this session. The webhook finds it by session
      // id, marks it Completed, then calls apply-payment with holdAsCredit so it
      // lands as unallocated account credit for the operator to allocate later.
      const paymentAmount = Math.round(totalAmount * 100) / 100
      const today = new Date().toISOString().split('T')[0]
      const { data: createdCredit, error: creditError } = await supabaseClient
        .from('payments')
        .insert({
          customer_id: resolvedCustomerId,
          tenant_id: tenantId,
          amount: paymentAmount,
          payment_date: today,
          method: 'Card',
          payment_type: 'Payment',
          status: 'Pending',
          remaining_amount: paymentAmount,
          verification_status: 'pending',
          stripe_checkout_session_id: session.id,
          capture_status: 'requires_capture',
          platform_account: platformAccount,
          booking_source: source === 'portal' ? 'admin' : 'website',
        })
        .select('id')
        .single()
      if (creditError) {
        console.error('Failed to create customer-level credit payment record:', creditError)
      } else {
        console.log('✅ Created customer-level hold-as-credit payment with session ID:', createdCredit.id, 'session:', session.id)
      }
    }

    return new Response(
      JSON.stringify({ sessionId: session.id, url: session.url }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    console.error('Error creating checkout session:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    )
  }
})
