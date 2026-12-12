'use client'

import { useState } from "react";
import { VEHICLE_BOOKABLE_COLUMNS, isVehicleBookable } from "@/lib/vehicle-bookable";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ChevronLeft, CreditCard, Shield, Calendar, MapPin, Clock, Car, User, Loader2, ArrowDown, CircleDot, Check, Infinity as InfinityIcon, Info } from "lucide-react";
import { getUnlimitedMileageOption } from "@/lib/mileage-utils";
import type { PricingTier, DayBreakdown } from "@/lib/calculate-rental-price";
import { parseDateString } from "@/lib/calculate-rental-price";
import { calcExtrasTotal, extraLineTotal } from "@/lib/calculate-extras-total";
import { clampToBonzahStart } from "@/lib/bonzah-dates";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { trackBookingProgress } from "@/lib/abandoned-booking-tracker";
import { securedByLine } from "@/lib/payment-provider";
import { vehicleDisplayName, displayRegistration } from "@/lib/vehicle-identity";
import { useCustomerAuthStore } from "@/stores/customer-auth-store";
import { useBookingStore } from "@/stores/booking-store";
import { format } from "date-fns";
import { isEnquiryBasedTenant } from "@/config/tenant-config";
import { formatCurrency } from "@/lib/format-utils";
import { InvoiceDialog } from "@/components/InvoiceDialog";
import { AuthPromptDialog } from "@/components/booking/AuthPromptDialog";
import { createInvoiceWithFallback, Invoice } from "@/lib/invoiceUtils";
import InstallmentSelector, { InstallmentOption, InstallmentConfig } from "@/components/InstallmentSelector";
import { useDeliveryLocations } from "@/hooks/useDeliveryLocations";
import CheckoutProgressOverlay from "@/components/CheckoutProgressOverlay";

interface PromoDetails {
  code: string;
  type: "percentage" | "fixed_amount";
  value: number;
  id: string;
  // "duration" = auto-applied by rental length; only valid for fixed pay-in-full
  // rentals, so it is stripped out when an installment plan is selected.
  source?: "manual" | "duration";
  minDurationDays?: number;
}

interface BonzahCoverage {
  cdw: boolean;
  rcli: boolean;
  sli: boolean;
  pai: boolean;
}

interface BookingCheckoutStepProps {
  formData: any;
  selectedVehicle: any;
  extras: any[];
  selectedExtras?: Record<string, number>;
  rentalDuration: {
    days: number;
    formatted: string;
  };
  vehicleTotal: number; // Original price before promo discount
  pricingTier?: PricingTier;
  dayBreakdown?: DayBreakdown[];
  promoDetails?: PromoDetails | null;
  promoCode: string;
  promoError: string | null;
  promoLoading?: boolean;
  onPromoCodeChange: (value: string) => void;
  onApplyPromo: (code: string) => void;
  onBack: () => void;
  /** Back to the car list with everything else kept, to swap the car. */
  onChangeVehicle?: () => void;
  // Reused existing document ID (needs rental_id linking at checkout)
  uploadedDocumentId?: string | null;
  // Bonzah insurance props
  bonzahPremium?: number;
  bonzahCoverage?: BonzahCoverage;
  // Delivery fee props
  pickupDeliveryFee?: number;
  returnDeliveryFee?: number;
}

export default function BookingCheckoutStep({
  formData,
  selectedVehicle,
  extras,
  selectedExtras = {},
  rentalDuration,
  vehicleTotal,
  pricingTier = 'daily',
  dayBreakdown = [],
  promoDetails,
  promoCode,
  promoError,
  promoLoading = false,
  onPromoCodeChange,
  onApplyPromo,
  onBack,
  onChangeVehicle,
  uploadedDocumentId,
  bonzahPremium = 0,
  bonzahCoverage,
  pickupDeliveryFee = 0,
  returnDeliveryFee = 0,
}: BookingCheckoutStepProps) {
  const router = useRouter();
  const { tenant } = useTenant();
  const { customerUser } = useCustomerAuthStore();
  const { pendingInsuranceFiles, clearPendingInsuranceFiles, pendingGigDriverFiles, clearPendingGigDriverFiles, context: bookingContext } = useBookingStore();
  const { locations: allDeliveryLocations } = useDeliveryLocations();
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeCharges, setAgreeCharges] = useState(false);
  // SMS opt-in (A2P 10DLC) — only surfaced when the tenant uses Twilio SMS.
  const [smsConsent, setSmsConsent] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showAuthDialog, setShowAuthDialog] = useState(false);

  // Dialog states
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [generatedInvoice, setGeneratedInvoice] = useState<any>(null);
  const [createdRentalData, setCreatedRentalData] = useState<any>(null);
  const [sendingDocuSign, setSendingDocuSign] = useState(false);
  // Set when the Bonzah quote attempt fails during checkout — the premium is
  // then dropped from every total so the customer is never charged for
  // coverage that doesn't exist (the GoNiko paid-but-no-policy bug class).
  const [bonzahQuoteFailed, setBonzahQuoteFailed] = useState(false);

  // Bonzah policy ID - created dynamically during checkout
  const [bonzahPolicyId, setBonzahPolicyId] = useState<string | null>(null);

  // Unlimited Mileage upgrade — opt-in at checkout, locked into the rental at booking time.
  // Flat charge keyed to the booking's tier (daily/weekly/monthly).
  const [addUnlimitedMileage, setAddUnlimitedMileage] = useState(false);
  const unlimitedRentalDays = Math.max(1, rentalDuration?.days || 0);
  const unlimitedOption = selectedVehicle
    ? getUnlimitedMileageOption(selectedVehicle, unlimitedRentalDays, tenant?.monthly_tier_days ?? 30)
    : { available: false, tier: 'daily' as const, flatAmount: 0 };
  const unlimitedMileageEffective = addUnlimitedMileage && unlimitedOption.available;
  const unlimitedMileageTotal = unlimitedMileageEffective ? unlimitedOption.flatAmount : 0;

  // Checkout progress overlay
  const [checkoutProgress, setCheckoutProgress] = useState(0);
  const checkoutSteps = [
    { label: 'Verifying customer details' },
    { label: 'Securing your vehicle' },
    { label: 'Processing insurance' },
    { label: 'Generating invoice' },
    { label: 'Preparing payment' },
    { label: 'Almost there' },
  ];

  // Installment state
  const [selectedInstallmentPlan, setSelectedInstallmentPlan] = useState<InstallmentOption | null>(null);
  const installmentsEnabled = tenant?.installments_enabled ?? false;
  const installmentConfig: InstallmentConfig = {
    minimum_days_weekly: 7,
    minimum_days_monthly: 30,
    minimum_days_semiweekly: 7,
    weekly_installments_limit: 4,
    monthly_installments_limit: 6,
    semiweekly_installments_limit: 8,
    limiting_amount_per_day_weekly: 0,
    limiting_amount_per_day_monthly: 0,
    limiting_amount_per_day_semiweekly: 0,
    charge_first_upfront: true,
    what_gets_split: 'rental_only',
    grace_period_days: 3,
    max_retry_attempts: 3,
    retry_interval_days: 1,
    ...(tenant?.installment_config || {}),
  };

  // Calculate rental period type based on duration
  const mtd = tenant?.monthly_tier_days ?? 30;
  const calculateRentalPeriodType = (): "Daily" | "Weekly" | "Monthly" => {
    const days = rentalDuration.days;
    if (days >= mtd) return "Monthly";
    if (days >= 7) return "Weekly";
    return "Daily";
  };

  // Calculate rental amount based on period type and vehicle pricing (pro-rata)
  const calculateMonthlyAmount = (): number => {
    const days = rentalDuration.days;
    const dailyRent = selectedVehicle.daily_rent || 0;
    const weeklyRent = selectedVehicle.weekly_rent || 0;
    const monthlyRent = selectedVehicle.monthly_rent || 0;

    if (days >= mtd && monthlyRent > 0) {
      return (days / mtd) * monthlyRent;
    } else if (days >= 7 && days < mtd && weeklyRent > 0) {
      return (days / 7) * weeklyRent;
    } else if (dailyRent > 0) {
      return days * dailyRent;
    } else if (weeklyRent > 0) {
      return (days / 7) * weeklyRent;
    } else if (monthlyRent > 0) {
      return (days / mtd) * monthlyRent;
    }
    return 0;
  };

  // A duration discount was auto-applied, but the customer has chosen an installment
  // plan. Duration discounts are for fixed pay-in-full rentals only, so it does not
  // apply here (see disclaimer by the installment selector).
  const isInstallmentPlanSelected =
    !!selectedInstallmentPlan && selectedInstallmentPlan.type !== 'full' && installmentsEnabled;
  const durationDiscountBlocked =
    promoDetails?.source === 'duration' && isInstallmentPlanSelected;

  // Calculate promo discount amount
  const calculatePromoDiscount = (): number => {
    if (!promoDetails) return 0;
    if (durationDiscountBlocked) return 0;

    if (promoDetails.type === 'fixed_amount') {
      // Fixed amount discount, but not more than the vehicle total
      return Math.min(promoDetails.value, vehicleTotal);
    } else if (promoDetails.type === 'percentage') {
      // Percentage discount
      return (vehicleTotal * promoDetails.value) / 100;
    }
    return 0;
  };

  // Calculate discounted vehicle total (after promo code)
  const calculateDiscountedVehicleTotal = (): number => {
    return vehicleTotal - calculatePromoDiscount();
  };

  // Promo discount that may reduce an installment plan: MANUAL codes only.
  // A duration auto-discount is a fixed-pay-in-full perk, so it never feeds the
  // installment base. Computed independently of which plan is selected so the
  // InstallmentSelector's plan amounts stay stable (it caches them by type).
  const installmentPromoDiscount = (): number => {
    if (!promoDetails || promoDetails.source === 'duration') return 0;
    if (promoDetails.type === 'fixed_amount') return Math.min(promoDetails.value, vehicleTotal);
    if (promoDetails.type === 'percentage') return (vehicleTotal * promoDetails.value) / 100;
    return 0;
  };

  // Calculate tax amount based on tenant settings (applied to discounted price)
  const calculateTaxAmount = (): number => {
    if (!tenant?.tax_enabled || !tenant?.tax_percentage) {
      return 0;
    }
    // Tax is calculated on the discounted price
    return calculateDiscountedVehicleTotal() * (tenant.tax_percentage / 100);
  };

  // Calculate service fee based on tenant settings (supports both fixed and percentage)
  const calculateServiceFee = (): number => {
    if (!tenant?.service_fee_enabled) {
      return 0;
    }

    // Check for percentage type service fee
    const feeType = (tenant as any)?.service_fee_type || 'fixed_amount';
    const feeValue = (tenant as any)?.service_fee_value ?? tenant?.service_fee_amount ?? 0;

    if (feeType === 'percentage') {
      // Percentage service fee (calculated on discounted vehicle total)
      return (calculateDiscountedVehicleTotal() * feeValue) / 100;
    } else {
      // Fixed amount service fee
      return feeValue;
    }
  };

  // Calculate security deposit based on tenant settings
  const calculateSecurityDeposit = (): number => {
    // Master switch. Without this the booking app kept showing and charging a
    // deposit after the operator had turned deposits off in Settings — the
    // toggle governed the portal only. TenantContext re-reads on focus, so a
    // tab left open across the change picks this up rather than quoting stale.
    if (tenant?.security_deposit_enabled === false) return 0;
    // Charged deposits are a single global amount by design; per-vehicle was
    // dropped deliberately, so do not consult it on that path.
    if (tenant?.deposit_charge_enabled !== true && tenant?.deposit_mode === 'per_vehicle') {
      // Per-vehicle deposit: use the vehicle's security_deposit field
      return selectedVehicle?.security_deposit ?? 0;
    }
    // Global deposit mode (default)
    return tenant?.global_deposit_amount ?? 0;
  };

  // Calculate total delivery fees
  const calculateDeliveryFees = (): number => {
    return (pickupDeliveryFee || 0) + (returnDeliveryFee || 0);
  };

  // Calculate extras total. Per-day extras bill unit price × rental days; per-trip bill flat.
  const calculateExtrasTotal = (): number => {
    return calcExtrasTotal(selectedExtras, extras as any[], rentalDuration?.days || 0);
  };

  // The premium actually charged: 0 once the quote attempt has failed.
  const effectiveBonzahPremium = bonzahQuoteFailed ? 0 : bonzahPremium;

  // Two deposit models, per tenant (tenants.deposit_charge_enabled). On the HOLD
  // path the deposit is ring-fenced on the card at handover and is not billed, so
  // it stays out of the total. On the CHARGED path it is real money owed now and
  // must be in the total AND on the invoice — the invoice value is what creates
  // the 'Security Deposit' ledger Charge, so billing without invoicing would leave
  // the deposit permanently outstanding.
  const depositIsCharged = tenant?.deposit_charge_enabled === true;
  const chargedSecurityDeposit = () => (depositIsCharged ? calculateSecurityDeposit() : 0);

  const calculateGrandTotal = () => {
    // Grand total = discounted vehicle price + delivery fees + extras + tax + service fee + insurance + unlimited mileage upgrade + charged deposit (if any)
    return calculateDiscountedVehicleTotal() + calculateDeliveryFees() + calculateExtrasTotal() + calculateTaxAmount() + calculateServiceFee() + effectiveBonzahPremium + unlimitedMileageTotal + chargedSecurityDeposit();
  };

  // Check if this is an enquiry-based tenant (e.g., Kedic Services)
  // For enquiry tenants: only charge security deposit upfront (if any), rental fees collected later
  const isEnquiry = isEnquiryBasedTenant(tenant?.id);

  // For enquiry-based tenants: no upfront payment (deposit is placed as hold at key handover)
  const getPayableAmount = (): number => {
    if (isEnquiry) {
      return 0; // No upfront charge — deposit hold placed at key handover
    }
    return calculateGrandTotal();
  };

  // Calculate installment breakdown based on what_gets_split setting
  const whatGetsSplit = installmentConfig.what_gets_split || 'rental_only';
  const { installUpfrontAmount, installableAmount } = (() => {
    // Installment plans use a vehicle total that excludes any duration auto-discount
    // (fixed-pay-in-full only). Manual codes still apply, matching prior behaviour.
    const discountedVehicle = vehicleTotal - installmentPromoDiscount();
    const extrasTotal = calculateExtrasTotal();
    const taxAmount = (tenant?.tax_enabled && tenant?.tax_percentage)
      ? discountedVehicle * (tenant.tax_percentage / 100)
      : 0;
    const deliveryFees = calculateDeliveryFees();
    // Service fee — percentage variant is computed on this same vehicle base.
    const feeType = (tenant as any)?.service_fee_type || 'fixed_amount';
    const feeValue = (tenant as any)?.service_fee_value ?? tenant?.service_fee_amount ?? 0;
    const serviceFee = !tenant?.service_fee_enabled
      ? 0
      : feeType === 'percentage'
        ? (discountedVehicle * feeValue) / 100
        : feeValue;

    let upfront = serviceFee; // Deposit is a hold, not upfront charge
    let installable = 0;

    switch (whatGetsSplit) {
      case 'rental_only':
        installable = discountedVehicle + extrasTotal;
        upfront += taxAmount + deliveryFees;
        break;
      case 'rental_tax_extras':
        installable = discountedVehicle + extrasTotal + taxAmount + deliveryFees;
        break;
      case 'rental_tax':
      default:
        installable = discountedVehicle + extrasTotal + taxAmount;
        upfront += deliveryFees;
        break;
    }
    return { installUpfrontAmount: upfront, installableAmount: installable };
  })();

  const currencyCode = tenant?.currency_code || 'USD';
  const fmt = (amount: number) => formatCurrency(amount, currencyCode);

  // Build rental breakdown for invoice display
  const buildRentalBreakdown = (): { label: string; amount?: number }[] => {
    const days = rentalDuration.days;
    const dailyRent = selectedVehicle?.daily_rent || 0;
    const weeklyRent = selectedVehicle?.weekly_rent || 0;
    const monthlyRent = selectedVehicle?.monthly_rent || 0;

    const hasDynamicPricing = dayBreakdown.length > 0 &&
      dayBreakdown.some(d => d.type !== 'regular');

    if (hasDynamicPricing && dayBreakdown.length > 0) {
      const groups: { type: string; rate: number; count: number; label: string }[] = [];
      for (const day of dayBreakdown) {
        const last = groups[groups.length - 1];
        if (last && last.rate === day.effectiveRate && last.type === day.type) {
          last.count++;
        } else {
          const label = (day.appliedSurcharges && day.appliedSurcharges.length > 1)
            ? day.appliedSurcharges.map(s => s.label).join(' + ')
            : day.type === 'manual' ? 'Custom price'
            : day.type === 'holiday' ? (day.holidayName || 'Holiday')
            : day.type === 'weekend' ? 'Weekend' : 'Weekday';
          groups.push({ type: day.type, rate: day.effectiveRate, count: 1, label });
        }
      }
      return groups.map(g => ({
        label: `${g.label} — ${fmt(g.rate)}/day × ${g.count} day${g.count !== 1 ? 's' : ''}`,
        amount: g.rate * g.count,
      }));
    }

    if (pricingTier === 'monthly' && monthlyRent > 0) {
      const months = days / mtd;
      const qtyLabel = months === Math.floor(months)
        ? `${Math.floor(months)} month${Math.floor(months) !== 1 ? 's' : ''}`
        : `${days} days`;
      return [{ label: `${fmt(monthlyRent)}/mo × ${qtyLabel}` }];
    } else if (pricingTier === 'weekly' && weeklyRent > 0) {
      const weeks = days / 7;
      const qtyLabel = weeks === Math.floor(weeks)
        ? `${Math.floor(weeks)} week${Math.floor(weeks) !== 1 ? 's' : ''}`
        : `${days} days`;
      return [{ label: `${fmt(weeklyRent)}/wk × ${qtyLabel}` }];
    } else if (dailyRent > 0) {
      return [{ label: `${fmt(dailyRent)}/day × ${days} day${days !== 1 ? 's' : ''}` }];
    }
    return [];
  };

  const rentalBreakdown = buildRentalBreakdown();
  // #2 (per-tenant hide_checkout_price_breakdown): hide the weekday/weekend/holiday
  // per-day breakdown on checkout, leaving just the Rental total + tax + grand total.
  const hideBreakdown = !!tenant?.hide_checkout_price_breakdown;

  // Function to get booking payment mode
  const getBookingMode = async (): Promise<'manual' | 'auto'> => {
    try {
      const { data, error } = await supabase.functions.invoke('get-booking-mode');
      if (error) {
        console.error('Error fetching booking mode:', error);
        return 'manual'; // Default to manual for safety
      }
      return data?.mode || 'manual';
    } catch (error) {
      console.error('Error fetching booking mode:', error);
      return 'manual';
    }
  };

  // Function to create Bonzah insurance quote. `failed: true` means we TRIED
  // and could not create the quote — the caller must then drop the premium
  // from every amount charged (a skip is not a failure).
  const createBonzahQuote = async (
    rentalId: string,
    customerId: string,
    tenantId: string
  ): Promise<{ policyId: string | null; failed: boolean }> => {
    // Skip if no insurance selected
    if (!bonzahPremium || bonzahPremium <= 0 || !bonzahCoverage) {
      console.log('[Bonzah] No insurance selected, skipping quote creation');
      return { policyId: null, failed: false };
    }

    // Check if any coverage is actually selected
    const hasCoverage = bonzahCoverage.cdw || bonzahCoverage.rcli || bonzahCoverage.sli || bonzahCoverage.pai;
    if (!hasCoverage) {
      console.log('[Bonzah] No coverage options selected, skipping quote creation');
      return { policyId: null, failed: false };
    }

    try {
      console.log('[Bonzah] Creating insurance quote...');
      console.log('[Bonzah] Coverage:', bonzahCoverage);
      console.log('[Bonzah] Form data:', {
        licenseNumber: formData.licenseNumber,
        licenseState: formData.licenseState,
        driverDOB: formData.driverDOB,
        addressStreet: formData.addressStreet,
        addressCity: formData.addressCity,
        addressState: formData.addressState,
        addressZip: formData.addressZip,
      });

      const { data, error } = await supabase.functions.invoke('bonzah-create-quote', {
        body: {
          rental_id: rentalId,
          customer_id: customerId,
          tenant_id: tenantId,
          trip_dates: {
            // Bonzah can't start a policy today (LA time) — mirror the edge
            // function's clamp so the request matches what it will sell.
            start: clampToBonzahStart(formData.pickupDate),
            end: formData.dropoffDate,
          },
          pickup_state: formData.addressState || 'FL', // fallback only — bonzah-create-quote resolves the real pickup state from the rental/tenant location
          coverage: bonzahCoverage,
          renter: {
            first_name: formData.customerName.split(' ')[0] || formData.customerName,
            last_name: formData.customerName.split(' ').slice(1).join(' ') || formData.customerName,
            dob: formData.driverDOB,
            email: formData.customerEmail,
            phone: formData.customerPhone,
            address: {
              street: formData.addressStreet,
              city: formData.addressCity,
              state: formData.addressState,
              zip: formData.addressZip,
            },
            license: {
              number: formData.licenseNumber,
              state: formData.licenseState,
            },
          },
        },
      });

      if (error) {
        console.error('[Bonzah] Error creating quote:', error);
        setBonzahQuoteFailed(true);
        let code: string | null = null;
        try {
          code = (await (error as any).context?.json())?.code ?? null;
        } catch { /* keep the general message */ }
        toast.error(code === 'renter_name_incomplete'
          ? 'Insurance needs your full first and last name, so it has been removed from your total. Please enter your full name, or our team can help arrange coverage after booking.'
          : 'Insurance could not be set up, so it has been removed from your total. Our team can help arrange coverage after booking.');
        return { policyId: null, failed: true };
      }

      if (data?.policy_record_id) {
        console.log('[Bonzah] Quote created successfully:', data);
        setBonzahPolicyId(data.policy_record_id);
        setBonzahQuoteFailed(false); // a successful retry re-includes the premium
        return { policyId: data.policy_record_id, failed: false };
      }

      console.error('[Bonzah] No policy_record_id in response:', data);
      setBonzahQuoteFailed(true);
      toast.error('Insurance could not be set up, so it has been removed from your total. Our team can help arrange coverage after booking.');
      return { policyId: null, failed: true };
    } catch (err) {
      console.error('[Bonzah] Exception creating quote:', err);
      setBonzahQuoteFailed(true);
      toast.error('Insurance could not be set up, so it has been removed from your total. Our team can help arrange coverage after booking.');
      return { policyId: null, failed: true };
    }
  };

  // Function to redirect to Stripe payment (auto mode - immediate capture)
  const redirectToStripePayment = async () => {
    if (!createdRentalData) {
      toast.error("Rental data not found");
      return;
    }

    try {
      setIsProcessing(true);

      // Create Stripe checkout session
      // For enquiry tenants, only charge the deposit (getPayableAmount handles this)
      const { data, error: functionError } = await supabase.functions.invoke('create-checkout-session', {
        body: {
          rentalId: createdRentalData.rental.id,
          customerId: createdRentalData.customer.id,
          customerEmail: formData.customerEmail,
          customerName: formData.customerName,
          totalAmount: getPayableAmount(), // Use payable amount (deposit only for enquiry tenants)
          tenantSlug: tenant?.slug, // Pass tenant slug for Stripe Connect routing
          tenantId: tenant?.id,
          bonzahPolicyId: createdRentalData.bonzahPolicyId || null, // For Bonzah insurance confirmation after payment
        },
      });

      if (functionError) throw functionError;

      if (data?.url) {
        // Redirect to Stripe checkout
        if (typeof window !== 'undefined' && (window as any).gtag) {
          (window as any).gtag('event', 'redirecting_to_stripe', {
            rental_id: createdRentalData.rental.id,
            customer_id: createdRentalData.customer.id,
            total: getPayableAmount(),
          });
        }
        // WHERE THE RENTER GOES.
        //
        // Stripe: its hosted Checkout, unchanged. Square: OUR /pay/{id} page,
        // because Square's hosted link has no card fields in sandbox (it
        // 303-redirects to a simulator) and in production leaves the renter on a
        // Square-branded page. Ours renders Square's Web Payments SDK card
        // fields inside this business's own site, so the card still never
        // touches our servers and the journey is identical in both modes.
        window.location.href =
          tenant?.payment_provider === 'square' && data.paymentId
            ? `/checkout/${data.paymentId}`
            : data.url;
      } else {
        throw new Error('Failed to create checkout session');
      }
    } catch (error: any) {
      console.error("Stripe redirect error:", error);
      toast.error(error.message || "Failed to redirect to payment");
      setIsProcessing(false);
    }
  };

  // Function to redirect to Stripe pre-auth payment (manual mode - hold only)
  const redirectToPreAuthPayment = async () => {
    if (!createdRentalData) {
      toast.error("Rental data not found");
      return;
    }

    try {
      setIsProcessing(true);

      // Create Stripe pre-auth checkout session
      // For enquiry tenants, only charge the deposit (getPayableAmount handles this)
      const { data, error: functionError } = await supabase.functions.invoke('create-preauth-checkout', {
        body: {
          rentalId: createdRentalData.rental.id,
          customerId: createdRentalData.customer.id,
          customerEmail: formData.customerEmail,
          customerName: formData.customerName,
          customerPhone: formData.customerPhone,
          vehicleId: selectedVehicle.id,
          vehicleName: vehicleDisplayName(selectedVehicle, tenant),
          totalAmount: getPayableAmount(), // Use payable amount (deposit only for enquiry tenants)
          pickupDate: formData.pickupDate,
          returnDate: formData.dropoffDate,
          tenantId: tenant?.id, // Explicitly pass tenant_id
          // Bonzah insurance data
          insuranceAmount: effectiveBonzahPremium,
          bonzahPolicyId: createdRentalData.bonzahPolicyId || null,
        },
      });

      if (functionError) throw functionError;

      if (data?.url) {
        // Redirect to Stripe checkout
        if (typeof window !== 'undefined' && (window as any).gtag) {
          (window as any).gtag('event', 'redirecting_to_stripe_preauth', {
            rental_id: createdRentalData.rental.id,
            customer_id: createdRentalData.customer.id,
            total: getPayableAmount(),
          });
        }
        window.location.href = data.url;
      } else {
        throw new Error('Failed to create checkout session');
      }
    } catch (error: any) {
      console.error("Stripe pre-auth redirect error:", error);
      toast.error(error.message || "Failed to redirect to payment");
      setIsProcessing(false);
    }
  };

  // Function to redirect to installment checkout (Stripe with card saving)
  const redirectToInstallmentCheckout = async () => {
    if (!createdRentalData || !selectedInstallmentPlan) {
      toast.error("Missing rental or installment data");
      return;
    }

    try {
      setIsProcessing(true);

      const { data, error: functionError } = await supabase.functions.invoke('create-installment-checkout', {
        body: {
          rentalId: createdRentalData.rental.id,
          customerId: createdRentalData.customer.id,
          customerEmail: formData.customerEmail,
          customerName: formData.customerName,
          customerPhone: formData.customerPhone,
          vehicleId: selectedVehicle.id,
          vehicleName: vehicleDisplayName(selectedVehicle, tenant),
          tenantId: tenant?.id,
          upfrontAmount: selectedInstallmentPlan.upfrontTotal,
          firstInstallmentAmount: selectedInstallmentPlan.firstInstallmentAmount,
          baseUpfrontAmount: installUpfrontAmount,
          installmentAmount: selectedInstallmentPlan.installmentAmount,
          numberOfInstallments: selectedInstallmentPlan.numberOfInstallments,
          scheduledInstallments: selectedInstallmentPlan.scheduledInstallments,
          planType: selectedInstallmentPlan.type,
          installableAmount: installableAmount,
          pickupDate: formData.pickupDate,
          returnDate: formData.dropoffDate,
          startDate: formData.pickupDate,
          chargeFirstUpfront: installmentConfig.charge_first_upfront ?? true,
          whatGetsSplit: installmentConfig.what_gets_split ?? 'rental_only',
          gracePeriodDays: installmentConfig.grace_period_days ?? 3,
          maxRetryAttempts: installmentConfig.max_retry_attempts ?? 3,
          retryIntervalDays: installmentConfig.retry_interval_days ?? 1,
        },
      });

      if (functionError) throw functionError;

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('Failed to create installment checkout session');
      }
    } catch (error: any) {
      console.error("Installment checkout error:", error);
      toast.error(error.message || "Failed to create installment checkout");
      setIsProcessing(false);
    }
  };

  const handleSendDocuSign = async () => {
    if (!createdRentalData) {
      console.error('No rental data available');
      toast.error("Rental data not found. Please try again.");
      return;
    }

    setSendingDocuSign(true);

    try {
      // Skip agreement sending for enquiry-based tenants (agreement will be sent later by admin)
      if (!isEnquiry) {
        console.log('═════════════════════════════════════════════════════════');
        console.log('CREATING DOCUSIGN ENVELOPE (via API route)');
        console.log('═════════════════════════════════════════════════════════');
        console.log('Rental ID:', createdRentalData.rental.id);
        console.log('Customer ID:', createdRentalData.customer.id);
        console.log('Customer Email:', formData.customerEmail);
        console.log('Customer Name:', formData.customerName);

        // Send agreement for signing via BoldSign
        const response = await fetch('/api/esign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rentalId: createdRentalData.rental.id,
            customerEmail: formData.customerEmail,
            customerName: formData.customerName,
            tenantId: tenant?.id, // Pass tenant ID for template lookup
            vehicleId: selectedVehicle.id, // Fallback for tenant lookup
          }),
        });

        const data = await response.json();
        const error = response.ok ? null : data;

        console.log('═════════════════════════════════════════════════════════');
        console.log('DOCUSIGN RESPONSE');
        console.log('═════════════════════════════════════════════════════════');
        console.log('Error:', error);
        console.log('Data:', JSON.stringify(data, null, 2));

        if (error) {
          console.error("eSign call failed:", error);
          toast.error("Agreement signing unavailable. Agreement will be sent later.");
        } else if (data?.ok) {
          console.log('eSign document created!');
          toast.success("Agreement sent to your email!", { duration: 4000 });
        } else {
          console.warn("eSign returned error:", data);
          toast.error(data?.error || "Agreement failed to send. Will be sent later.");
        }
      } else {
        console.log('Enquiry-based tenant — skipping agreement, will be sent by admin later');
      }

      // Proceed based on payable amount
      setSendingDocuSign(false);

      setTimeout(async () => {
        const payableAmount = getPayableAmount();

        // For enquiry tenants with no security deposit, skip payment entirely
        if (isEnquiry && payableAmount === 0) {
          console.log('Enquiry booking with no deposit - redirecting to enquiry submitted page');
          if (typeof window !== 'undefined' && (window as any).gtag) {
            (window as any).gtag('event', 'enquiry_submitted', {
              rental_id: createdRentalData.rental.id,
              customer_id: createdRentalData.customer.id,
            });
          }
          window.location.href = `/booking-enquiry-submitted?rental_id=${createdRentalData.rental.id}`;
          return;
        }

        // Route to installment checkout if an installment plan is selected
        if (selectedInstallmentPlan && selectedInstallmentPlan.type !== 'full' && installmentsEnabled) {
          console.log('Proceeding to installment checkout');
          redirectToInstallmentCheckout();
          return;
        }

        // Proceed to payment (either full amount or deposit only)
        const bookingMode = await getBookingMode();
        console.log('Proceeding to payment, mode:', bookingMode, 'amount:', payableAmount);
        if (bookingMode === 'manual') {
          redirectToPreAuthPayment();
        } else {
          redirectToStripePayment();
        }
      }, 1500);

    } catch (err: any) {
      console.error("eSign exception:", err);
      toast.error("Agreement error. Proceeding...");
      setSendingDocuSign(false);

      setTimeout(async () => {
        const payableAmount = getPayableAmount();

        // For enquiry tenants with no security deposit, skip payment entirely
        if (isEnquiry && payableAmount === 0) {
          console.log('Enquiry booking with no deposit - redirecting to enquiry submitted page');
          window.location.href = `/booking-enquiry-submitted?rental_id=${createdRentalData.rental.id}`;
          return;
        }

        // Route to installment checkout if an installment plan is selected
        if (selectedInstallmentPlan && selectedInstallmentPlan.type !== 'full' && installmentsEnabled) {
          redirectToInstallmentCheckout();
          return;
        }

        const bookingMode = await getBookingMode();
        if (bookingMode === 'manual') {
          redirectToPreAuthPayment();
        } else {
          redirectToStripePayment();
        }
      }, 1500);
    }
  };

  // Actual payment processing - called after auth check
  const proceedWithPayment = async () => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'checkout_submitted', {
        vehicle_id: selectedVehicle.id,
        total: calculateGrandTotal(),
      });
    }

    setIsProcessing(true);
    setCheckoutProgress(1); // Step 1: Verifying customer details

    // DEBUG: Check if verificationSessionId is present
    console.log('Checkout formData:', formData);
    console.log('Verification Session ID:', formData.verificationSessionId);

    try {
      // Step 1: Find existing customer by email for this tenant first, then globally
      console.log('Checking for existing customer by email...');

      // Helper for empty `{}` errors that supabase-js sometimes produces — surfaces
      // the actual message/code/details/hint so failures aren't silent.
      const describeErr = (e: any) => {
        if (!e) return 'unknown error';
        const parts = [e.message, e.code, e.details, e.hint].filter(Boolean);
        return parts.length > 0 ? parts.join(' · ') : (typeof e === 'object' ? JSON.stringify(e) : String(e));
      };

      // Normalize the email — the DB stores it lowercased; mismatched casing was
      // letting the lookup miss and the INSERT then trip the (email, tenant_id)
      // unique index, which surfaced as a hard-to-debug `{}` error.
      const normalizedEmail = (formData.customerEmail || '').trim().toLowerCase();

      let existingCustomer = null;

      // First: check within this tenant (matches the unique constraint)
      if (tenant?.id) {
        const { data: tenantCustomer } = await supabase
          .from("customers")
          .select("*")
          .ilike("email", normalizedEmail)
          .eq("tenant_id", tenant.id)
          .maybeSingle();
        existingCustomer = tenantCustomer;
      }

      // Fallback: check globally (for customers without tenant_id)
      if (!existingCustomer) {
        const { data: globalCustomer } = await supabase
          .from("customers")
          .select("*")
          .ilike("email", normalizedEmail)
          .is("tenant_id", null)
          .maybeSingle();
        existingCustomer = globalCustomer;
      }

      let customer;
      // Timestamp the SMS opt-in once so customer + rental records agree.
      const smsConsentAt = smsConsent ? new Date().toISOString() : null;

      if (existingCustomer) {
        // Customer exists - update their details and optionally assign to tenant
        console.log('Found existing customer, updating...', existingCustomer.id);

        const updateData: Record<string, unknown> = {
          name: formData.customerName,
          phone: formData.customerPhone,
          status: "Active",
        };

        // Also update tenant_id if not already set
        if (tenant?.id && !existingCustomer.tenant_id) {
          updateData.tenant_id = tenant.id;
        }

        // Record SMS opt-in if they checked it (never clear an existing consent).
        if (smsConsent) {
          updateData.sms_consent = true;
          updateData.sms_consent_at = smsConsentAt;
        }

        const { data: updatedCustomer, error: updateError } = await supabase
          .from("customers")
          .update(updateData)
          .eq("id", existingCustomer.id)
          .select()
          .single();

        if (updateError) {
          console.error('Customer update error:', describeErr(updateError), updateError);
          throw new Error(`Customer update failed: ${describeErr(updateError)}`);
        }
        customer = updatedCustomer;
      } else {
        // No existing customer - create new one
        console.log('Creating new customer...');

        const customerData: Record<string, unknown> = {
          name: formData.customerName,
          email: normalizedEmail,
          phone: formData.customerPhone,
          type: "Individual",
          customer_type: "Individual",
          status: "Active",
          is_blocked: false,
          sms_consent: smsConsent,
          sms_consent_at: smsConsentAt,
        };

        if (tenant?.id) {
          customerData.tenant_id = tenant.id;
        }

        const { data: newCustomer, error: createError } = await supabase
          .from("customers")
          .insert(customerData as any)
          .select()
          .single();

        if (createError) {
          // 23505 = unique_violation on (email, tenant_id). Could happen if the
          // SELECT above was blocked by RLS or raced with a concurrent insert.
          // Recover by selecting the row that already exists.
          const code = (createError as any)?.code;
          const msg = (createError as any)?.message || '';
          const looksLikeDup = code === '23505' || /duplicate key|unique constraint|already exists/i.test(msg);
          if (looksLikeDup) {
            console.warn('Customer already exists — re-fetching by email/tenant', describeErr(createError));
            const { data: refound } = await supabase
              .from("customers")
              .select("*")
              .ilike("email", normalizedEmail)
              .eq("tenant_id", tenant?.id ?? '')
              .maybeSingle();
            if (refound) {
              customer = refound;
            } else {
              console.error('Customer create error (no recovery):', describeErr(createError), createError);
              throw new Error(`Customer create failed: ${describeErr(createError)}`);
            }
          } else {
            console.error('Customer create error:', describeErr(createError), createError);
            throw new Error(`Customer create failed: ${describeErr(createError)}`);
          }
        } else {
          customer = newCustomer;
        }
      }

      console.log('Customer ready:', customer.id);

      // Step 1.5: Link verification to customer if verification was completed
      if (formData.verificationSessionId) {
        console.log('Linking verification to customer:', formData.verificationSessionId);
        console.log('Customer ID to link:', customer.id);

        // Query the verification record by session_id first (primary method)
        // If not found, fallback to querying by id for backward compatibility
        let verification: {
          id: string;
          session_id: string | null;
          customer_id: string | null;
          review_result: string | null;
          [key: string]: unknown;
        } | null = null;
        let verificationQueryError: unknown = null;

        // Try session_id first
        const { data: sessionData, error: sessionError } = await supabase
          .from('identity_verifications')
          .select('*')
          .eq('session_id', formData.verificationSessionId)
          .maybeSingle();

        if (sessionData) {
          verification = sessionData;
          console.log('Found verification by session_id');
        } else {
          // Fallback: try querying by id (for older verifications without session_id)
          console.log('No match by session_id, trying by id...');
          const { data: idData, error: idError } = await supabase
            .from('identity_verifications')
            .select('*')
            .eq('id', formData.verificationSessionId)
            .maybeSingle();

          if (idData) {
            verification = idData;
            console.log('Found verification by id (fallback)');
          } else {
            verificationQueryError = sessionError || idError;
          }
        }

        console.log('Query result - verification:', verification);
        console.log('Query result - error:', verificationQueryError);

        if (!verificationQueryError && verification) {
          console.log('Found verification record:', {
            id: verification.id,
            session_id: verification.session_id,
            current_customer_id: verification.customer_id,
            review_result: verification.review_result
          });

          // Update verification to link it to the customer and set tenant_id
          const updateData: { customer_id: string; tenant_id?: string } = { customer_id: customer.id };
          if (tenant?.id) {
            updateData.tenant_id = tenant.id;
          }

          const { data: updateResult, error: verificationUpdateError } = await supabase
            .from('identity_verifications')
            .update(updateData)
            .eq('id', verification.id)
            .select();

          console.log('Update result - data:', updateResult);
          console.log('Update result - error:', verificationUpdateError);

          if (verificationUpdateError) {
            console.error('Failed to link verification to customer:', verificationUpdateError);
          } else {
            console.log('Successfully linked verification to customer');
            console.log('Updated verification record:', updateResult);

            // Verify the update by querying again
            const { data: verifyUpdate } = await supabase
              .from('identity_verifications')
              .select('id, session_id, customer_id, review_result')
              .eq('id', verification.id)
              .single();

            console.log('Verification after update:', verifyUpdate);

            // Update customer's identity_verification_status based on verification result
            let verificationStatus = 'pending';
            if (verification.review_result === 'GREEN') {
              verificationStatus = 'verified';
            } else if (verification.review_result === 'RED') {
              verificationStatus = 'rejected';
            }

            const { error: customerStatusError } = await supabase
              .from('customers')
              .update({ identity_verification_status: verificationStatus })
              .eq('id', customer.id);

            if (customerStatusError) {
              console.error('Failed to update customer verification status:', customerStatusError);
            } else {
              console.log('Updated customer verification status to:', verificationStatus);
            }
          }
        } else {
          console.log('Verification not found or still pending');
          console.log('Error details:', verificationQueryError);
        }
      } else {
        console.log('No verification session ID in formData');
      }

      setCheckoutProgress(2); // Step 2: Securing your vehicle

      // Step 2: Get booking mode FIRST (needed for rental creation)
      const bookingMode = await getBookingMode();
      console.log('Booking mode:', bookingMode);

      // Step 3: Create rental in portal DB with Pending status
      const rentalPeriodType = calculateRentalPeriodType();
      const grandTotal = calculateGrandTotal(); // Use grand total (includes taxes/fees) for rental amount

      // For enquiry tenants with no deposit, mark payment as not required
      const enquiryWithNoDeposit = isEnquiry && calculateSecurityDeposit() === 0;

      const rentalData: any = {
        customer_id: customer.id,
        vehicle_id: selectedVehicle.id,
        start_date: formData.pickupDate, // Already in YYYY-MM-DD format from step 1
        end_date: formData.dropoffDate,   // Already in YYYY-MM-DD format from step 1
        rental_period_type: rentalPeriodType,
        monthly_amount: grandTotal, // Store grand total (rental + taxes + fees + protection)
        status: "Pending", // Derived from approval_status + payment_status
        payment_mode: enquiryWithNoDeposit ? 'manual' : bookingMode, // Track payment mode
        approval_status: "pending", // Awaiting admin approval
        payment_status: enquiryWithNoDeposit ? "fulfilled" : "pending", // Enquiry with no deposit: payment already satisfied
        // Location data
        pickup_location: formData.pickupLocation || null,
        pickup_location_id: formData.pickupLocationId || null,
        return_location: formData.dropoffLocation || null,
        return_location_id: formData.returnLocationId || null,
        // Delivery fees
        delivery_fee: pickupDeliveryFee || 0,
        collection_fee: returnDeliveryFee || 0,
        is_gig_driver: (bookingContext as any)?.isGigDriver === true,
        // Unlimited mileage upgrade — locked at booking time as a flat per-tier charge
        is_unlimited_mileage: unlimitedMileageEffective,
        unlimited_mileage_tier: unlimitedMileageEffective ? unlimitedOption.tier : null,
        unlimited_mileage_total: unlimitedMileageEffective ? unlimitedMileageTotal : null,
        // SMS opt-in captured at checkout (A2P 10DLC compliance).
        sms_consent: smsConsent,
        sms_consent_at: smsConsentAt,
      };

      if (tenant?.id) {
        rentalData.tenant_id = tenant.id;
      }

      // Pre-insert overlap guard: mirrors the DB trigger check_rental_overlap.
      // Catches races + date-change-after-vehicle-selection and gives a clear
      // message instead of the raw Postgres trigger exception.
      if (rentalData.vehicle_id && tenant?.id) {
        const { data: conflicting } = await supabase
          .from("rentals")
          .select("id")
          .eq("vehicle_id", rentalData.vehicle_id)
          .eq("tenant_id", tenant.id)
          .not("status", "in", "(Cancelled,Rejected,Closed)")
          .lte("start_date", rentalData.end_date)
          .or(`end_date.gte.${rentalData.start_date},end_date.is.null`)
          .limit(1);

        if (conflicting && conflicting.length > 0) {
          throw new Error(
            "This vehicle is no longer available for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
      }

      // Pause guard: the operator may have taken this vehicle off the road
      // after the customer picked it. The widget's vehicle list filters paused
      // cars, but the selection is persisted to localStorage and survives a tab
      // close, so a returning customer can submit against a stale choice.
      if (rentalData.vehicle_id) {
        const { data: pausedRow, error: pausedError } = await supabase
          .from("vehicles")
          .select(VEHICLE_BOOKABLE_COLUMNS)
          .eq("id", rentalData.vehicle_id)
          .maybeSingle();

        if (pausedError) throw pausedError;
        if (!isVehicleBookable(pausedRow)) {
          throw new Error(
            "This vehicle is no longer available for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
      }

      const { data: rental, error: rentalError } = await supabase
        .from("rentals")
        .insert(rentalData)
        .select()
        .single();

      if (rentalError) {
        // Translate raw trigger exception into friendly copy.
        if (/vehicle rental overlap/i.test(rentalError.message || "")) {
          throw new Error(
            "This vehicle was just booked for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
        throw rentalError;
      }

      // Insert ledger entry for the unlimited-mileage upgrade so payments and P&L pick it up.
      // Non-fatal — booking completes even if this fails; the rental row carries the data.
      if (unlimitedMileageEffective && unlimitedMileageTotal > 0) {
        const { error: umLedgerError } = await supabase.from("ledger_entries").insert({
          customer_id: customer.id,
          rental_id: rental.id,
          vehicle_id: selectedVehicle.id,
          tenant_id: tenant?.id,
          entry_date: formData.pickupDate,
          due_date: formData.pickupDate,
          type: "Charge",
          category: "Unlimited Mileage",
          amount: unlimitedMileageTotal,
          remaining_amount: unlimitedMileageTotal,
          reference: `Unlimited mileage (${unlimitedOption.tier} tier): ${fmt(unlimitedMileageTotal)} flat`,
        });
        if (umLedgerError) {
          console.error("Failed to insert Unlimited Mileage ledger entry:", umLedgerError);
        }
      }

      // Save selected extras to rental_extras_selections
      if (Object.keys(selectedExtras).length > 0) {
        const extrasInserts = Object.entries(selectedExtras).map(([extraId, qty]) => {
          const extra = extras.find((e: any) => e.id === extraId);
          return {
            rental_id: rental.id,
            extra_id: extraId,
            quantity: qty,
            price_at_booking: extra?.price || 0,
            billing_type_at_booking: extra?.billing_type || 'per_trip',
          };
        });
        const { error: extrasError } = await supabase.from("rental_extras_selections").insert(extrasInserts);
        if (extrasError) {
          console.error("Failed to save rental extras:", extrasError);
        }
      }

      setCheckoutProgress(3); // Step 3: Processing insurance

      // Step 4: Vehicle status - keep as Available until admin approves (both modes)
      // Vehicle will only be marked as "Rented" when admin clicks Approve
      console.log('⏳ Vehicle status unchanged - awaiting admin approval');

      // Step 4.5: Create Bonzah insurance quote if coverage was selected
      let createdBonzahPolicyId: string | null = null;
      let bonzahFailedNow = false;
      if (bonzahPremium > 0 && bonzahCoverage && tenant?.id) {
        console.log('Creating Bonzah insurance quote...');
        const quoteOutcome = await createBonzahQuote(rental.id, customer.id, tenant.id);
        createdBonzahPolicyId = quoteOutcome.policyId;
        bonzahFailedNow = quoteOutcome.failed;
        if (createdBonzahPolicyId) {
          console.log('Bonzah quote created:', createdBonzahPolicyId);
        } else {
          console.log('Bonzah quote creation failed or skipped');
        }
      }
      // State updates don't reach this closure — carry the outcome locally so
      // the invoice and stored payment amounts reflect what is really charged.
      // calculateGrandTotal() here uses the RENDER-TIME effectiveBonzahPremium,
      // so normalize to "total without premium" then add back the charged one —
      // a retry after a prior failure can neither double-subtract nor re-add.
      const premiumCharged = bonzahFailedNow ? 0 : (bonzahPremium || 0);
      const grandTotalCharged = calculateGrandTotal() - effectiveBonzahPremium + premiumCharged;
      if (Math.abs(grandTotalCharged - calculateGrandTotal()) > 0.005) {
        // rentals.monthly_amount was stored before the quote attempt — keep it
        // in sync, because generate_first_charge_for_rental falls back to
        // monthly_amount when no DB invoice exists and would re-bill the
        // failed premium onto the customer's ledger.
        await supabase.from('rentals').update({ monthly_amount: grandTotalCharged }).eq('id', rental.id);
      }

      setCheckoutProgress(4); // Step 4: Generating invoice

      // Step 5: Create invoice (with fallback to local if DB fails)
      const promoDiscount = calculatePromoDiscount();
      const discountedVehicleTotal = calculateDiscountedVehicleTotal();

      const invoice = await createInvoiceWithFallback({
        rental_id: rental.id,
        customer_id: customer.id,
        vehicle_id: selectedVehicle.id,
        invoice_date: new Date(),
        due_date: parseDateString(formData.pickupDate),
        subtotal: vehicleTotal, // Original price before discount
        rental_fee: discountedVehicleTotal, // Discounted rental fee
        protection_fee: 0,
        tax_amount: calculateTaxAmount(),
        service_fee: calculateServiceFee(),
        security_deposit: chargedSecurityDeposit(), // 0 on the hold path; real amount when charged
        insurance_premium: premiumCharged,
        delivery_fee: pickupDeliveryFee || 0,
        collection_fee: returnDeliveryFee || 0,
        extras_total: calculateExtrasTotal() || 0,
        total_amount: grandTotalCharged,
        discount_amount: promoDiscount,
        promo_code: promoDetails?.code || null,
        tenant_id: tenant?.id,
      });

      console.log('Invoice ready:', invoice.invoice_number);

      // Step 5b: Generate charges split by category (uses invoice breakdown created above)
      console.log('Generating category charges for rental:', rental.id);
      const { error: chargeError } = await supabase.rpc("generate_first_charge_for_rental", {
        rental_id_param: rental.id
      });

      if (chargeError) {
        console.error('Failed to generate charges:', chargeError);
      } else {
        console.log('Category charges generated successfully');
      }
      // Augment invoice with discount info (not stored in DB but needed for display)
      const invoiceWithDiscount = {
        ...invoice,
        discount_amount: promoDiscount,
        promo_code: promoDetails?.code || null,
      };
      setGeneratedInvoice(invoiceWithDiscount);

      setCheckoutProgress(5); // Step 5: Preparing payment

      // Step 5: Store payment details in localStorage for success page
      // Payment record will be created ONLY after Stripe confirms successful payment
      console.log('Storing payment details for success page...');
      const paymentDetails = {
        amount: grandTotalCharged,
        customer_id: customer.id,
        rental_id: rental.id,
        vehicle_id: selectedVehicle.id,
        apply_from_date: formData.pickupDate,
        tenant_id: tenant?.id, // Include tenant_id for proper filtering in portal
      };
      localStorage.setItem('pendingPaymentDetails', JSON.stringify(paymentDetails));
      console.log('Payment details stored:', paymentDetails);

      // Abandoned-booking tracking: the rental exists, the renter is now paying.
      if (tenant?.id) {
        trackBookingProgress({
          tenantId: tenant.id,
          site: 'v1',
          stage: 'payment',
          vehicleId: selectedVehicle.id,
          vehicleName: `${selectedVehicle.make ?? ''} ${selectedVehicle.model ?? ''}`.trim() || null,
          pickupDate: formData.pickupDate || null,
          pickupTime: formData.pickupTime || null,
          dropoffDate: formData.dropoffDate || null,
          dropoffTime: formData.dropoffTime || null,
          customerName: formData.customerName || null,
          customerEmail: formData.customerEmail || null,
          customerPhone: formData.customerPhone || null,
          rentalId: rental.id,
          estimatedTotal: grandTotalCharged,
        });
      }

      // Store rental and invoice data for later use (including Bonzah policy ID)
      setCreatedRentalData({
        customer,
        rental,
        vehicle: selectedVehicle,
        bonzahPolicyId: createdBonzahPolicyId,
      });

      // Link any existing insurance documents to this rental
      // Insurance is uploaded before rental creation with a temp customer,
      // so we need to update both customer_id and rental_id
      try {
        // Get pending insurance files from Zustand store (stored during upload)
        const pendingFiles = pendingInsuranceFiles || [];

        // Legacy: Check localStorage for old-style pending docs (for backwards compatibility)
        const pendingDocs = typeof window !== 'undefined'
          ? JSON.parse(localStorage.getItem('pending_insurance_docs') || '[]')
          : [];

        console.log('Found pending insurance docs:', pendingDocs.length, 'pending files:', pendingFiles.length);

        // Handle old-style pending docs (already created in DB, need linking)
        if (pendingDocs.length > 0) {
          // Update each pending document with real customer_id and rental_id
          for (const doc of pendingDocs) {
            console.log(`Linking document ${doc.document_id} to customer ${customer.id} and rental ${rental.id}`);

            const { error: linkError } = await supabase
              .from('customer_documents')
              .update({
                customer_id: customer.id,
                rental_id: rental.id
              })
              .eq('id', doc.document_id);

            if (linkError) {
              console.warn(`Could not link document ${doc.document_id}:`, linkError);
            } else {
              console.log(`Document ${doc.document_id} linked successfully`);
            }

            // Optionally delete the temp customer (cleanup)
            if (doc.temp_customer_id && doc.temp_customer_id !== customer.id) {
              await supabase
                .from('customers')
                .delete()
                .eq('id', doc.temp_customer_id)
                .like('email', 'pending-%@temp.booking')
                .then(({ error }) => {
                  if (error) {
                    console.warn('Could not cleanup temp customer:', error);
                  } else {
                    console.log('Temp customer cleaned up');
                  }
                });
            }
          }

          // Clear legacy pending docs from localStorage
          localStorage.removeItem('pending_insurance_docs');
          console.log('Legacy insurance documents linked to rental and cleaned up');
        }

        // Handle new-style pending files (only uploaded to storage, need DB insert)
        if (pendingFiles.length > 0) {
          // Deduplicate files by file_path
          const uniqueFiles = Array.from(
            new Map(pendingFiles.map((file: any) => [file.file_path, file])).values()
          ) as any[];

          console.log(`Processing ${uniqueFiles.length} unique insurance files`);

          for (const fileInfo of uniqueFiles) {
            // Check if a document with the same filename already exists for this customer
            // The unique constraint is on (tenant_id, customer_id, document_type, file_name) where rental_id IS NULL
            const { data: existingDoc } = await supabase
              .from('customer_documents')
              .select('id')
              .eq('customer_id', customer.id)
              .eq('document_type', 'Insurance Certificate')
              .eq('file_name', fileInfo.file_name)
              .is('rental_id', null)
              .maybeSingle();

            let insertedDoc: any = null;
            let docError: any = null;

            if (existingDoc) {
              // Update existing document record (allows re-uploading same document)
              console.log('Updating existing document:', fileInfo.file_name);
              const { data, error } = await supabase
                .from('customer_documents')
                .update({
                  rental_id: rental.id,
                  file_url: fileInfo.file_path,
                  file_size: fileInfo.file_size,
                  mime_type: fileInfo.mime_type,
                  ai_scan_status: 'pending',
                  uploaded_at: fileInfo.uploaded_at,
                  status: 'Pending',
                })
                .eq('id', existingDoc.id)
                .select('id, file_url')
                .single();
              insertedDoc = data;
              docError = error;
            } else {
              // Insert new document record
              const docInsertData: any = {
                customer_id: customer.id,
                rental_id: rental.id,
                document_type: 'Insurance Certificate',
                document_name: fileInfo.file_name,
                file_url: fileInfo.file_path,
                file_name: fileInfo.file_name,
                file_size: fileInfo.file_size,
                mime_type: fileInfo.mime_type,
                ai_scan_status: 'pending',
                uploaded_at: fileInfo.uploaded_at,
                status: 'Pending', // Required field with CHECK constraint
              };

              if (tenant?.id) {
                docInsertData.tenant_id = tenant.id;
              }

              console.log('Inserting document:', JSON.stringify(docInsertData));

              const { data, error } = await supabase
                .from('customer_documents')
                .insert(docInsertData)
                .select('id, file_url')
                .single();
              insertedDoc = data;
              docError = error;
            }

            if (docError) {
              console.error('Failed to link insurance document:', docError?.message || docError?.code || JSON.stringify(docError));
            } else {
              console.log('Insurance document created/updated for customer:', customer.id);

              // Trigger AI scanning
              if (insertedDoc?.id) {
                supabase.functions.invoke('scan-insurance-document', {
                  body: {
                    documentId: insertedDoc.id,
                    fileUrl: insertedDoc.file_url
                  }
                }).then(({ error }) => {
                  if (error) console.error('AI scan failed:', error);
                }).catch(e => console.error('AI scan error:', e));
              }
            }
          }

          // Clear pending files from Zustand store
          clearPendingInsuranceFiles();
          console.log('Insurance files processed and cleaned up');
        }

        // Handle reused existing document (selected from dropdown, not in pendingFiles)
        if (uploadedDocumentId && uploadedDocumentId !== 'pending' && pendingDocs.length === 0 && pendingFiles.length === 0) {
          console.log(`Linking reused existing document ${uploadedDocumentId} to rental ${rental.id}`);
          const { error: linkError } = await supabase
            .from('customer_documents')
            .update({ rental_id: rental.id })
            .eq('id', uploadedDocumentId);

          if (linkError) {
            console.warn('Could not link reused document:', linkError);
          } else {
            console.log('Reused document linked to rental');
          }
        }

        if (pendingDocs.length === 0 && pendingFiles.length === 0 && !uploadedDocumentId) {
          console.log('ℹNo pending insurance documents to link');
        }
      } catch (linkErr) {
        console.warn('Error linking insurance documents:', linkErr);
      }

      // Handle gig driver data
      const isGigDriver = (bookingContext as any)?.isGigDriver === true;
      if (isGigDriver) {
        try {
          // Set is_gig_driver on customer
          await supabase
            .from('customers')
            .update({ is_gig_driver: true } as any)
            .eq('id', customer.id);

          // Link pending gig driver images
          const uniqueGigFiles = Array.from(
            new Map((pendingGigDriverFiles || []).map((file: any) => [file.file_path, file])).values()
          ) as any[];

          for (const fileInfo of uniqueGigFiles) {
            const finalPath = `${tenant?.id}/${customer.id}/${fileInfo.file_name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
            const { error: moveError } = await supabase.storage
              .from('gig-driver-images')
              .move(fileInfo.file_path, finalPath);

            const imagePath = moveError ? fileInfo.file_path : finalPath;

            await (supabase as any)
              .from('gig_driver_images')
              .insert({
                customer_id: customer.id,
                tenant_id: tenant?.id,
                image_url: imagePath,
                file_name: fileInfo.file_name,
                file_size: fileInfo.file_size,
              });
          }

          clearPendingGigDriverFiles();
          console.log('Gig driver data processed');
        } catch (gigErr) {
          console.warn('Error processing gig driver data:', gigErr);
        }
      }

      setCheckoutProgress(6); // Step 6: Almost there

      // Brief pause so the user sees the final step complete
      await new Promise(resolve => setTimeout(resolve, 600));

      // Show invoice dialog first (before payment)
      setCheckoutProgress(0);
      setShowInvoiceDialog(true);
      setIsProcessing(false);
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.message || "Failed to initiate payment");

      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'payment_failed', {
          error: error.message,
        });
      }
    } finally {
      setIsProcessing(false);
      setCheckoutProgress(0);
    }
  };

  // Handle payment button click - shows auth dialog if not authenticated
  const handlePayment = async () => {
    if (!agreeTerms || !agreeCharges) {
      toast.error("You must agree to both checkboxes before proceeding");
      return;
    }

    // Prevent double submission
    if (isProcessing) {
      return;
    }

    // If user is not authenticated, show auth dialog first
    if (!customerUser) {
      setShowAuthDialog(true);
      return;
    }

    // User is authenticated, proceed directly to payment
    proceedWithPayment();
  };

  // Show loading state if vehicle is not yet loaded
  if (!selectedVehicle) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-display font-bold text-gradient-metal mb-2">Review & Payment</h2>
          <p className="text-muted-foreground">Loading vehicle details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column - Summary Cards */}
        <div className="lg:col-span-2 space-y-6">
          {/* Rental Summary Card */}
          <Card className="p-6 bg-card border-accent/20">
            <h3 className="text-lg font-semibold mb-5">Rental Summary</h3>
            <div className="space-y-5">
              {/* Vehicle & Duration */}
              <div className="flex items-start gap-3">
                <Car className="w-5 h-5 text-accent mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">
                      {vehicleDisplayName(selectedVehicle, tenant)}
                    </p>
                    {onChangeVehicle && (
                      <button
                        type="button"
                        data-testid="change-vehicle"
                        onClick={onChangeVehicle}
                        className="flex-shrink-0 text-sm font-medium text-primary hover:underline"
                      >
                        Change car
                      </button>
                    )}
                  </div>
                  {/* Build the subtitle from whichever parts survive, then join.
                      The old form hardcoded the separator, so hiding the plate
                      left a dangling "Black • " on the payment summary. */}
                  {[selectedVehicle.colour, displayRegistration(selectedVehicle, tenant)]
                    .filter(Boolean).length > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {[selectedVehicle.colour, displayRegistration(selectedVehicle, tenant)]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 text-accent mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium">{rentalDuration.formatted}</p>
                  <p className="text-sm text-muted-foreground">
                    {format(parseDateString(formData.pickupDate), 'MMM dd, yyyy')} - {format(parseDateString(formData.dropoffDate), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>

              {/* Pickup → Return Timeline */}
              <div className="relative pl-[11px] ml-[9px] border-l-2 border-dashed border-accent/30">
                {/* Pickup */}
                <div className="relative pb-5">
                  <div className="absolute -left-[18px] top-0 w-3.5 h-3.5 rounded-full bg-accent border-2 border-background" />
                  <div className="pl-5">
                    <p className="text-xs font-medium uppercase tracking-wider text-accent mb-1">Pickup</p>
                    <p className="font-medium text-sm">{formData.pickupLocation}</p>
                    {formData.pickupLocationId && (() => {
                      const loc = allDeliveryLocations.find(l => l.id === formData.pickupLocationId);
                      return loc?.description ? <p className="text-xs text-muted-foreground/70 mt-0.5 whitespace-pre-line">{loc.description}</p> : null;
                    })()}
                    <p className="text-xs text-muted-foreground mt-1">
                      {format(parseDateString(formData.pickupDate), 'MMM dd, yyyy')} at {formData.pickupTime}
                    </p>
                  </div>
                </div>
                {/* Return */}
                <div className="relative">
                  <div className="absolute -left-[18px] top-0 w-3.5 h-3.5 rounded-full border-2 border-accent bg-background" />
                  <div className="pl-5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-1">Return</p>
                    <p className="font-medium text-sm">{formData.dropoffLocation}</p>
                    {formData.returnLocationId && (() => {
                      const loc = allDeliveryLocations.find(l => l.id === formData.returnLocationId);
                      return loc?.description ? <p className="text-xs text-muted-foreground/70 mt-0.5 whitespace-pre-line">{loc.description}</p> : null;
                    })()}
                    <p className="text-xs text-muted-foreground mt-1">
                      {format(parseDateString(formData.dropoffDate), 'MMM dd, yyyy')} at {formData.dropoffTime}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Unlimited Mileage Upgrade — only when the vehicle exposes it.
              Placed right after Rental Summary so the customer sees the option
              before they reach the price total — and can decide both ways. */}
          {unlimitedOption.available && (
            <Card
              id="unlimited-mileage-card"
              className={cn(
                "p-6 transition-all",
                addUnlimitedMileage
                  ? "bg-accent/10 border-2 border-accent shadow-glow"
                  : "bg-card border-accent/30"
              )}
            >
              <div className="flex items-start gap-3">
                <div className="shrink-0 rounded-md bg-accent/15 p-2">
                  <InfinityIcon className="w-5 h-5 text-accent" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold">Add Unlimited Mileage</h3>
                        <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/15 text-accent">
                          Optional
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Drive as far as you'd like — no per-day limit, no excess charges.
                        {selectedVehicle?.excess_mileage_rate && (
                          <>
                            {" "}Without it, you pay{" "}
                            <span className="font-medium text-foreground">
                              {fmt(selectedVehicle.excess_mileage_rate)}/{(tenant as any)?.distance_unit === 'km' ? 'km' : 'mile'}
                            </span>{" "}
                            for every mile over your allowance.
                          </>
                        )}
                      </p>
                    </div>
                    <Checkbox
                      id="checkout-unlimited-mileage"
                      checked={addUnlimitedMileage}
                      onCheckedChange={(checked) => setAddUnlimitedMileage(checked === true)}
                      className="mt-1 shrink-0"
                    />
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-3 pt-3 border-t border-border/50">
                    <span className="text-xs text-muted-foreground capitalize">
                      {unlimitedOption.tier} tier · flat charge
                    </span>
                    <span className={cn(
                      "text-lg font-bold",
                      addUnlimitedMileage ? "text-accent" : "text-foreground"
                    )}>
                      {addUnlimitedMileage ? "+" : ""}{fmt(unlimitedOption.flatAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Selected Extras Card */}
          {Object.keys(selectedExtras).length > 0 && (
            <Card className="p-6 bg-card border-accent/20">
              <h3 className="text-lg font-semibold mb-4">Selected Extras</h3>
              <div className="space-y-2">
                {Object.entries(selectedExtras).map(([extraId, qty]) => {
                  const extra = extras.find((e: any) => e.id === extraId);
                  if (!extra) return null;
                  const isPerDay = extra.billing_type === 'per_day';
                  const days = Math.max(1, Math.floor(Number(rentalDuration?.days) || 1));
                  return (
                    <div key={extraId} className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        {extra.name}{qty > 1 ? ` x${qty}` : ''}{isPerDay ? ` (per day × ${days} ${days === 1 ? 'day' : 'days'})` : ''}
                      </span>
                      <span className="font-medium">{fmt(extraLineTotal(extra.price, qty, extra.billing_type, rentalDuration?.days))}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Customer Details Card */}
          <Card className="p-6 bg-card border-accent/20">
            <h3 className="text-lg font-semibold mb-4">Your Details</h3>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <User className="w-5 h-5 text-accent mt-0.5" />
                <div>
                  <p className="font-medium">{formData.customerName}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 text-accent mt-0.5 flex items-center justify-center">
                  <span className="text-sm">@</span>
                </div>
                <div>
                  <p className="text-sm">{formData.customerEmail}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 text-accent mt-0.5 flex items-center justify-center">
                  <span className="text-sm"></span>
                </div>
                <div>
                  <p className="text-sm">{formData.customerPhone}</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Terms & Conditions */}
          <Card className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="agree-terms"
                checked={agreeTerms}
                onCheckedChange={(checked) => setAgreeTerms(checked as boolean)}
                className="mt-0.5"
              />
              <Label htmlFor="agree-terms" className="text-sm leading-relaxed cursor-pointer">
                I agree to the{" "}
                <a href="/terms" target="_blank" className="text-accent underline">Terms &amp; Conditions</a> and{" "}
                <a href="/privacy" target="_blank" className="text-accent underline">Privacy Policy</a>.
              </Label>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox
                id="agree-charges"
                checked={agreeCharges}
                onCheckedChange={(checked) => setAgreeCharges(checked as boolean)}
                className="mt-0.5"
              />
              <Label htmlFor="agree-charges" className="text-sm leading-relaxed cursor-pointer">
                I authorize <span className="font-semibold">{tenant?.app_name || tenant?.company_name || "the rental company"}</span> to charge my payment method for post-rental charges permitted under the rental agreement, including excess mileage, cleaning, fuel, tolls, damage, late return fees, and other agreed charges.
              </Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Additional post-rental charges may apply as described in the rental agreement.
            </p>

            {/* SMS opt-in — only when this tenant uses SMS messaging (A2P 10DLC) */}
            {tenant?.integration_twilio_sms && (
              <div className="flex items-start gap-3 rounded-lg border border-border/60 bg-muted/20 p-4">
                <Checkbox
                  id="sms-consent"
                  checked={smsConsent}
                  onCheckedChange={(checked) => setSmsConsent(checked as boolean)}
                  className="mt-0.5"
                />
                <Label htmlFor="sms-consent" className="text-sm font-normal leading-relaxed text-muted-foreground cursor-pointer">
                  I agree to receive SMS text messages from {tenant?.app_name || tenant?.company_name || "this rental company"} about
                  my rental — booking confirmations, vehicle collection/pickup details, lockbox codes and e-signing links.
                  Message &amp; data rates may apply. Message frequency varies. Reply STOP to opt out, HELP for help. See our{" "}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-accent underline">Privacy Policy</a> and{" "}
                  <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-accent underline">Terms</a>.
                  Consent is not a condition of rental.
                </Label>
              </div>
            )}
          </Card>

          {/* Installment Payment Options */}
          {rentalDuration.days >= Math.min(installmentConfig.minimum_days_weekly ?? installmentConfig.min_days_for_weekly ?? 7, installmentConfig.minimum_days_monthly ?? installmentConfig.min_days_for_monthly ?? 30) && (
            <>
            {promoDetails?.source === 'duration' && installmentsEnabled && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400 mb-3">
                <Info className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  Your <strong>{promoDetails.value}% long-rental discount</strong> applies when you pay in full. It does <strong>not</strong> apply to installment plans — choosing one below will remove it.
                </span>
              </div>
            )}
            <InstallmentSelector
              rentalDays={rentalDuration.days}
              installableAmount={installableAmount}
              upfrontAmount={installUpfrontAmount}
              totalBill={installableAmount + installUpfrontAmount}
              config={installmentConfig}
              enabled={installmentsEnabled}
              onSelectPlan={setSelectedInstallmentPlan}
              selectedPlan={selectedInstallmentPlan}
              formatCurrency={fmt}
            />
            </>
          )}
        </div>

        {/* Right Column - Price Summary (Sticky) */}
        <div className="lg:col-span-1">
          <Card className="p-6 bg-gradient-dark border-accent/30 lg:sticky lg:top-24">
            <h3 className="text-lg font-semibold text-gradient-metal mb-4">
              {isEnquiry ? 'Booking Summary' : 'Price Summary'}
            </h3>

            <div className="space-y-3">
              {/* ENQUIRY TENANT: Show info message and only deposit (if any) */}
              {isEnquiry ? (
                <>
                  {/* Info message for enquiry booking */}
                  <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-4">
                    <p className="text-sm text-blue-700 dark:text-blue-300 font-medium">
                      This is an inquiry booking
                    </p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                      Rental charges will be confirmed after your booking is approved.
                    </p>
                  </div>

                  {/* Only show pre-authorization if > 0 */}
                  {calculateSecurityDeposit() > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Pre-Authorization</span>
                      <span className="font-medium">{fmt(calculateSecurityDeposit())}</span>
                    </div>
                  )}

                  {/* Total Due Now */}
                  <div className="pt-3 border-t border-accent/30">
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-semibold">Total Due Now</span>
                      <span className="text-2xl font-bold text-accent">
                        {fmt(getPayableAmount())}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground mt-4">
                    {calculateSecurityDeposit() > 0
                      ? "Pre-authorization will be collected now. Rental charges confirmed after approval."
                      : "No payment required now. You'll be contacted to confirm your booking."}
                  </p>
                </>
              ) : (
                <>
                  {/* STANDARD TENANT: Show full price breakdown */}
                  {/* Rental price with unit breakdown */}
                  {(() => {
                    const days = rentalDuration.days;
                    const dailyRent = selectedVehicle?.daily_rent || 0;
                    const weeklyRent = selectedVehicle?.weekly_rent || 0;
                    const monthlyRent = selectedVehicle?.monthly_rent || 0;

                    // Surcharges apply across all tiers — show the per-day breakdown
                    // whenever any day carries a weekend/holiday surcharge.
                    const hasDynamicPricing = dayBreakdown.length > 0 &&
                      dayBreakdown.some(d => d.type !== 'regular');

                    // Group days by rate for a cleaner breakdown
                    const buildDailyBreakdown = () => {
                      if (!dayBreakdown.length) return null;
                      // Group consecutive days with same rate
                      const groups: { type: string; rate: number; count: number; label: string }[] = [];
                      for (const day of dayBreakdown) {
                        const last = groups[groups.length - 1];
                        if (last && last.rate === day.effectiveRate && last.type === day.type) {
                          last.count++;
                        } else {
                          const label = (day.appliedSurcharges && day.appliedSurcharges.length > 1)
                            ? day.appliedSurcharges.map(s => s.label).join(' + ')
                            : day.type === 'manual' ? 'Custom price'
                            : day.type === 'holiday' ? (day.holidayName || 'Holiday')
                            : day.type === 'weekend' ? 'Weekend' : 'Weekday';
                          groups.push({ type: day.type, rate: day.effectiveRate, count: 1, label });
                        }
                      }
                      return groups;
                    };

                    let unitRate = 0;
                    let unitLabel = '';
                    let quantityLabel = '';

                    if (pricingTier === 'monthly') {
                      unitRate = monthlyRent;
                      unitLabel = '/mo';
                      const months = days / mtd;
                      quantityLabel = months === Math.floor(months)
                        ? `${Math.floor(months)} month${Math.floor(months) !== 1 ? 's' : ''}`
                        : `${days} days`;
                    } else if (pricingTier === 'weekly') {
                      unitRate = weeklyRent;
                      unitLabel = '/wk';
                      const weeks = days / 7;
                      quantityLabel = weeks === Math.floor(weeks)
                        ? `${Math.floor(weeks)} week${Math.floor(weeks) !== 1 ? 's' : ''}`
                        : `${days} days`;
                    } else if (!hasDynamicPricing) {
                      unitRate = dailyRent;
                      unitLabel = '/day';
                      quantityLabel = `${days} day${days !== 1 ? 's' : ''}`;
                    }

                    const dailyGroups = hasDynamicPricing ? buildDailyBreakdown() : null;

                    return (
                      <div className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Rental ({rentalDuration.formatted})</span>
                          <span className={`font-medium ${calculatePromoDiscount() > 0 ? 'line-through text-muted-foreground' : ''}`}>
                            {fmt(vehicleTotal)}
                          </span>
                        </div>
                        {/* Flat rate breakdown (monthly/weekly/daily without surcharges) */}
                        {unitRate > 0 && !hasDynamicPricing && !hideBreakdown && (
                          <div className="text-xs text-muted-foreground/70 pl-1">
                            {fmt(unitRate)}{unitLabel} × {quantityLabel}
                          </div>
                        )}
                        {/* Dynamic pricing per-day breakdown */}
                        {!hideBreakdown && dailyGroups && dailyGroups.map((group, i) => (
                          <div key={i} className="flex justify-between text-xs text-muted-foreground/70 pl-1">
                            <span>
                              {group.label} — {fmt(group.rate)}/day × {group.count} day{group.count !== 1 ? 's' : ''}
                            </span>
                            <span>{fmt(group.rate * group.count)}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Promo discount line item - only show when applied */}
                  {promoDetails && calculatePromoDiscount() > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>
                        {promoDetails.source === 'duration' ? 'Long-rental discount' : `Promo (${promoDetails.code})`}
                        <span className="text-xs ml-1">
                          ({promoDetails.type === 'percentage' ? `${promoDetails.value}%` : fmt(promoDetails.value)} off)
                        </span>
                      </span>
                      <span className="font-medium">-{fmt(calculatePromoDiscount())}</span>
                    </div>
                  )}

                  {/* Discounted subtotal - show when promo is applied */}
                  {promoDetails && calculatePromoDiscount() > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-medium text-green-600">{fmt(calculateDiscountedVehicleTotal())}</span>
                    </div>
                  )}

                  {/* Delivery fees - only show when > 0 */}
                  {pickupDeliveryFee > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Pickup Delivery</span>
                      <span className="font-medium">{fmt(pickupDeliveryFee)}</span>
                    </div>
                  )}
                  {returnDeliveryFee > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Return Collection</span>
                      <span className="font-medium">{fmt(returnDeliveryFee)}</span>
                    </div>
                  )}

                  {/* Extras line items - show each selected extra */}
                  {Object.entries(selectedExtras).map(([extraId, qty]) => {
                    const extra = extras.find((e: any) => e.id === extraId);
                    if (!extra) return null;
                    const isPerDay = extra.billing_type === 'per_day';
                    const days = Math.max(1, Math.floor(Number(rentalDuration?.days) || 1));
                    return (
                      <div key={extraId} className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          {extra.name}{qty > 1 ? ` x${qty}` : ''}{isPerDay ? ` (per day × ${days} ${days === 1 ? 'day' : 'days'})` : ''}
                        </span>
                        <span className="font-medium">{fmt(extraLineTotal(extra.price, qty, extra.billing_type, rentalDuration?.days))}</span>
                      </div>
                    );
                  })}

                  {/* Border separator */}
                  <div className="pb-3 border-b border-border" />

                  {/* Tax line item - only show when tax is enabled */}
                  {tenant?.tax_enabled && (tenant?.tax_percentage ?? 0) > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Tax ({tenant.tax_percentage}%)</span>
                      <span className="font-medium">{fmt(calculateTaxAmount())}</span>
                    </div>
                  )}

                  {/* Service fee line item - only show when enabled */}
                  {tenant?.service_fee_enabled && calculateServiceFee() > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        Service Fee
                        {(tenant as any)?.service_fee_type === 'percentage' && (
                          <span className="text-xs ml-1">({(tenant as any)?.service_fee_value || 0}%)</span>
                        )}
                      </span>
                      <span className="font-medium">{fmt(calculateServiceFee())}</span>
                    </div>
                  )}

                  {/* Pre-authorization is intentionally NOT listed here — it is a
                      refundable card-validation hold, not part of the total, so it is
                      shown as a separate block BELOW the Grand Total (see below). */}

                  {/* Bonzah Insurance line item - only show when > 0 */}
                  {effectiveBonzahPremium > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Shield className="w-3 h-3" />
                        Bonzah Insurance
                      </span>
                      <span className="font-medium">{fmt(effectiveBonzahPremium)}</span>
                    </div>
                  )}

                  {/* Unlimited Mileage line item — only show when opted in */}
                  {unlimitedMileageEffective && unlimitedMileageTotal > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <InfinityIcon className="w-3 h-3" />
                        Unlimited Mileage
                        <span className="text-xs text-muted-foreground/70 ml-1 capitalize">
                          ({unlimitedOption.tier} tier)
                        </span>
                      </span>
                      <span className="font-medium">{fmt(unlimitedMileageTotal)}</span>
                    </div>
                  )}

                  {/* Available add-on hint — when the option exists but isn't opted in,
                      surface it in the Price Summary so customers can discover and toggle
                      it without scrolling back up. */}
                  {unlimitedOption.available && !unlimitedMileageEffective && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddUnlimitedMileage(true);
                        if (typeof document !== 'undefined') {
                          const card = document.getElementById('unlimited-mileage-card');
                          card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                      }}
                      className="w-full flex items-center justify-between rounded-md border border-dashed border-accent/40 hover:border-accent hover:bg-accent/5 transition px-3 py-2 text-left"
                    >
                      <span className="flex items-center gap-1.5 text-sm text-accent">
                        <InfinityIcon className="w-3.5 h-3.5" />
                        Add Unlimited Mileage
                      </span>
                      <span className="text-sm font-semibold text-accent">
                        +{fmt(unlimitedOption.flatAmount)}
                      </span>
                    </button>
                  )}

                  {/* Charged deposit is part of what the customer pays now, so it
                      belongs in the breakdown above the total like Tax or the
                      service fee — not in the separate note below, which exists
                      to explain money that is NOT part of the total. */}
                  {depositIsCharged && chargedSecurityDeposit() > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        Security deposit
                        <span className="text-xs text-muted-foreground/70 ml-1">(refundable)</span>
                      </span>
                      <span className="font-medium">{fmt(chargedSecurityDeposit())}</span>
                    </div>
                  )}

                  {/* Grand Total - Highlighted Section */}
                  <div className="mt-3 bg-accent/10 border-2 border-accent/30 rounded-lg p-4 -mx-2">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="text-xs text-muted-foreground block">Amount Due</span>
                        <span className="text-lg font-semibold">Grand Total</span>
                      </div>
                      <span className="text-3xl font-bold text-accent">
                        {fmt(calculateGrandTotal())}
                      </span>
                    </div>
                  </div>

                  {/* Pre-Authorization — shown SEPARATELY below the total. It is a
                      refundable hold placed on the card to validate it, NOT a charge,
                      so it is deliberately excluded from the Grand Total above. */}
                  {!depositIsCharged && calculateSecurityDeposit() > 0 && (
                    <div className="mt-3 rounded-lg border border-dashed border-muted-foreground/30 bg-muted/30 px-4 py-3">
                      <div className="flex justify-between items-center text-sm">
                        <span className="font-medium">{tenant?.deposit_charge_enabled ? 'Security deposit' : 'Pre-Authorization hold'}</span>
                        <span className="font-semibold">{fmt(calculateSecurityDeposit())}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {tenant?.deposit_charge_enabled
                          ? 'Charged with your booking and included in the total above. Refunded after your rental, less any damage or unpaid charges.'
                          : 'A temporary hold placed on your card to verify it — released after your rental. This is not part of your total.'}
                      </p>
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground mt-4">
                    You'll receive a digital receipt immediately.
                  </p>
                </>
              )}
            </div>

            {/* Promo Code */}
            <div className="mt-4 space-y-2">
              <Label htmlFor="promoCode" className="text-sm font-medium">Promo Code</Label>
              <div className="flex gap-2">
                <Input
                  id="promoCode"
                  placeholder="Enter code"
                  value={promoCode}
                  onChange={(e) => onPromoCodeChange(e.target.value)}
                  className={cn("h-9", promoError ? "border-destructive" : promoDetails ? "border-green-500" : "")}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-4"
                  onClick={() => onApplyPromo(promoCode)}
                  disabled={promoLoading || !promoCode}
                >
                  Apply
                </Button>
              </div>
              {promoError && <p className="text-xs text-destructive">{promoError}</p>}
              {promoDetails && (
                <p className="text-xs text-green-600 font-medium flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {promoDetails.source === 'duration'
                    ? `${promoDetails.value}% long-rental discount applied automatically${durationDiscountBlocked ? ' (removed for installment plans)' : ''}`
                    : promoDetails.type === 'percentage' ? `${promoDetails.value}% off` : `${fmt(promoDetails.value)} off`}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-3">
              <Button
                onClick={handlePayment}
                disabled={isProcessing || sendingDocuSign || !agreeTerms || !agreeCharges}
                className="w-full gradient-accent hover-lift"
                size="lg"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : sendingDocuSign ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending Agreement...
                  </>
                ) : isEnquiry && getPayableAmount() === 0 ? (
                  <>
                    Submit Inquiry
                  </>
                ) : isEnquiry ? (
                  <>
                    <CreditCard className="w-4 h-4 mr-2" />
                    Pay Deposit {fmt(getPayableAmount())}
                  </>
                ) : selectedInstallmentPlan && selectedInstallmentPlan.type !== 'full' && installmentsEnabled ? (
                  <>
                    <CreditCard className="w-4 h-4 mr-2" />
                    Pay {fmt(selectedInstallmentPlan.upfrontTotal)} & Setup Installments
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4 mr-2" />
                    Confirm & Pay {fmt(calculateGrandTotal())}
                  </>
                )}
              </Button>

              <Button
                onClick={onBack}
                variant="outline"
                className="w-full"
                size="lg"
                disabled={isProcessing}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Back to Vehicles
              </Button>

              {/* Only show Stripe security message if payment is required */}
              {getPayableAmount() > 0 && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center pt-2">
                  {tenant?.logo_url ? (
                    <img src={tenant.logo_url} alt={tenant?.app_name || tenant?.company_name || ''} className="h-4 w-auto object-contain" />
                  ) : (
                    <Shield className="w-4 h-4" />
                  )}
                  <span>{securedByLine(tenant?.payment_provider)}</span>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Invoice Dialog */}
      {generatedInvoice && createdRentalData && (
        <InvoiceDialog
          open={showInvoiceDialog}
          onOpenChange={setShowInvoiceDialog}
          onSignAgreement={handleSendDocuSign}
          invoice={generatedInvoice}
          isEnquiry={isEnquiry}
          payableAmount={getPayableAmount()}
          promoDetails={promoDetails}
          customer={{
            name: formData.customerName,
            email: formData.customerEmail,
            phone: formData.customerPhone,
          }}
          vehicle={{
            // Resolved here, so the invoice never has to know the tenant flag.
            reg: displayRegistration(selectedVehicle, tenant),
            make: selectedVehicle.make,
            model: selectedVehicle.model,
          }}
          rental={{
            start_date: formData.pickupDate,
            end_date: formData.dropoffDate,
            monthly_amount: createdRentalData.rental.monthly_amount,
          }}
          selectedExtras={Object.entries(selectedExtras).map(([extraId, qty]) => {
            const extra = extras.find((e: any) => e.id === extraId);
            return { name: extra?.name || 'Extra', quantity: qty, price: extra?.price || 0, billing_type: (extra?.billing_type || 'per_trip') as 'per_trip' | 'per_day' };
          }).filter(e => e.quantity > 0)}
          rentalDays={rentalDuration?.days || 1}
          rentalBreakdown={hideBreakdown ? [] : rentalBreakdown}
        />
      )}

      {/* Auth Prompt Dialog - shown before payment for unauthenticated users */}
      <AuthPromptDialog
        open={showAuthDialog}
        onOpenChange={setShowAuthDialog}
        prefillEmail={formData.customerEmail}
        customerName={formData.customerName}
        customerPhone={formData.customerPhone}
        onSkip={() => {
          setShowAuthDialog(false);
          proceedWithPayment();
        }}
        onSuccess={() => {
          setShowAuthDialog(false);
          proceedWithPayment();
        }}
      />

      {/* Checkout progress overlay */}
      <CheckoutProgressOverlay
        isVisible={checkoutProgress > 0}
        currentStep={checkoutProgress}
        steps={checkoutSteps}
      />

    </div>
  );
}
