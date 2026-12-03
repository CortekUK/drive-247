import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { PhoneInput, COUNTRY_CODES } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TimePicker } from "@/components/ui/time-picker";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { supabase, supabaseUntyped } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { rentalOccupiesWindow, todayStr } from "@/lib/vehicle-availability";
import { toast } from "sonner";
import { ChevronRight, ChevronLeft, Check, Baby, Coffee, MapPin, UserCheck, Car, Crown, TrendingUp, Users as GroupIcon, Calculator, Shield, CheckCircle, CalendarIcon, Clock, Search, Grid3x3, List, SlidersHorizontal, X, AlertCircle, AlertTriangle, FileCheck, RefreshCw, Upload, Gauge, User, Loader2, Globe, Briefcase, ExternalLink, Mail, Phone as PhoneIcon, Maximize2 } from "lucide-react";
import { format, differenceInHours } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { cn } from "@/lib/utils";
import BookingConfirmation from "./BookingConfirmation";
import LocationPicker from "./LocationPicker";
import BookingCheckoutStep from "./BookingCheckoutStep";
import ExtrasSelector from "./booking/extras-selector";
import { useRentalExtras } from "@/hooks/use-rental-extras";
import InsuranceUploadDialog from "./insurance-upload-dialog";
import BonzahInsuranceSelector from "./BonzahInsuranceSelector";
import BonzahDetailsForm from "./BonzahDetailsForm";
import type { BonzahDetailsValues } from "./BonzahDetailsForm";
import type { CoverageOptions } from "@/hooks/useBonzahPremium";
import { useBonzahVehicleEligibility } from "@/hooks/useBonzahVehicleEligibility";
import AIScanProgress from "./ai-scan-progress";
import AIVerificationQR from "./AIVerificationQR";
import { stripePromise } from "@/config/stripe";
import { usePageContent, defaultHomeContent, mergeWithDefaults } from "@/hooks/usePageContent";
import { useWorkingHours, getWorkingHoursForDate } from "@/hooks/useWorkingHours";
import { trackBookingProgress, takeResumedBooking, clearResumeParam, isUpcomingIsoDate, type BookingStage } from "@/lib/abandoned-booking-tracker";
import { isInsuranceExemptTenant, isBonzahSellable } from "@/config/tenant-config";
import { canCustomerBook } from "@/lib/tenantQueries";
import { sanitizeName, sanitizeEmail, sanitizePhone, sanitizeLocation, sanitizeTextArea, isInputSafe } from "@/lib/sanitize";
import { formatVerificationProvider } from "@/lib/verification-provider";
import { useCustomerAuthStore } from "@/stores/customer-auth-store";
import { useBookingStore, initialWidgetFormData, type WidgetFormData } from "@/stores/booking-store";
import { useCustomerVerification } from "@/hooks/use-customer-verification";
import { AuthPromptDialog } from "@/components/booking/AuthPromptDialog";
import { CbpBookStepper } from "@/components/custom-booking-page/book-stepper";
import { CbpVehicleStep, type CbpCar, type CbpVehicleStepProps } from "@/components/custom-booking-page/vehicle-step";
import { BlockedAccountDialog } from "@/components/BlockedAccountDialog";
import { getTimezonesByRegion, findTimezone, getDetectedTimezone } from "@/lib/timezones";
import { useCustomerDocuments, getDocumentStatus } from "@/hooks/use-customer-documents";
import { useGigDriverImages } from "@/hooks/use-gig-driver-images";
import GigDriverUploadDialog from "@/components/booking/gig-driver-upload-dialog";
import VehicleImageLightbox from "@/components/booking/VehicleImageLightbox";
import { optimizedImageUrl } from "@/lib/optimize-image";
import { formatCurrency, getEarthRadius, metersToUnit, getPerMonthLabel, getUnlimitedLabel, getDistanceUnitLong, getDistanceUnitShort, getMileageTierLabel, formatDistance } from "@/lib/format-utils";
import type { DistanceUnit } from "@/lib/format-utils";
import { getMileageTier, getTierMileage, calculateTotalMileageAllowance, isUnlimitedMileage, getUnlimitedMileageOption } from "@/lib/mileage-utils";
import { useDynamicPricing } from "@/hooks/use-dynamic-pricing";
import { calculateRentalPriceBreakdown, parseDateString as parseDateStringSafe } from "@/lib/calculate-rental-price";
import { parseDateOnly } from "@/lib/date-utils";
import { SignedBlurredImage } from "@/components/signed-document-image";
import { calcExtrasTotal } from "@/lib/calculate-extras-total";
import { clampToBonzahStart, bonzahRentalHasStarted, bonzahOriginalBlockedReason, BONZAH_MIN_MINUTES_BEFORE_PICKUP } from "@/lib/bonzah-dates";
import {
  vehiclePublicColumns,
  displayRegistration,
  vehicleDisplayName,
  canSearchByRegistration,
  VEHICLE_PHOTO_COLUMNS,
  customerPhotoUrl,
} from "@/lib/vehicle-identity";
interface VehiclePhoto {
  photo_url: string;
}

interface Vehicle {
  id: string;
  // Portal schema fields
  reg: string;
  make: string | null;
  model: string | null;
  colour: string | null;
  acquisition_type: string | null;
  purchase_price: number | null;
  acquisition_date: string | null;
  status: string | null;
  created_at: string | null;
  // Rental rates from portal (note: API uses _rent not _rate)
  monthly_rent?: number | null;
  daily_rent?: number | null;
  weekly_rent?: number | null;
  photo_url?: string | null;
  vehicle_photos?: VehiclePhoto[];
  description?: string | null;
  daily_mileage?: number | null;
  weekly_mileage?: number | null;
  monthly_mileage?: number | null;
  excess_mileage_rate?: number | null;
  unlimited_mileage_available?: boolean | null;
  unlimited_mileage_price_daily?: number | null;
  unlimited_mileage_price_weekly?: number | null;
  unlimited_mileage_price_monthly?: number | null;
}
interface PricingExtra {
  id: string;
  extra_name: string;
  price: number;
  description: string | null;
}
interface ExistingRental {
  id: string;
  vehicle_id: string;
  start_date: string;
  end_date: string;
  pickup_time: string | null;
  return_time: string | null;
}

function LiveClock({ timezone }: { timezone: string }) {
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [time, setTime] = useState(() =>
    new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true })
  );

  useEffect(() => {
    const safeTz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const fmt = () =>
      new Date().toLocaleTimeString('en-US', { timeZone: safeTz, hour: 'numeric', minute: '2-digit', hour12: true });
    setTime(fmt());
    const id = setInterval(() => setTime(fmt()), 30_000);
    return () => clearInterval(id);
  }, [timezone]);

  return (
    <div className="flex items-center gap-1.5">
      <Clock className="h-3.5 w-3.5 text-primary" />
      <span className="font-semibold text-foreground tabular-nums">{time}</span>
    </div>
  );
}

interface MultiStepBookingWidgetProps {
  /** Keep the customer in this booking after they verify their email (custom site). */
  stayInBookingAfterVerify?: boolean;
  /**
   * "custom-site" draws the step bar and vehicle step in the custom site's
   * design (custom-booking-page/book-stepper.tsx, vehicle-step.tsx). Only the
   * presentation changes: fleet, pricing, validation and checkout are this
   * component's, exactly as on the legacy site.
   */
  variant?: "legacy" | "custom-site";
  /** Vehicle type the customer picked on the custom site's search bar. */
  initialVehicleType?: string;
}

const MultiStepBookingWidget = ({
  stayInBookingAfterVerify = false,
  variant = "legacy",
  initialVehicleType,
}: MultiStepBookingWidgetProps = {}) => {
  const isCustomSite = variant === "custom-site";
  // Safari-safe date parser for YYYY-MM-DD strings
  // Safari doesn't support new Date("YYYY-MM-DD") format
  const parseDateString = (dateStr: string): Date => {
    if (!dateStr) return new Date();
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
  };

  const { tenant } = useTenant();
  const currencyCode = tenant?.currency_code || 'USD';
  const distanceUnit = (tenant?.distance_unit || 'miles') as DistanceUnit;
  const workingHours = useWorkingHours();
  const skipInsurance = isInsuranceExemptTenant(tenant?.id);
  // In Bonzah test mode the policy would be issued in the sandbox and is not real
  // cover, so the purchase option is hidden from customers. The "I have my own
  // insurance" upload path stays available either way.
  const bonzahSellable = isBonzahSellable(tenant);
  const {
    updateContext: updateBookingContext,
    formData, setFormData,
    currentStep, setCurrentStep,
    highestStepReached, setHighestStepReached,
    selectedExtras, setSelectedExtras,
    clearBooking,
  } = useBookingStore();

  // Dynamic pricing data
  const { holidays, vehicleOverrides, dailyPrices } = useDynamicPricing(formData.vehicleId || undefined);

  // Customer authentication state
  const { customerUser, session, loading: authLoading, initialized: authInitialized, refetchCustomerUser } = useCustomerAuthStore();
  const { data: customerVerification, isLoading: verificationLoading } = useCustomerVerification();
  const { data: customerDocuments } = useCustomerDocuments();
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [showBlockedDialog, setShowBlockedDialog] = useState(false);

  // Gig driver state (restored from localStorage)
  const [isGigDriver, setIsGigDriver] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('booking_isGigDriver');
      return saved === 'true';
    }
    return false;
  });
  const [showGigDriverUpload, setShowGigDriverUpload] = useState(false);
  const customerId = customerUser?.customer?.id;
  const { data: existingGigImages } = useGigDriverImages(customerId);
  const hasExistingGigImages = (existingGigImages?.length ?? 0) > 0;
  const { addPendingGigDriverFile, clearPendingGigDriverFiles, pendingGigDriverFiles } = useBookingStore();
  const [isCustomerDataPopulated, setIsCustomerDataPopulated] = useState(false);

  // Check if user is authenticated with valid session
  const isAuthenticated = !!customerUser && !!session;
  // Check if authenticated user is already verified
  const isCustomerAlreadyVerified = customerVerification?.review_result === 'GREEN' ||
    customerVerification?.status === 'approved' ||
    customerVerification?.status === 'verified' ||
    customerUser?.customer?.identity_verification_status === 'verified' ||
    customerUser?.customer?.identity_verification_status === 'manually_verified';
  // Check if customer already has DOB in their profile
  const customerHasDOB = !!customerUser?.customer?.date_of_birth;
  // Check if customer already has timezone in their profile
  const customerHasTimezone = !!customerUser?.customer?.timezone;
  // Check if customer already has phone in their profile
  const customerHasPhone = !!customerUser?.customer?.phone;
  // Check if customer's ID document has expired
  const isDocumentExpired = customerVerification?.document_expiry_date
    ? new Date(customerVerification.document_expiry_date) < new Date()
    : false;

  // currentStep comes from useBookingStore
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [extras, setExtras] = useState<PricingExtra[]>([]);
  // selectedExtras comes from useBookingStore
  const [loading, setLoading] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [bookingReference, setBookingReference] = useState("");
  const [bookingDetails, setBookingDetails] = useState<any>(null);
  const [calculatedDistance, setCalculatedDistance] = useState<number | null>(null);
  const [distanceOverride, setDistanceOverride] = useState(false);
  const stepContainerRef = useRef<HTMLDivElement>(null); // Ref for scrolling to step content on step change
  const [isStepTransitioning, setIsStepTransitioning] = useState(false);
  const transitionTimerRef = useRef<NodeJS.Timeout>();
  const transitionTimer2Ref = useRef<NodeJS.Timeout>();
  const transitionToStep = useCallback((targetStep: number) => {
    if (targetStep === currentStep || isStepTransitioning) return;
    // Track the highest step the user has legitimately reached
    setHighestStepReached(targetStep);
    // Phase 1: fade out content + show overlay (300ms for CSS transition)
    setIsStepTransitioning(true);
    transitionTimerRef.current = setTimeout(() => {
      // Phase 2: swap step while content is invisible behind overlay
      setCurrentStep(targetStep);
      // Phase 3: after overlay shows the animation, fade content back in
      transitionTimer2Ref.current = setTimeout(() => {
        setIsStepTransitioning(false);
      }, 600);
    }, 450);
  }, [currentStep, setCurrentStep, setHighestStepReached, isStepTransitioning]);
  // Cleanup transition timers on unmount
  useEffect(() => {
    return () => { clearTimeout(transitionTimerRef.current); clearTimeout(transitionTimer2Ref.current); };
  }, []);
  const [existingRentals, setExistingRentals] = useState<ExistingRental[]>([]); // Completed rentals for buffer time checking
  const [liveRentalRanges, setLiveRentalRanges] = useState<{ vehicle_id: string; start_date: string; end_date: string | null; status: string | null }[]>([]); // Live rentals with dates + status — excludes vehicles booked over the chosen window OR still out on an overdue Active rental
  const [blockedDateRanges, setBlockedDateRanges] = useState<{ vehicle_id: string | null; start_date: string; end_date: string }[]>([]); // Manual blocked_dates (e.g. car rented on Turo); filtered by date overlap at render time
  const submitInFlightRef = useRef(false); // Synchronous re-entrancy lock — blocks double-click duplicate submits before `loading` state updates
  const [errors, setErrors] = useState<{
    [key: string]: string;
  }>({});

  // CMS Content for booking header
  const { data: rawCmsContent } = usePageContent("home");
  const cmsContent = mergeWithDefaults(rawCmsContent, defaultHomeContent);

  // Step 2 enhancements
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortBy, setSortBy] = useState("recommended");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [originalPriceRange, setOriginalPriceRange] = useState<[number, number]>([0, 1000]); // Store original dynamic range
  const [priceFilterMode, setPriceFilterMode] = useState<"daily" | "weekly" | "monthly">("daily"); // Price filter mode
  const [filters, setFilters] = useState({
    transmission: [] as string[],
    fuel: [] as string[],
    seats: [2, 7] as [number, number],
    priceRange: [0, 1000] as [number, number]
  });
  const searchDebounceTimer = useRef<NodeJS.Timeout>();
  const phoneSaveTimer = useRef<NodeJS.Timeout>();

  // Auto-save phone to customer profile for authenticated users (debounced)
  const savePhoneToProfile = useCallback((phone: string) => {
    if (!isAuthenticated || !customerUser?.customer_id) return;
    // Only save if different from what's in the profile
    if (phone === customerUser?.customer?.phone) return;
    clearTimeout(phoneSaveTimer.current);
    phoneSaveTimer.current = setTimeout(async () => {
      try {
        await supabase
          .from('customers')
          .update({ phone: phone || null })
          .eq('id', customerUser.customer_id);
        // Refresh customer data in store so other pages pick it up
        refetchCustomerUser();
      } catch (err) {
        console.error('Failed to auto-save phone:', err);
      }
    }, 1000);
  }, [isAuthenticated, customerUser?.customer_id, customerUser?.customer?.phone]);
  // A signed-in customer sees their details read-only, but step 4 requires a
  // phone number their account may not have — and with no field on screen the
  // "Continue to Review" button failed silently. Once that is noticed, a phone
  // field stays open for this step; it must not vanish mid-typing when the
  // number autosaves to their profile and flows back into formData.
  const [accountPhoneMissing, setAccountPhoneMissing] = useState(false);
  useEffect(() => {
    if (currentStep === 4 && isAuthenticated && isCustomerDataPopulated && !formData.customerPhone) {
      setAccountPhoneMissing(true);
    }
  }, [currentStep, isAuthenticated, isCustomerDataPopulated, formData.customerPhone]);
  const [expandedDescriptions, setExpandedDescriptions] = useState<Set<string>>(new Set());
  const [vehicleImageIndex, setVehicleImageIndex] = useState<Record<string, number>>({});
  // Vehicle photo lightbox (full-screen gallery)
  const [lightboxVehicleId, setLightboxVehicleId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  // formData comes from useBookingStore (persisted to sessionStorage)

  // Fetch rental extras for the selected vehicle
  const { extras: availableExtras, isLoading: extrasLoading } = useRentalExtras(formData.vehicleId || null);

  // Bonzah vehicle eligibility check
  const eligibilityVehicle = vehicles.find(v => v.id === formData.vehicleId);
  const {
    isEligible: isBonzahEligible,
    isLoading: isBonzahEligibilityLoading,
    reason: bonzahIneligibilityReason,
  } = useBonzahVehicleEligibility({
    vehicleMake: eligibilityVehicle?.make || null,
    vehicleModel: eligibilityVehicle?.model || null,
    enabled: !skipInsurance && !!formData.vehicleId,
  });

  // Calculate working hours for the selected pickup date (per-day hours)
  const pickupDateWorkingHours = useMemo(() => {
    // If no pickup date selected, use the current day's working hours from the hook
    if (!formData.pickupDate) {
      return {
        enabled: workingHours.isDayEnabled,
        open: workingHours.openTime,
        close: workingHours.closeTime,
        isAlwaysOpen: workingHours.isAlwaysOpen,
      };
    }
    // Get the working hours for the specific pickup date
    const pickupDate = parseDateString(formData.pickupDate);
    return getWorkingHoursForDate(pickupDate, tenant);
  }, [formData.pickupDate, tenant, workingHours]);

  // Calculate working hours for the selected dropoff date (per-day hours)
  const dropoffDateWorkingHours = useMemo(() => {
    // If no dropoff date selected, use the current day's working hours from the hook
    if (!formData.dropoffDate) {
      return {
        enabled: workingHours.isDayEnabled,
        open: workingHours.openTime,
        close: workingHours.closeTime,
        isAlwaysOpen: workingHours.isAlwaysOpen,
      };
    }
    // Get the working hours for the specific dropoff date
    const dropoffDate = parseDateString(formData.dropoffDate);
    return getWorkingHoursForDate(dropoffDate, tenant);
  }, [formData.dropoffDate, tenant, workingHours]);

  // Compute effective open time for pickup — on the earliest date, enforce lead time
  const effectivePickupOpen = useMemo(() => {
    if (pickupDateWorkingHours.isAlwaysOpen || !pickupDateWorkingHours.enabled) return undefined;
    const baseOpen = pickupDateWorkingHours.open;
    if (!formData.pickupDate) return baseOpen;

    const leadTimeHours = tenant?.booking_lead_time_hours ?? 24;
    // Round the rolling cutoff up to a five-minute slot. Showing a truncated
    // minute (for example 6:05 when the real cutoff is 6:05:42) makes that
    // displayed boundary fail the exact lead-time validation on Continue.
    const slotMs = 5 * 60 * 1000;
    const earliestPickup = new Date(
      Math.ceil((Date.now() + leadTimeHours * 60 * 60 * 1000) / slotMs) * slotMs
    );
    const pickupDate = parseDateString(formData.pickupDate);
    const tenantTimezone = workingHours.timezone;

    // Only adjust on the boundary date (earliest allowed day)
    if (format(pickupDate, 'yyyy-MM-dd') === formatInTimeZone(earliestPickup, tenantTimezone, 'yyyy-MM-dd')) {
      const leadTimeStr = formatInTimeZone(earliestPickup, tenantTimezone, 'HH:mm');
      // Use the later of business open and lead time cutoff
      const [baseH, baseM] = baseOpen.split(':').map(Number);
      const baseMinutes = baseH * 60 + baseM;
      const [leadH, leadM] = leadTimeStr.split(':').map(Number);
      const leadMinutes = leadH * 60 + leadM;
      return leadMinutes > baseMinutes ? leadTimeStr : baseOpen;
    }
    return baseOpen;
  }, [pickupDateWorkingHours, formData.pickupDate, tenant, workingHours.timezone]);

  // Compute effective open time for return — on the earliest date, enforce min rental
  const effectiveReturnOpen = useMemo(() => {
    if (dropoffDateWorkingHours.isAlwaysOpen || !dropoffDateWorkingHours.enabled) return undefined;
    const baseOpen = dropoffDateWorkingHours.open;
    if (!formData.pickupDate || !formData.pickupTime || !formData.dropoffDate) return baseOpen;

    const minTotalHours = Math.max(1, (tenant?.min_rental_days ?? 0) * 24 + (tenant?.min_rental_hours ?? 1));
    const pickupDateTime = new Date(`${formData.pickupDate}T${formData.pickupTime}:00`);
    const earliestReturn = new Date(pickupDateTime.getTime() + minTotalHours * 60 * 60 * 1000);
    const dropoffDate = parseDateString(formData.dropoffDate);

    // Only adjust on the boundary date (earliest allowed return day)
    if (format(dropoffDate, 'yyyy-MM-dd') === format(earliestReturn, 'yyyy-MM-dd')) {
      const returnHH = earliestReturn.getHours().toString().padStart(2, '0');
      const returnMM = earliestReturn.getMinutes().toString().padStart(2, '0');
      const returnTimeStr = `${returnHH}:${returnMM}`;
      // Use the later of business open and min rental cutoff
      const [baseH, baseM] = baseOpen.split(':').map(Number);
      const baseMinutes = baseH * 60 + baseM;
      const returnMinutes = earliestReturn.getHours() * 60 + earliestReturn.getMinutes();
      return returnMinutes > baseMinutes ? returnTimeStr : baseOpen;
    }
    return baseOpen;
  }, [dropoffDateWorkingHours, formData.pickupDate, formData.pickupTime, formData.dropoffDate, tenant]);

  // Insurance state (restored from localStorage)
  const [hasInsurance, setHasInsurance] = useState<boolean | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('booking_hasInsurance');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    }
    return null;
  });
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [uploadedDocumentId, setUploadedDocumentId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('booking_uploadedDocumentId');
    }
    return null;
  });
  const [selectedExistingDocument, setSelectedExistingDocument] = useState<string | null>(null);

  // Filter to get only valid insurance documents for logged-in users
  const existingInsuranceDocuments = customerDocuments?.filter(doc =>
    doc.document_type === 'Insurance Certificate' &&
    getDocumentStatus(doc.end_date) !== 'Expired'
  ) || [];
  const [scanningDocument, setScanningDocument] = useState(false);

  // Bonzah insurance state
  const [bonzahCoverage, setBonzahCoverage] = useState<CoverageOptions>({
    cdw: false,
    rcli: false,
    sli: false,
    pai: false,
  });
  const [bonzahPremium, setBonzahPremium] = useState<number>(0);
  const [bonzahPolicyId, setBonzahPolicyId] = useState<string | null>(null);
  const [bonzahDetailsCompleted, setBonzahDetailsCompleted] = useState(false);

  // Identity verification state
  const [verificationSessionId, setVerificationSessionId] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<'init' | 'pending' | 'verified' | 'rejected'>('init');
  const [isVerifying, setIsVerifying] = useState(false);

  // AI verification state
  const [aiSessionData, setAiSessionData] = useState<{
    sessionId: string;
    qrUrl: string;
    expiresAt: Date;
  } | null>(null);

  // Verification images state
  const [verificationImages, setVerificationImages] = useState<{
    document_front_url: string | null;
    document_back_url: string | null;
    selfie_image_url: string | null;
  } | null>(null);
  const [promoDetails, setPromoDetails] = useState<{
    code: string;
    type: "percentage" | "fixed_amount";
    value: number;
    id: string;
    // "manual" = customer typed the code; "duration" = auto-applied by rental length.
    // Duration discounts apply to fixed pay-in-full rentals only (gated out of
    // installments downstream in BookingCheckoutStep).
    source?: "manual" | "duration";
    minDurationDays?: number;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [locationCoords, setLocationCoords] = useState({
    pickupLat: null as number | null,
    pickupLon: null as number | null,
    dropoffLat: null as number | null,
    dropoffLon: null as number | null
  });

  // Initialize customer timezone - priority: 1) customer's saved timezone, 2) tenant's timezone
  useEffect(() => {
    // If customer has a saved timezone, always use it (takes priority)
    if (isAuthenticated && customerUser?.customer?.timezone) {
      setFormData(prev => ({ ...prev, customerTimezone: customerUser.customer.timezone || '' }));
    } else if (!formData.customerTimezone && tenant?.timezone) {
      // Only use tenant's timezone as fallback if no timezone is set yet
      setFormData(prev => ({ ...prev, customerTimezone: tenant.timezone || '' }));
    }
  }, [tenant?.timezone, isAuthenticated, customerUser?.customer?.timezone]);

  // Persist booking-local state to localStorage so it survives tab close/refresh
  useEffect(() => {
    localStorage.setItem('booking_isGigDriver', String(isGigDriver));
  }, [isGigDriver]);

  useEffect(() => {
    if (hasInsurance === null) {
      localStorage.removeItem('booking_hasInsurance');
    } else {
      localStorage.setItem('booking_hasInsurance', String(hasInsurance));
    }
  }, [hasInsurance]);

  useEffect(() => {
    if (uploadedDocumentId) {
      localStorage.setItem('booking_uploadedDocumentId', uploadedDocumentId);
    } else {
      localStorage.removeItem('booking_uploadedDocumentId');
    }
  }, [uploadedDocumentId]);

  // Auto-populate fixed addresses when tenant loads
  // This ensures form data is set even if LocationPicker's useEffect has timing issues
  useEffect(() => {
    if (!tenant) return;
    const pickupFixedEnabled = tenant.pickup_fixed_enabled ?? tenant.fixed_address_enabled ?? false;
    const returnFixedEnabled = tenant.return_fixed_enabled ?? tenant.fixed_address_enabled ?? false;

    setFormData(prev => {
      const updates: Partial<typeof prev> = {};
      if (!prev.pickupLocation && pickupFixedEnabled && tenant.fixed_pickup_address) {
        updates.pickupLocation = tenant.fixed_pickup_address;
        updates.pickupDeliveryFee = 0;
      }
      if (!prev.dropoffLocation && returnFixedEnabled && tenant.fixed_return_address) {
        updates.dropoffLocation = tenant.fixed_return_address;
        updates.returnDeliveryFee = 0;
      }
      if (Object.keys(updates).length === 0) return prev;
      return { ...prev, ...updates };
    });
  }, [tenant?.id, tenant?.fixed_pickup_address, tenant?.fixed_return_address]);

  useEffect(() => {
    loadData();
  }, []);


  useEffect(() => {
    // Load view mode from localStorage
    const savedViewMode = localStorage.getItem('viewMode');
    if (savedViewMode === 'grid' || savedViewMode === 'list') {
      setViewMode(savedViewMode);
    }

    // Load verification data from localStorage (persist across refreshes)
    // But expire after 30 minutes to prevent stale verified state on new visits
    const savedVerificationSessionId = localStorage.getItem('verificationSessionId');
    const savedVerificationStatus = localStorage.getItem('verificationStatus') as 'init' | 'pending' | 'verified' | 'rejected' | null;
    const savedVerificationTimestamp = localStorage.getItem('verificationTimestamp');
    const savedVerifiedName = localStorage.getItem('verifiedCustomerName');
    const savedLicenseNumber = localStorage.getItem('verifiedLicenseNumber');

    // How long a stored verification handle stays usable.
    //
    // A verification that has already PASSED is a result we only need long
    // enough to carry into checkout, so ten minutes is right for it.
    //
    // One still in flight is different: the person has walked away to their
    // phone, is scanning a QR, photographing both sides of a licence and
    // taking a selfie, possibly on bad mobile data. Ten minutes routinely is
    // not enough, and expiring early deletes verificationSessionId — the only
    // key that connects their verification to the customer created at
    // checkout. The server keeps the QR session valid for three hours
    // (qr_session_expires_at, set in create-ai-verification-session), so match
    // that: the server is the authority and rejects anything genuinely stale.
    const VERIFICATION_EXPIRY_MS =
      savedVerificationStatus === 'pending'
        ? 3 * 60 * 60 * 1000   // in flight — mirrors the server's QR session TTL
        : 10 * 60 * 1000;      // already decided
    const isExpired = savedVerificationTimestamp
      ? (Date.now() - parseInt(savedVerificationTimestamp, 10)) > VERIFICATION_EXPIRY_MS
      : true; // If no timestamp, consider it expired

    if (savedVerificationSessionId && savedVerificationStatus && !isExpired) {
      setVerificationSessionId(savedVerificationSessionId);
      setVerificationStatus(savedVerificationStatus);
      // Only restore verification session ID and license number from localStorage
      // DO NOT restore customerName here - it will be handled by auth auto-populate for authenticated users
      // This prevents localStorage data from overwriting the authenticated user's actual account data
      setFormData(prev => ({
        ...prev,
        verificationSessionId: savedVerificationSessionId,
        // Only restore license number (not name - that comes from auth or will be entered by user)
        ...(savedLicenseNumber && { licenseNumber: savedLicenseNumber }),
      }));
      console.log('Loaded verification session from localStorage:', savedVerificationSessionId, savedVerificationStatus);
    } else if (isExpired && savedVerificationSessionId) {
      // Clear expired verification data
      console.log('Verification data expired, clearing...');
      localStorage.removeItem('verificationSessionId');
      localStorage.removeItem('verificationStatus');
      localStorage.removeItem('verificationTimestamp');
      localStorage.removeItem('verificationToken');
      localStorage.removeItem('verifiedCustomerName');
      localStorage.removeItem('verifiedLicenseNumber');
      localStorage.removeItem('verificationVendorData');
    }

    // Restore promo code from localStorage
    const savedPromoCode = localStorage.getItem('appliedPromoCode');
    const savedPromoDetails = localStorage.getItem('appliedPromoDetails');
    if (savedPromoCode && savedPromoDetails) {
      try {
        const promoDetailsData = JSON.parse(savedPromoDetails);
        // Only manual codes are persisted; treat a restored code as manual so the
        // duration auto-apply never silently overrides a code the customer entered.
        setFormData(prev => ({ ...prev, promoCode: savedPromoCode }));
        setPromoDetails({ ...promoDetailsData, source: promoDetailsData.source || "manual" });
        console.log('Restored promo code from localStorage:', savedPromoCode);
      } catch (e) {
        console.error('Failed to parse saved promo details:', e);
        localStorage.removeItem('appliedPromoCode');
        localStorage.removeItem('appliedPromoDetails');
      }
    }

    // Handle window focus - re-check verification when the user comes back to this
    // tab (e.g. after finishing the AI flow on their phone).
    // This is critical for iOS Safari which throttles background tabs
    const handleWindowFocus = async () => {
      const pendingSessionId = localStorage.getItem('verificationSessionId');
      const currentStatus = localStorage.getItem('verificationStatus');

      // Only check if status is pending (user might have completed verification in popup)
      if (pendingSessionId && currentStatus === 'pending') {
        console.log('Window focused - checking verification status for iOS Safari...');
        const status = await checkVerificationStatus(pendingSessionId);
        if (status) {
          if (status.review_result === 'GREEN') {
            setVerificationStatus('verified');
            localStorage.setItem('verificationStatus', 'verified');
            localStorage.setItem('verificationTimestamp', Date.now().toString());
            console.log('Verification updated on window focus');
            // Auto-populate form with verified data
            populateFormWithVerifiedData(status);
          } else if (status.review_result === 'RED') {
            setVerificationStatus('rejected');
            localStorage.setItem('verificationStatus', 'rejected');
            toast.error("Identity verification failed.");
          }
        }
      }
    };

    // Handle visibility change - also check when tab becomes visible
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleWindowFocus(); // Reuse same logic
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [tenant?.id]);

  // Note: Verification no longer resets when customer details change
  // Users can freely edit their details after verification
  // The verification session ID remains valid

  // Scroll to step container when step changes
  const lastScrolledStepRef = useRef<number | null>(null);
  useEffect(() => {
    // Only when the step CHANGES, never on the first render. This effect also
    // ran on mount, so every visitor to a legacy home page was jumped straight
    // down to this widget instead of seeing the hero at the top (Posh2Lux,
    // Nov 2026). The step restored from localStorage is already in place on the
    // first render, so remembering it here does not swallow a real change.
    if (lastScrolledStepRef.current === null || lastScrolledStepRef.current === currentStep) {
      lastScrolledStepRef.current = currentStep;
      return;
    }
    lastScrolledStepRef.current = currentStep;
    // The custom site's booking page is only the booking: its top holds the
    // step bar, which scrolling to the container would tuck under the header.
    if (isCustomSite) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (stepContainerRef.current) {
      const element = stepContainerRef.current;
      const elementTop = element.getBoundingClientRect().top + window.scrollY;
      const offset = 100; // Keep some space from top
      window.scrollTo({
        top: elementTop - offset,
        behavior: 'smooth'
      });
    }
  }, [currentStep, isCustomSite]);

  // Auto-calculate distance when both locations are selected or changed
  useEffect(() => {
    const {
      pickupLat,
      pickupLon,
      dropoffLat,
      dropoffLon
    } = locationCoords;
    if (pickupLat && pickupLon && dropoffLat && dropoffLon) {
      estimateDistance();
    }
  }, [locationCoords]);

  // Handle pre-filled service from Chauffeur Services page
  useEffect(() => {
    const prefilledRequirements = sessionStorage.getItem('prefilledRequirements');
    if (prefilledRequirements) {
      setFormData(prev => ({
        ...prev,
        specialRequests: prefilledRequirements
      }));

      // Clear sessionStorage after using
      sessionStorage.removeItem('prefilledService');
      sessionStorage.removeItem('prefilledRequirements');
    }
  }, [tenant?.id]);

  // formData, currentStep, selectedExtras live directly in Zustand store
  // (persisted to sessionStorage) — no sync/restore needed.

  // Auto-populate DOB from customer profile on Step 1 (when authenticated)
  useEffect(() => {
    if (isAuthenticated && authInitialized && !authLoading && customerUser?.customer?.date_of_birth) {
      // Only update if DOB is empty (don't overwrite if user manually changed it)
      if (!formData.driverDOB) {
        console.log('Auto-populating DOB from customer profile:', customerUser.customer.date_of_birth);
        setFormData(prev => ({ ...prev, driverDOB: customerUser.customer.date_of_birth }));
      }
    }
  }, [isAuthenticated, authInitialized, authLoading, customerUser?.customer?.date_of_birth]);

  // Auto-populate customer data when authenticated user reaches Step 4
  // IMPORTANT: For authenticated users, ALWAYS use their account data, overwriting any stale cached data
  useEffect(() => {
    // Only auto-populate once and only when on step 4 with authenticated user
    if (currentStep === 4 && isAuthenticated && !isCustomerDataPopulated && !authLoading && authInitialized) {
      const customer = customerUser?.customer;
      if (customer) {
        console.log('Auto-populating form with authenticated customer data:', customer.name);

        // Build update object with available customer data
        // For authenticated users, ALWAYS overwrite with their actual account data
        // This ensures we don't show stale cached data from sessionStorage
        const updates: Partial<typeof formData> = {};

        // Always use authenticated user's data (overwrite any stale cached values)
        if (customer.name) {
          updates.customerName = customer.name;
        }
        if (customer.email) {
          updates.customerEmail = customer.email;
        }
        if (customer.phone) {
          updates.customerPhone = customer.phone;
        }
        if (customer.date_of_birth) {
          updates.driverDOB = customer.date_of_birth;
        }
        // Populate address/license fields from customer profile
        if (customer.address_street) updates.addressStreet = customer.address_street;
        if (customer.address_city) updates.addressCity = customer.address_city;
        if (customer.address_state) updates.addressState = customer.address_state;
        if (customer.address_zip) updates.addressZip = customer.address_zip;
        if (customer.license_number) updates.licenseNumber = customer.license_number;
        if (customer.license_state) updates.licenseState = customer.license_state;

        // For authenticated users, ALWAYS clear localStorage verification data
        // Their verification status comes from their account, not localStorage
        // This prevents stale localStorage data from a different session/user from affecting the UI
        console.log('Clearing localStorage verification for authenticated user');
        localStorage.removeItem('verificationSessionId');
        localStorage.removeItem('verificationStatus');
        localStorage.removeItem('verificationTimestamp');
        localStorage.removeItem('verificationToken');
        localStorage.removeItem('verifiedCustomerName');
        localStorage.removeItem('verifiedLicenseNumber');
        localStorage.removeItem('verificationVendorData');

        // If customer is already verified from their account, set verification status
        if (isCustomerAlreadyVerified) {
          setVerificationStatus('verified');
          // Store the verification session ID if available
          if (customerVerification?.session_id) {
            setVerificationSessionId(customerVerification.session_id);
            updates.verificationSessionId = customerVerification.session_id;
          }
          // Use name from ID verification document (more accurate than account name)
          if (customerVerification?.first_name || customerVerification?.last_name) {
            const verifiedName = `${customerVerification.first_name || ''} ${customerVerification.last_name || ''}`.trim();
            if (verifiedName) {
              updates.customerName = verifiedName;
            }
          }
          // Set license number from verification if available
          if (customerVerification?.document_number) {
            updates.licenseNumber = customerVerification.document_number;
          }
          // Set DOB from verification if available and not already set
          if (customerVerification?.date_of_birth && !updates.driverDOB) {
            updates.driverDOB = customerVerification.date_of_birth;
          }
        } else {
          // User is authenticated but NOT verified yet - reset verification state to init
          // This ensures they go through verification process fresh
          setVerificationStatus('init');
          setVerificationSessionId('');
        }

        // Apply updates - this overwrites any stale data
        if (Object.keys(updates).length > 0) {
          setFormData(prev => ({ ...prev, ...updates }));
        }

        setIsCustomerDataPopulated(true);
      }
    }
  }, [currentStep, isAuthenticated, isCustomerDataPopulated, authLoading, authInitialized, customerUser, customerVerification, isCustomerAlreadyVerified]);

  // Reset populated flag when user logs out
  useEffect(() => {
    if (!isAuthenticated && isCustomerDataPopulated) {
      setIsCustomerDataPopulated(false);
    }
  }, [isAuthenticated, isCustomerDataPopulated]);

  // Handle mid-booking sign-in: When user signs in during booking flow (any step),
  // immediately update their data and verification status
  // This handles the case: user skips auth at step 4, goes to step 5, then signs in
  useEffect(() => {
    // Only trigger when user becomes authenticated AND we haven't populated yet
    // AND we're past the initial loading state
    if (isAuthenticated && !isCustomerDataPopulated && authInitialized && !authLoading && !verificationLoading) {
      const customer = customerUser?.customer;
      if (customer) {
        console.log('Mid-booking sign-in detected, syncing user data:', customer.name);

        // Build update object with customer data
        const updates: Partial<typeof formData> = {};

        if (customer.name) {
          updates.customerName = customer.name;
        }
        if (customer.email) {
          updates.customerEmail = customer.email;
        }
        if (customer.phone) {
          updates.customerPhone = customer.phone;
        }
        // Populate address/license fields from customer profile
        if (customer.address_street) updates.addressStreet = customer.address_street;
        if (customer.address_city) updates.addressCity = customer.address_city;
        if (customer.address_state) updates.addressState = customer.address_state;
        if (customer.address_zip) updates.addressZip = customer.address_zip;
        if (customer.license_number) updates.licenseNumber = customer.license_number;
        if (customer.license_state) updates.licenseState = customer.license_state;

        // For authenticated users, ALWAYS clear localStorage verification data
        // Their verification status comes from their account, not localStorage
        console.log('Clearing localStorage verification for authenticated user (mid-booking sign-in)');
        localStorage.removeItem('verificationSessionId');
        localStorage.removeItem('verificationStatus');
        localStorage.removeItem('verificationTimestamp');
        localStorage.removeItem('verificationToken');
        localStorage.removeItem('verifiedCustomerName');
        localStorage.removeItem('verifiedLicenseNumber');
        localStorage.removeItem('verificationVendorData');

        // Check if user is already verified from their account
        if (isCustomerAlreadyVerified) {
          console.log('User has existing verification, setting verified status');
          setVerificationStatus('verified');

          if (customerVerification?.session_id) {
            setVerificationSessionId(customerVerification.session_id);
            updates.verificationSessionId = customerVerification.session_id;
          }
          // Use name from ID verification document (more accurate than account name)
          if (customerVerification?.first_name || customerVerification?.last_name) {
            const verifiedName = `${customerVerification.first_name || ''} ${customerVerification.last_name || ''}`.trim();
            if (verifiedName) {
              updates.customerName = verifiedName;
            }
          }
          if (customerVerification?.document_number) {
            updates.licenseNumber = customerVerification.document_number;
          }
          // Set DOB from verification if available and not already set
          if (customerVerification?.date_of_birth && !updates.driverDOB) {
            updates.driverDOB = customerVerification.date_of_birth;
          }
        } else {
          // User is authenticated but NOT verified yet - reset verification state
          setVerificationStatus('init');
          setVerificationSessionId('');
        }

        // Apply updates
        if (Object.keys(updates).length > 0) {
          setFormData(prev => ({ ...prev, ...updates }));
        }

        setIsCustomerDataPopulated(true);
      }
    }
  }, [isAuthenticated, isCustomerDataPopulated, authInitialized, authLoading, verificationLoading, customerUser, customerVerification, isCustomerAlreadyVerified]);

  // When customerVerification data loads/changes after sign-in, update verification status
  // This handles async loading of verification data after authentication
  useEffect(() => {
    if (isAuthenticated && isCustomerDataPopulated && !verificationLoading && customerVerification) {
      // Check if we need to update verification status based on newly loaded data
      const isVerified = customerVerification.review_result === 'GREEN' ||
        customerVerification.status === 'approved' ||
        customerVerification.status === 'verified';

      if (isVerified && verificationStatus !== 'verified') {
        console.log('Verification data loaded, updating status to verified');
        setVerificationStatus('verified');

        if (customerVerification.session_id) {
          setVerificationSessionId(customerVerification.session_id);
        }

        // Build updates object for form data
        const updates: Partial<typeof formData> = {};

        if (customerVerification.document_number && !formData.licenseNumber) {
          updates.licenseNumber = customerVerification.document_number;
          updates.verificationSessionId = customerVerification.session_id || '';
        }

        // Set DOB from verification if available and not already set
        if (customerVerification.date_of_birth && !formData.driverDOB) {
          updates.driverDOB = customerVerification.date_of_birth;
        }

        if (Object.keys(updates).length > 0) {
          setFormData(prev => ({ ...prev, ...updates }));
        }
      }
    }
  }, [isAuthenticated, isCustomerDataPopulated, verificationLoading, customerVerification, verificationStatus, formData.licenseNumber, formData.driverDOB]);

  // Check for session expiry when reaching Step 4
  // If user was authenticated but session expired, show auth dialog
  useEffect(() => {
    if (currentStep === 4 && authInitialized && !authLoading) {
      // Check if there's evidence of previous authentication but no current session
      const hadPreviousSession = sessionStorage.getItem('booking_had_auth_session') === 'true';

      if (hadPreviousSession && !isAuthenticated) {
        // Session expired, show auth dialog
        console.log('Session expired, prompting for re-authentication');
        setShowAuthDialog(true);
        // Clear the flag to avoid repeated prompts
        sessionStorage.removeItem('booking_had_auth_session');
      } else if (isAuthenticated) {
        // Mark that user had an authenticated session
        sessionStorage.setItem('booking_had_auth_session', 'true');
      }
    }
  }, [currentStep, authInitialized, authLoading, isAuthenticated]);

  const loadData = async () => {
    // Wait for tenant to be loaded before querying
    if (!tenant?.id) {
      console.log('[loadData] Waiting for tenant to load...');
      return;
    }

    // Build query for vehicles with tenant filtering
    // Include both Available and Rented vehicles — Rented vehicles may be available for non-overlapping dates.
    // The overlap check below handles date-based blocking.
    // Allowlist, not `*` — this widget is mounted on the public homepage, so
    // `select('*')` published every vehicle column to anonymous visitors.
    // Ordering moves to make/model: `.order("reg")` would ask PostgREST to sort
    // by a column we may not be selecting, and ordering a public list by the
    // plate also quietly reveals plate order.
    let vehiclesQuery = supabaseUntyped
      .from("vehicles")
      .select(
        vehiclePublicColumns(tenant, VEHICLE_PHOTO_COLUMNS)
      )
      .eq("tenant_id", tenant.id)
      // Website visibility. The widget IS the customer website, so a hidden
      // vehicle must not be offered here either — otherwise "hidden" would
      // mean "absent from the fleet page but still bookable". Operator-side
      // booking is unaffected; this file is only the public widget.
      .eq("show_on_website", true)
      .or("status.ilike.Available,status.ilike.available,status.ilike.Rented,status.ilike.rented")
      // Paused = off the road. Deliberately server-side: the blocked_dates and
      // tier filters below both sit inside `if (pickupDate && dropoffDate)`, so
      // a client-side check here would leave the car visible on first paint.
      .eq("is_paused", false)
      .order("make")
      .order("model");

    const { data: vehiclesData } = await vehiclesQuery;

    if (vehiclesData) {
      // Sort vehicle_photos by display_order for each vehicle
      const vehiclesWithSortedPhotos = vehiclesData.map(vehicle => ({
        ...vehicle,
        vehicle_photos: vehicle.vehicle_photos
          ? [...vehicle.vehicle_photos].sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))
          : []
      }));
      // Cast to Vehicle[] since we know the shape matches
      setVehicles(vehiclesWithSortedPhotos as unknown as Vehicle[]);

      // Calculate price range from vehicles based on current price filter mode (default: daily)
      const prices = vehiclesData
        .map(v => v.daily_rent || 0)
        .filter(p => p > 0);

      if (prices.length > 0) {
        const minPrice = Math.min(...prices);
        const maxPrice = Math.max(...prices);
        const dynamicRange: [number, number] = [minPrice, maxPrice];
        setOriginalPriceRange(dynamicRange); // Store original range for reset
        setFilters(prev => ({
          ...prev,
          priceRange: dynamicRange
        }));
      }
    }

    // Load recently completed rentals for buffer time checking
    if (tenant?.buffer_time_minutes && tenant.buffer_time_minutes > 0) {
      const { data: rentalsData } = await supabase
        .from("rentals")
        .select("id, vehicle_id, start_date, end_date, pickup_time, return_time")
        .eq("tenant_id", tenant.id)
        .eq("status", "Completed")
        .not("vehicle_id", "is", null);

      if (rentalsData) {
        setExistingRentals(rentalsData as ExistingRental[]);
      }
    }

    // Load live rentals WITH their dates so the render-time filter can hide only
    // the vehicles whose booking overlaps the customer's chosen window. A car
    // booked Jan 1-5 must still show for a March search. Anything NOT in
    // Cancelled/Rejected/Closed/Completed is "live" (pending, active, upcoming).
    // A NULL end_date is an open-ended/PAYG rental — it blocks from start onward.
    const { data: liveRentals } = await supabase
      .from("rentals")
      .select("vehicle_id, start_date, end_date, status")
      .eq("tenant_id", tenant.id)
      .not("status", "in", "(Cancelled,Rejected,Closed,Completed)")
      .not("vehicle_id", "is", null);

    setLiveRentalRanges((liveRentals as { vehicle_id: string; start_date: string; end_date: string | null; status: string | null }[]) || []);

    // Manual blocks (blocked_dates) — operator-marked unavailable windows such as a
    // car rented out on Turo. Loaded once here; the date-overlap filter runs at
    // render time in getFilteredAndSortedVehicles using the customer's chosen dates.
    const todayStr = new Date().toISOString().split("T")[0];
    const { data: blockRows } = await supabase
      .from("blocked_dates")
      .select("vehicle_id, start_date, end_date")
      .eq("tenant_id", tenant.id)
      .gte("end_date", todayStr);
    setBlockedDateRanges((blockRows as { vehicle_id: string | null; start_date: string; end_date: string }[]) || []);
  };

  // Check verification status by reading the identity_verifications row for this session
  const checkVerificationStatus = async (sessionId: string) => {
    try {
      console.log('Checking verification status for session:', sessionId);

      // STEP 1: Try database query first
      let { data, error } = await supabase
        .from('identity_verifications')
        .select('review_result, status, review_status, first_name, last_name, document_number, date_of_birth, external_user_id, document_front_url, document_back_url, selfie_image_url')
        .eq('session_id', sessionId)
        .maybeSingle();

      if (error) {
        console.error('Database error:', error);
      }

      // Try email fallback if no data found by session_id
      if (!data && formData.customerEmail) {
        console.log('Trying email-based fallback in database...');
        const emailResult = await supabase
          .from('identity_verifications')
          .select('review_result, status, review_status, first_name, last_name, document_number, date_of_birth, external_user_id, document_front_url, document_back_url, selfie_image_url')
          .ilike('external_user_id', `%${formData.customerEmail}%`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (emailResult.data) {
          console.log('Found record via email fallback!');
          data = emailResult.data;
        }
      }

      // If database has approved result, return it
      if (data?.review_result === 'GREEN' || data?.review_result === 'RED') {
        console.log('Database record found with result:', data.review_result);
        return data;
      }

      // Return database data if available
      if (data) {
        console.log('Returning database record (pending):', data);
        return data;
      }

      console.log('⏳ No verification record found in database');
      return null;
    } catch (error) {
      console.error('Error checking verification:', error);
      return null;
    }
  };

  // Auto-populate form with verified data from the identity verification
  const populateFormWithVerifiedData = (verificationData: {
    first_name?: string | null;
    last_name?: string | null;
    document_number?: string | null;
    document_front_url?: string | null;
    document_back_url?: string | null;
    selfie_image_url?: string | null;
  }) => {
    const firstName = verificationData.first_name || '';
    const lastName = verificationData.last_name || '';
    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();

    if (fullName) {
      setFormData(prev => ({
        ...prev,
        customerName: fullName,
        licenseNumber: verificationData.document_number || prev.licenseNumber,
      }));

      // Store verified name in localStorage for persistence across page refreshes
      localStorage.setItem('verifiedCustomerName', fullName);
      if (verificationData.document_number) {
        localStorage.setItem('verifiedLicenseNumber', verificationData.document_number);
      }

      toast.success(`Your details have been verified and updated: ${fullName}`, { duration: 5000 });
      console.log('Form populated with verified data:', { customerName: fullName, licenseNumber: verificationData.document_number });
    }

    // Store verification images if available
    if (verificationData.document_front_url || verificationData.document_back_url || verificationData.selfie_image_url) {
      setVerificationImages({
        document_front_url: verificationData.document_front_url || null,
        document_back_url: verificationData.document_back_url || null,
        selfie_image_url: verificationData.selfie_image_url || null,
      });
    }
  };

  // DEV MODE: Simulate a completed identity verification with mock data
  const handleDevMockVerification = () => {
    const mockVerificationData = {
      review_result: 'GREEN',
      status: 'completed',
      review_status: 'completed',
      first_name: 'John',
      last_name: 'Developer',
      document_number: 'DL123456789',
      date_of_birth: '1990-01-15',
    };

    const mockSessionId = `dev-mock-${Date.now()}`;

    setVerificationSessionId(mockSessionId);
    setVerificationStatus('verified');
    setFormData(prev => ({ ...prev, verificationSessionId: mockSessionId }));
    localStorage.setItem('verificationSessionId', mockSessionId);
    localStorage.setItem('verificationStatus', 'verified');
    localStorage.setItem('verificationTimestamp', Date.now().toString());

    populateFormWithVerifiedData(mockVerificationData);
    console.log('DEV MODE: Mock verification completed with data:', mockVerificationData);
  };

  // Clear verification data
  const handleClearVerification = () => {
    setVerificationSessionId(null);
    setVerificationStatus('init');
    setAiSessionData(null); // Clear AI session data too
    setVerificationImages(null); // Clear verification images
    setFormData(prev => ({ ...prev, verificationSessionId: "", licenseNumber: "" }));
    localStorage.removeItem('verificationSessionId');
    localStorage.removeItem('verificationToken');
    localStorage.removeItem('verificationStatus');
    localStorage.removeItem('verifiedCustomerName');
    localStorage.removeItem('verifiedLicenseNumber');
    localStorage.removeItem('verificationMode'); // Clear mode too
    toast.info("Verification cleared. You can verify again.");
  };

  // Handle AI verification start
  const handleStartAIVerification = async () => {
    // Validate customer details first
    if (!formData.customerName || !formData.customerEmail || !formData.customerPhone) {
      toast.error("Please fill in your name, email, and phone number first");
      return;
    }

    if (!tenant) {
      toast.error("Tenant not loaded. Please refresh the page.");
      return;
    }

    // Clear any existing session data first (important for retry functionality)
    setAiSessionData(null);
    setVerificationStatus('init');
    setVerificationSessionId(null);

    setIsVerifying(true);

    try {
      console.log('Starting AI verification...');

      const { data, error } = await supabase.functions.invoke('create-ai-verification-session', {
        body: {
          customerDetails: {
            name: formData.customerName,
            email: formData.customerEmail,
            phone: formData.customerPhone
          },
          tenantId: tenant.id,
          tenantSlug: tenant.slug
        }
      });

      if (error || !data?.ok) {
        throw new Error(data?.error || error?.message || 'Failed to create AI verification session');
      }

      console.log('AI verification session created:', data.sessionId);

      // Store session data
      setVerificationSessionId(data.sessionId);
      setVerificationStatus('pending');
      setAiSessionData({
        sessionId: data.sessionId,
        qrUrl: data.qrUrl,
        expiresAt: new Date(data.expiresAt)
      });
      setFormData(prev => ({ ...prev, verificationSessionId: data.sessionId }));

      // Persist to localStorage.
      //
      // The timestamp is the reason this whole flow used to lose people. The
      // restore effect treats a MISSING verificationTimestamp as expired and
      // then deletes verificationSessionId — and until now that value was only
      // ever written once a verification had already passed. So for the entire
      // window in which someone is scanning the QR and photographing their
      // licence, any remount of this widget (a reload, a second tab, coming
      // back to the page) silently destroyed the only key that ties their
      // verification to the customer created at checkout. That is why ~76% of
      // booking verifications ended up orphaned, and why the customer then
      // showed as unverified — or did not appear at all.
      localStorage.setItem('verificationSessionId', data.sessionId);
      localStorage.setItem('verificationStatus', 'pending');
      localStorage.setItem('verificationMode', 'ai');
      localStorage.setItem('verificationTimestamp', Date.now().toString());

      toast.success("Scan the QR code with your phone to verify your identity.");

      // Track analytics
      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'ai_verification_started', {
          email: formData.customerEmail,
        });
      }
    } catch (error: any) {
      console.error("AI verification error:", error);
      toast.error(error.message || "Failed to start verification. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  // Handle AI verification completion
  const handleAIVerificationComplete = (data: any) => {
    console.log('AI verification completed:', data);
    setVerificationStatus('verified');
    localStorage.setItem('verificationStatus', 'verified');

    // Populate form with verified data
    if (data.first_name || data.last_name) {
      populateFormWithVerifiedData(data);
    }

    // Track analytics
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'ai_verification_completed', {
        email: formData.customerEmail,
        result: 'verified',
      });
    }

    // Show auth dialog for guest users to save their verification
    if (!isAuthenticated) {
      setShowAuthDialog(true);
    }
  };

  // Handle AI verification QR expiry
  const handleAIVerificationExpired = () => {
    console.log('⏰ AI verification session expired');
    setAiSessionData(null);
    setVerificationStatus('init');
    localStorage.removeItem('verificationSessionId');
    localStorage.removeItem('verificationStatus');
    toast.info('Verification session expired. Please try again.');
  };

  const calculatePriceBreakdown = () => {
    const selectedVehicle = vehicles.find(v => v.id === formData.vehicleId);
    if (!selectedVehicle) return null;

    // Calculate rental price using shared utility (supports dynamic pricing for daily tier)
    let rentalPrice = 0;
    let rentalDays = 0;
    let dayBreakdown: import("@/lib/calculate-rental-price").DayBreakdown[] = [];
    if (formData.pickupDate && formData.dropoffDate) {
      const weekendConfig = (tenant?.weekend_surcharge_percent && tenant.weekend_surcharge_percent > 0)
        ? { weekend_surcharge_percent: tenant.weekend_surcharge_percent, weekend_days: tenant.weekend_days || [6, 0], stack_surcharges: tenant.stack_surcharges ?? false }
        : null;

      const result = calculateRentalPriceBreakdown(
        formData.pickupDate,
        formData.dropoffDate,
        {
          daily_rent: selectedVehicle.daily_rent || 0,
          weekly_rent: selectedVehicle.weekly_rent || 0,
          monthly_rent: selectedVehicle.monthly_rent || 0,
        },
        weekendConfig,
        holidays,
        vehicleOverrides,
        selectedVehicle.id,
        tenant?.monthly_tier_days ?? 30,
        false, // skipSurcharges
        false, // stackSurcharges resolved from weekendConfig
        dailyPrices, // Turo-style per-day manual prices
      );

      rentalPrice = result.rentalPrice;
      rentalDays = result.rentalDays;
      dayBreakdown = result.dayBreakdown;
    }
    // Per-day extras (e.g. a stroller) bill unit price × rental days; per-trip bill flat.
    // selectedExtras is a Record<extraId, qty> at runtime; the store's loose type needs a cast.
    const extrasTotal = calcExtrasTotal(selectedExtras as unknown as Record<string, number>, availableExtras, rentalDays);

    // Calculate delivery fees
    const deliveryFees = (formData.pickupDeliveryFee || 0) + (formData.returnDeliveryFee || 0);

    // Apply promo code logic
    let discountedRentalPrice = rentalPrice;
    let discountAmount = 0;

    if (promoDetails && selectedVehicle) {
      // Validate fixed amount check: "Fixed amount off" < "Vehicle Price"
      // Note: We check against the Rental Price, not just daily rate, as the discount applies to the booking total (usually)
      // Or does it apply to the daily rate? The requirement says "actual booking amount for the vehicle > promo code concession"

      // Usually promo applies to the rental cost (excluding extras)
      const basePrice = rentalPrice;

      if (promoDetails.type === "fixed_amount") {
        if (basePrice > promoDetails.value) {
          discountAmount = promoDetails.value;
          discountedRentalPrice = Math.max(0, basePrice - discountAmount);
        }
        // If basePrice <= value, we don't apply it here (or treat as 0).
        // We will handle the UI error display in the vehicle card loop.
      } else if (promoDetails.type === "percentage") {
        discountAmount = (basePrice * promoDetails.value) / 100;
        discountedRentalPrice = Math.max(0, basePrice - discountAmount);
      }
    }

    const totalPrice = discountedRentalPrice + extrasTotal + deliveryFees;
    return {
      rentalPrice,
      discountedRentalPrice,
      discountAmount,
      rentalDays,
      extrasTotal,
      deliveryFees,
      pickupDeliveryFee: formData.pickupDeliveryFee || 0,
      returnDeliveryFee: formData.returnDeliveryFee || 0,
      totalPrice
    };
  };

  const validatePromoCode = async (code: string) => {
    if (!code || !tenant?.id) {
      if (!tenant?.id) {
        console.log('Promo validation skipped - tenant not loaded yet');
        setPromoError("Please wait while we load your settings...");
      }
      return;
    }

    setLoading(true);
    setPromoError(null);
    setPromoDetails(null);
    // Clear localStorage when starting new validation
    localStorage.removeItem('appliedPromoCode');
    localStorage.removeItem('appliedPromoDetails');

    try {
      // Use case-insensitive search with ilike for the code
      // Cast to any to bypass TypeScript as promocodes table is not yet in generated types
      const { data, error } = await (supabase as any)
        .from('promocodes')
        .select('*')
        .ilike('code', code) // Case-insensitive match
        .eq('tenant_id', tenant.id)
        .maybeSingle() as { data: { code: string; type: string; value: number; expires_at: string | null; id: string; max_users?: number } | null; error: any };

      if (error) {
        console.error('Promo code query error:', error);
        throw error;
      }

      if (!data) {
        console.log('Promo code not found:', code, 'for tenant:', tenant.id);
        setPromoError("Invalid promo code");
        return;
      }

      const promoData = data as { code: string; type: string; value: number; expires_at: string | null; id: string; max_users?: number; min_duration_days?: number | null };

      // Duration codes apply automatically by trip length — they must NOT be claimable
      // by typing the code (that would let a short rental grab a higher tier).
      if (promoData.min_duration_days && promoData.min_duration_days > 0) {
        setPromoError("This discount is applied automatically based on your trip length — no code needed.");
        return;
      }

      // Check expiry
      if (promoData.expires_at && new Date(promoData.expires_at) < new Date()) {
        setPromoError("Promo code has expired");
        return;
      }

      // Check usage limits against max_users
      if (promoData.max_users && promoData.max_users > 0) {
        // Count how many times this promo code has been used in invoices
        const { count, error: usageError } = await (supabase as any)
          .from('invoices')
          .select('*', { count: 'exact', head: true })
          .eq('promo_code', promoData.code)
          .eq('tenant_id', tenant.id);

        if (!usageError && count !== null && count >= promoData.max_users) {
          setPromoError("Promo code usage limit reached");
          return;
        }
      }

      const promoDetailsToSave = {
        code: promoData.code,
        type: (promoData.type === 'value' ? 'fixed_amount' : 'percentage') as "percentage" | "fixed_amount", // Map DB type to internal type
        value: promoData.value,
        id: promoData.id,
        source: "manual" as const,
      };
      setPromoDetails(promoDetailsToSave);
      // Persist promo details to localStorage
      localStorage.setItem('appliedPromoCode', promoDetailsToSave.code);
      localStorage.setItem('appliedPromoDetails', JSON.stringify(promoDetailsToSave));
      toast.success("Promo code applied!");

    } catch (err) {
      console.error("Promo validation error:", err);
      setPromoError("Failed to validate promo code");
    } finally {
      setLoading(false);
    }
  };

  // Auto-apply duration-based promo codes.
  // When the tenant has codes with `min_duration_days` set, the longest-qualifying tier
  // is applied automatically based on the rental length — no code typing. This is for
  // FIXED, pay-in-full rentals only; installment bookings strip it back out in
  // BookingCheckoutStep, and PAYG / auto-extend never flow through this widget.
  // A code the customer typed themselves (source: "manual") always wins and is never
  // overridden here.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!tenant?.id) return;
      // Never override a code the customer entered by hand.
      if (promoDetails?.source === "manual") return;

      const rentalDays = calculateRentalDuration()?.days ?? 0;

      if (!rentalDays) {
        if (promoDetails?.source === "duration") setPromoDetails(null);
        return;
      }

      const { data } = await (supabase as any)
        .from("promocodes")
        .select("*")
        .eq("tenant_id", tenant.id)
        .gt("min_duration_days", 0)
        .lte("min_duration_days", rentalDays)
        .order("min_duration_days", { ascending: false });

      if (cancelled) return;

      const now = new Date();
      // Walk tiers high → low and pick the first that is live AND under its usage cap.
      // max_users counts total redemptions (invoices carrying the code), same rule as
      // a typed code — so a maxed-out tier falls through to the next one down.
      let best: any = null;
      for (const c of (data || [])) {
        if (c.expires_at && new Date(c.expires_at) < now) continue;
        // Upper bound, when the tier carries one. NULL/absent keeps the original
        // "min_duration_days or more" reading, so tiers that predate the column
        // are untouched — and because the select above is `*`, this needs no
        // coordination with the migration that adds it. Set min and max to the
        // same number for a fixed-length package (Moore Luxe: LUXE 4–4,
        // WEEK 7–7), which stops a 5-day rental collecting the 4-day discount.
        if (c.max_duration_days != null && rentalDays > c.max_duration_days) continue;
        if (c.max_users && c.max_users > 0) {
          const { count } = await (supabase as any)
            .from("invoices")
            .select("*", { count: "exact", head: true })
            .eq("promo_code", c.code)
            .eq("tenant_id", tenant.id);
          if (cancelled) return;
          if (count !== null && count >= c.max_users) continue;
        }
        best = c;
        break;
      }

      if (best) {
        // Skip redundant updates so this effect settles instead of looping.
        if (promoDetails?.source === "duration" && promoDetails.id === best.id) return;
        setPromoDetails({
          code: best.code,
          type: best.type === "value" ? "fixed_amount" : "percentage",
          value: Number(best.value) || 0,
          id: best.id,
          source: "duration",
          minDurationDays: best.min_duration_days,
        });
      } else if (promoDetails?.source === "duration") {
        // The rental no longer reaches any tier (e.g. dates shortened) — drop it.
        setPromoDetails(null);
      }
    };
    run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tenant?.id,
    formData.pickupDate,
    formData.dropoffDate,
    formData.pickupTime,
    formData.dropoffTime,
    promoDetails?.source,
    promoDetails?.id,
  ]);

  const handleSubmit = async () => {
    // Re-entrancy lock: a fast double-click can call handleSubmit twice before the
    // `loading` state disables the button. The ref is read synchronously, so the
    // second call bails out immediately — no duplicate request.
    if (submitInFlightRef.current) return;
    if (!validateStep3()) {
      return;
    }
    submitInFlightRef.current = true;
    setLoading(true);
    try {
      // Check if customer is blocked before proceeding
      if (tenant?.id) {
        const blockCheck = await canCustomerBook(
          tenant.id,
          formData.customerEmail,
          formData.licenseNumber || undefined
        );

        if (!blockCheck.canBook) {
          setShowBlockedDialog(true);
          setLoading(false);
          return;
        }
      }

      const priceBreakdown = calculatePriceBreakdown();
      const selectedVehicle = vehicles.find(v => v.id === formData.vehicleId);

      // First, create or find customer
      let customerId: string | null = null;

      // Check if customer exists
      let customerQuery = supabase
        .from("customers")
        .select("id")
        .eq("email", formData.customerEmail);

      if (tenant?.id) {
        customerQuery = customerQuery.eq("tenant_id", tenant.id);
      }

      const { data: existingCustomer } = await customerQuery.maybeSingle();

      if (existingCustomer) {
        customerId = existingCustomer.id;
        // Update existing customer with DOB if provided
        if (formData.driverDOB) {
          // Cast to any as date_of_birth is not in the generated types yet
          await (supabase as any)
            .from("customers")
            .update({ date_of_birth: String(formData.driverDOB).split("T")[0] })
            .eq("id", existingCustomer.id);
        }
      } else {
        // Create new customer with sanitized data
        const customerData: any = {
          name: sanitizeName(formData.customerName),
          email: sanitizeEmail(formData.customerEmail),
          phone: sanitizePhone(formData.customerPhone),
          status: "Active",
          date_of_birth: formData.driverDOB ? String(formData.driverDOB).split("T")[0] : null
        };

        if (tenant?.id) {
          customerData.tenant_id = tenant.id;
        }

        const { data: newCustomer, error: customerError } = await supabase
          .from("customers")
          .insert(customerData)
          .select("id")
          .single();

        if (customerError) {
          toast.error("Failed to create customer");
          setLoading(false);
          return;
        }
        customerId = newCustomer.id;
      }

      // Auto-link any unlinked identity verifications by email.
      //
      // Two bugs used to live here, and both made a verification permanently
      // invisible rather than merely unlinked:
      //
      //  1. It nulled customer_email "after linking". That column is the only
      //     join key the server-side linking triggers have, so wiping it left
      //     the row unrecoverable by any later repair — 13 rows in production
      //     are stranded that way. There is no reason to clear it: the address
      //     is how we know whose verification this is.
      //
      //  2. It ended a MULTI-ROW update with .maybeSingle(). PostgREST answers
      //     a singular request over >1 row with PGRST116 and rolls the whole
      //     statement back, so a person who had retried their ID check — the
      //     common case, since each attempt inserts its own row — linked
      //     NOTHING, silently. .select("id") returns every row instead.
      if (customerId && formData.customerEmail && tenant?.id) {
        const customerEmailLower = formData.customerEmail.toLowerCase().trim();
        const { data: linkedVerifications, error: linkError } = await supabase
          .from("identity_verifications")
          .update({ customer_id: customerId })
          .eq("customer_email", customerEmailLower)
          .eq("tenant_id", tenant.id)
          .is("customer_id", null)
          .select("id, review_result");

        const unlinkedVerification = linkedVerifications?.[0] ?? null;

        if (linkedVerifications?.length && !linkError) {
          console.log("Auto-linked identity verification(s):", linkedVerifications.length, "to customer:", customerId);

          // A passed check anywhere in the set is what the customer's status
          // should reflect, not whichever row happened to come back first.
          const verification = linkedVerifications.find(
            (row) => row.review_result === "GREEN",
          ) ?? unlinkedVerification;

          if (verification?.review_result === "GREEN") {
            await supabase
              .from("customers")
              .update({ identity_verification_status: "verified" })
              .eq("id", customerId);
          }
        }
      }

      // Build rental data with sanitized inputs
      const rentalData: any = {
        customer_id: customerId,
        vehicle_id: formData.vehicleId || null,
        pickup_location: sanitizeLocation(formData.pickupLocation),
        return_location: sanitizeLocation(formData.dropoffLocation),
        start_date: formData.pickupDate,
        end_date: formData.dropoffDate || formData.pickupDate,
        pickup_time: formData.pickupTime || null,
        return_time: formData.dropoffTime || null,
        customer_timezone: formData.customerTimezone || null,
        monthly_amount: priceBreakdown?.totalPrice || 0,
        notes: formData.specialRequests ? sanitizeTextArea(formData.specialRequests) : null,
        status: "Pending",
        source: "booking",
        // Add promo details
        promo_code: promoDetails?.code || null,
        discount_applied: priceBreakdown?.discountAmount || 0
      };

      // Add tenant_id if tenant context exists
      if (tenant?.id) {
        rentalData.tenant_id = tenant.id;
      }

      // Pre-insert overlap guard: mirrors the DB trigger check_rental_overlap.
      // Catches both (a) race conditions where another rental was created between
      // vehicle selection and submit, and (b) the user going back to change dates
      // after already picking a vehicle. Gives a friendly error instead of the
      // raw Postgres trigger exception.
      if (formData.vehicleId && tenant?.id) {
        const { data: conflicting } = await supabase
          .from("rentals")
          .select("id")
          .eq("vehicle_id", formData.vehicleId)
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

      // Pre-insert manual-block guard (blocked_dates) — operator marked the vehicle
      // unavailable for the window (e.g. rented out on Turo). Overlap when
      // block.start <= end AND block.end >= start. A null vehicle_id is tenant-wide.
      if (formData.vehicleId && tenant?.id) {
        const { data: blocks } = await supabase
          .from("blocked_dates")
          .select("id")
          .eq("tenant_id", tenant.id)
          .or(`vehicle_id.eq.${formData.vehicleId},vehicle_id.is.null`)
          .lte("start_date", rentalData.end_date)
          .gte("end_date", rentalData.start_date)
          .limit(1);

        if (blocks && blocks.length > 0) {
          throw new Error(
            "This vehicle is not available for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
      }

      // Pause check — mirror of checkout/page.tsx "Step 3d-ii". formData
      // (vehicleId included) is persisted to localStorage by Zustand and
      // survives a tab close, so a customer can return hours after the operator
      // paused the car and submit against the selection they made earlier. The
      // list query above filters paused vehicles, but this form renders from
      // formData, not from that list.
      if (formData.vehicleId) {
        const { data: pausedRow, error: pausedError } = await supabase
          .from("vehicles")
          .select("is_paused")
          .eq("id", formData.vehicleId)
          .maybeSingle();

        if (pausedError) throw pausedError;
        if (pausedRow?.is_paused) {
          throw new Error(
            "This vehicle is not available for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
      }

      // Duplicate-request cooldown: block an identical request (same customer +
      // vehicle + dates) submitted within the last 30 minutes. Catches accidental
      // re-submits/refreshes that the overlap guard misses once the first request
      // is cancelled/rejected.
      if (customerId && formData.vehicleId && tenant?.id) {
        const cooldownSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const { data: recentDupes } = await supabase
          .from("rentals")
          .select("id")
          .eq("tenant_id", tenant.id)
          .eq("customer_id", customerId)
          .eq("vehicle_id", formData.vehicleId)
          .eq("start_date", rentalData.start_date)
          .eq("end_date", rentalData.end_date)
          .gte("created_at", cooldownSince)
          .limit(1);

        if (recentDupes && recentDupes.length > 0) {
          throw new Error(
            "You already submitted this booking request a few minutes ago. Please check your email or contact us instead of submitting again."
          );
        }
      }

      const {
        data,
        error
      } = await supabase.from("rentals").insert(rentalData).select().single();
      if (error) {
        // If the DB trigger still fires (tiny race window between our check and
        // the insert), surface the same friendly message.
        if (/vehicle rental overlap/i.test(error.message || "")) {
          throw new Error(
            "This vehicle was just booked for the selected dates. Please go back and choose different dates or a different vehicle."
          );
        }
        throw error;
      }

      // Update vehicle status to Rented (even for pending rentals)
      let vehicleUpdateQuery = supabase
        .from("vehicles")
        .update({ status: "Rented" })
        .eq("id", formData.vehicleId);

      if (tenant?.id) {
        vehicleUpdateQuery = vehicleUpdateQuery.eq("tenant_id", tenant.id);
      }

      await vehicleUpdateQuery;

      // Generate reference using timestamp
      const reference = `SDS-${Date.now().toString(36).toUpperCase()}`;
      setBookingReference(reference);

      // Store booking details in localStorage for email and SMS after payment
      // Show confirmation directly
      toast.success("Booking confirmed! Check admin portal for new rental.");
      setShowConfirmation(true);
    } catch (error) {
      // Surface our own friendly guard messages (availability, blocked dates,
      // duplicate-request cooldown). Fall back to a generic message otherwise.
      const msg = error instanceof Error ? error.message : "";
      toast.error(msg || "Failed to process payment. Please try again.");
      console.error("Payment error:", error);
    } finally {
      setLoading(false);
      submitInFlightRef.current = false;
    }
  };
  const handleCloseConfirmation = () => {
    setShowConfirmation(false);
    setCurrentStep(1);
    setFormData({
      pickupLocation: "",
      dropoffLocation: "",
      pickupLocationId: "",
      returnLocationId: "",
      pickupDeliveryFee: 0,
      returnDeliveryFee: 0,
      pickupDate: "",
      dropoffDate: "",
      pickupTime: "",
      dropoffTime: "",
      specialRequests: "",
      vehicleId: "",
      driverDOB: "",
      promoCode: "",
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      licenseNumber: "",
      licenseState: "",
      addressStreet: "",
      addressCity: "",
      addressState: "",
      addressZip: "",
      verificationSessionId: "",
      customerTimezone: "",
    });
    setPromoDetails(null);
    setPromoError(null);
    setSelectedExtras([]);
    setCalculatedDistance(null);
    setDistanceOverride(false);

    // Reset insurance/gig state
    setHasInsurance(null);
    setUploadedDocumentId(null);
    setIsGigDriver(false);

    // Clear all persisted booking data (store + legacy storage keys)
    clearBooking();
  };

  const handleClearForm = () => {
    // Reset all widget-local state
    setFormData({
      pickupLocation: "",
      dropoffLocation: "",
      pickupLocationId: "",
      returnLocationId: "",
      pickupDeliveryFee: 0,
      returnDeliveryFee: 0,
      pickupDate: "",
      dropoffDate: "",
      pickupTime: "",
      dropoffTime: "",
      specialRequests: "",
      vehicleId: "",
      driverDOB: "",
      promoCode: "",
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      licenseNumber: "",
      licenseState: "",
      addressStreet: "",
      addressCity: "",
      addressState: "",
      addressZip: "",
      verificationSessionId: "",
      customerTimezone: "",
    });
    setCurrentStep(1);
    setSelectedExtras([]);

    // Reset insurance state
    setHasInsurance(null);
    setUploadedDocumentId(null);
    setBonzahCoverage({ cdw: false, rcli: false, sli: false, pai: false });
    setBonzahPremium(0);
    setBonzahPolicyId(null);

    // Reset gig driver state
    setIsGigDriver(false);

    // Reset verification state
    setVerificationStatus('init');
    setVerificationSessionId(null);

    // Reset promo state
    setPromoDetails(null);
    setPromoError(null);

    // Reset distance state
    setCalculatedDistance(null);
    setDistanceOverride(false);

    // Clear store + legacy storage keys
    clearBooking();

    // Clear localStorage keys (verification + booking-local state)
    const keysToRemove = [
      'verificationSessionId',
      'verificationStatus',
      'verificationTimestamp',
      'verifiedCustomerName',
      'verifiedLicenseNumber',
      'verificationToken',
      'verificationVendorData',
      'verificationMode',
      'booking_isGigDriver',
      'booking_hasInsurance',
      'booking_uploadedDocumentId',
    ];
    keysToRemove.forEach(key => localStorage.removeItem(key));

    toast.success("Booking form cleared");
  };

  // Calculate distance using Haversine formula (great-circle distance)
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = getEarthRadius(distanceUnit);
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return Math.round(distance * 10) / 10; // Round to 1 decimal place
  };
  const estimateDistance = async () => {
    const {
      pickupLat,
      pickupLon,
      dropoffLat,
      dropoffLon
    } = locationCoords;
    if (!pickupLat || !pickupLon || !dropoffLat || !dropoffLon) {
      toast.error("Please select both pickup and dropoff locations from the suggestions");
      return;
    }
    setLoading(true);
    try {
      // Use OSRM API for actual driving distance
      const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${pickupLon},${pickupLat};${dropoffLon},${dropoffLat}?overview=false`);
      if (response.ok) {
        const data = await response.json();
        if (data.routes && data.routes.length > 0) {
          // Distance is in meters, convert to tenant unit
          const distanceInMiles = Math.round(metersToUnit(data.routes[0].distance, distanceUnit) * 10) / 10;
          const durationInMinutes = Math.round(data.routes[0].duration / 60);
          setCalculatedDistance(distanceInMiles);
        } else {
          throw new Error("No route found");
        }
      } else {
        throw new Error("Failed to calculate route");
      }
    } catch (error) {
      console.error("Error calculating driving distance:", error);

      // Fallback to straight-line distance
      const straightLineDistance = calculateDistance(pickupLat, pickupLon, dropoffLat, dropoffLon);
      setCalculatedDistance(straightLineDistance);
      toast.warning(`Estimated distance: ${straightLineDistance} ${getDistanceUnitLong(distanceUnit)} (straight-line, route unavailable)`);
    } finally {
      setLoading(false);
    }
  };
  const getExtraIcon = (extraName: string) => {
    const name = extraName.toLowerCase();
    if (name.includes("child") || name.includes("seat")) return Baby;
    if (name.includes("meet") || name.includes("greet")) return UserCheck;
    if (name.includes("stop") || name.includes("pickup")) return MapPin;
    if (name.includes("refresh") || name.includes("beverage")) return Coffee;
    return Coffee;
  };
  const getVehicleBadge = (vehicle: Vehicle) => {
    const make = (vehicle.make || '').toLowerCase();
    const model = (vehicle.model || '').toLowerCase();
    const fullName = `${make} ${model}`;

    if (make.includes("rolls") || model.includes("phantom")) {
      return {
        text: "Ultra Luxury",
        icon: Crown,
        color: "text-primary border-primary"
      };
    }
    if (model.includes("s-class") || model.includes("s class") || fullName.includes("s class")) {
      return {
        text: "Most Popular",
        icon: TrendingUp,
        color: "text-blue-400 border-blue-400"
      };
    }
    if (model.includes("v-class") || model.includes("v class") || fullName.includes("transit")) {
      return {
        text: "Best for Groups",
        icon: GroupIcon,
        color: "text-green-400 border-green-400"
      };
    }
    return null;
  };

  // Description helper functions
  const MAX_DESCRIPTION_LENGTH = 120;

  const toggleDescription = (vehicleId: string) => {
    setExpandedDescriptions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(vehicleId)) {
        newSet.delete(vehicleId);
      } else {
        newSet.add(vehicleId);
      }
      return newSet;
    });
  };

  // Image carousel navigation
  const getVehicleImageIndex = (vehicleId: string) => vehicleImageIndex[vehicleId] || 0;

  const nextVehicleImage = (e: React.MouseEvent, vehicleId: string, totalImages: number) => {
    e.stopPropagation();
    setVehicleImageIndex(prev => ({
      ...prev,
      [vehicleId]: ((prev[vehicleId] || 0) + 1) % totalImages
    }));
  };

  const prevVehicleImage = (e: React.MouseEvent, vehicleId: string, totalImages: number) => {
    e.stopPropagation();
    setVehicleImageIndex(prev => ({
      ...prev,
      [vehicleId]: ((prev[vehicleId] || 0) - 1 + totalImages) % totalImages
    }));
  };

  const getDisplayDescription = (vehicle: Vehicle) => {
    if (!vehicle.description) return null;
    const isExpanded = expandedDescriptions.has(vehicle.id);
    const needsTruncation = vehicle.description.length > MAX_DESCRIPTION_LENGTH;

    if (isExpanded || !needsTruncation) {
      return vehicle.description;
    }

    return vehicle.description.substring(0, MAX_DESCRIPTION_LENGTH) + '...';
  };
  const calculateRentalDuration = () => {
    if (!formData.pickupDate || !formData.dropoffDate || !formData.pickupTime || !formData.dropoffTime) {
      return null;
    }
    const pickup = new Date(`${formData.pickupDate}T${formData.pickupTime}:00`);
    const dropoff = new Date(`${formData.dropoffDate}T${formData.dropoffTime}:00`);
    const hours = differenceInHours(dropoff, pickup);
    // Day count is DATE-based (calendar-day span), matching the pricing engine
    // (calculateRentalPriceBreakdown) and the admin "set up a rental" page. Using
    // the hour-based ceil here made the duration shown at selection (e.g. "4 days"
    // for 3 days + a few hours) disagree with what checkout actually charges
    // (date-based, 3 days). `hours` is still used below for min-rental validation.
    const days = Math.max(
      1,
      Math.ceil(
        (parseDateString(formData.dropoffDate).getTime() -
          parseDateString(formData.pickupDate).getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );
    const remainingHours = hours % 24;

    // Format duration with proper grammar - only show whole days (ceiling)
    const formatDuration = () => {
      // Helper for singular/plural
      const pluralize = (count: number, singular: string, plural: string) =>
        count === 1 ? `${count} ${singular}` : `${count} ${plural}`;

      // Minimum 1 day display
      if (days === 0) {
        return '1 day';
      }

      // Calculate months, weeks, and remaining days from the ceiled total days
      const _mtd = tenant?.monthly_tier_days ?? 30;
      const months = Math.floor(days / _mtd);
      const afterMonthsDays = days % _mtd;
      const weeks = Math.floor(afterMonthsDays / 7);
      const finalDays = afterMonthsDays % 7;

      const parts: string[] = [];

      // Add months if any
      if (months > 0) {
        parts.push(pluralize(months, 'month', 'months'));
      }

      // Add weeks if any (only show if we have some remaining after months)
      if (weeks > 0) {
        parts.push(pluralize(weeks, 'week', 'weeks'));
      }

      // Add remaining days if any
      if (finalDays > 0) {
        parts.push(pluralize(finalDays, 'day', 'days'));
      }

      // If no parts (shouldn't happen), fallback to days
      if (parts.length === 0) {
        return pluralize(days, 'day', 'days');
      }

      // Join parts with "and" for last item, ", " for others
      if (parts.length === 1) {
        return parts[0];
      } else if (parts.length === 2) {
        return `${parts[0]} and ${parts[1]}`;
      } else {
        const last = parts.pop();
        return `${parts.join(', ')} and ${last}`;
      }
    };

    const minTotalHours = Math.max(1, (tenant?.min_rental_days ?? 0) * 24 + (tenant?.min_rental_hours ?? 1));
    const maxDays = tenant?.max_rental_days ?? 90;
    return {
      hours,
      days,
      remainingHours,
      isValid: hours >= minTotalHours && days <= maxDays,
      formatted: formatDuration()
    };
  };
  const calculateEstimatedTotal = (vehicle: Vehicle) => {
    if (!formData.pickupDate || !formData.dropoffDate) return null;
    const duration = calculateRentalDuration();
    if (!duration) return null;
    const days = duration.days;

    // Use shared utility with dynamic pricing for daily tier
    const weekendConfig = (tenant?.weekend_surcharge_percent && tenant.weekend_surcharge_percent > 0)
      ? { weekend_surcharge_percent: tenant.weekend_surcharge_percent, weekend_days: tenant.weekend_days || [6, 0], stack_surcharges: tenant.stack_surcharges ?? false }
      : null;

    const result = calculateRentalPriceBreakdown(
      formData.pickupDate,
      formData.dropoffDate,
      {
        daily_rent: vehicle.daily_rent || 0,
        weekly_rent: vehicle.weekly_rent || 0,
        monthly_rent: vehicle.monthly_rent || 0,
      },
      weekendConfig,
      holidays,
      vehicleOverrides,
      vehicle.id,
      tenant?.monthly_tier_days ?? 30,
      false, // skipSurcharges
      false, // stackSurcharges resolved from weekendConfig
      vehicle.id === formData.vehicleId ? dailyPrices : [], // per-day manual prices (selected vehicle)
    );

    const vehicleTotal = result.rentalPrice;

    // Add delivery fees
    const deliveryFees = (formData.pickupDeliveryFee || 0) + (formData.returnDeliveryFee || 0);
    const total = vehicleTotal + deliveryFees;

    return {
      total,
      vehicleTotal,
      deliveryFees,
      days,
      pricingTier: result.pricingTier,
      dayBreakdown: result.dayBreakdown,
    };
  };

  // Get mileage display — shows total allowance for the trip when dates are selected
  const getVehicleMileageDisplay = (vehicle: Vehicle): string => {
    if (isUnlimitedMileage(vehicle)) return getUnlimitedLabel(distanceUnit);
    const duration = calculateRentalDuration();
    const days = duration?.days || 0;
    if (days > 0) {
      const totalAllowance = calculateTotalMileageAllowance(vehicle, days, tenant?.monthly_tier_days ?? 30);
      if (totalAllowance === null) return getUnlimitedLabel(distanceUnit);
      return `${formatDistance(totalAllowance, distanceUnit)} allowance`;
    }
    // No dates selected — show per-unit rate as fallback
    const mileage = vehicle.monthly_mileage ?? vehicle.daily_mileage ?? vehicle.weekly_mileage;
    if (mileage == null) return getUnlimitedLabel(distanceUnit);
    const tier = vehicle.monthly_mileage != null ? 'monthly' : vehicle.daily_mileage != null ? 'daily' : 'weekly';
    return `${mileage.toLocaleString()} ${getMileageTierLabel(tier as any, distanceUnit)}`;
  };

  // Get the appropriate price display based on rental duration
  const getDynamicPriceDisplay = (vehicle: Vehicle): { price: number; label: string; secondaryPrices: string[] } => {
    const duration = calculateRentalDuration();
    const days = duration?.days || 0;
    const _mtd = tenant?.monthly_tier_days ?? 30;

    const dailyRent = vehicle.daily_rent || 0;
    const weeklyRent = vehicle.weekly_rent || 0;
    const monthlyRent = vehicle.monthly_rent || 0;

    // Shared weekend/holiday surcharge config (used across all tiers)
    const weekendConfig = (tenant?.weekend_surcharge_percent && tenant.weekend_surcharge_percent > 0)
      ? { weekend_surcharge_percent: tenant.weekend_surcharge_percent, weekend_days: tenant.weekend_days || [6, 0], stack_surcharges: tenant.stack_surcharges ?? false }
      : null;

    // Determine primary price based on duration (matching pricing tiers)
    if (days >= _mtd && monthlyRent > 0) {
      // Monthly rental - show monthly price as primary, surcharge-adjusted when dates set
      let effectiveMonthlyRate = monthlyRent;
      const selectedDailyPrices = vehicle.id === formData.vehicleId ? dailyPrices : [];
      if (formData.pickupDate && formData.dropoffDate && (weekendConfig || holidays.length > 0 || selectedDailyPrices.length > 0)) {
        const result = calculateRentalPriceBreakdown(
          formData.pickupDate,
          formData.dropoffDate,
          { daily_rent: dailyRent, weekly_rent: weeklyRent, monthly_rent: monthlyRent },
          weekendConfig,
          holidays,
          vehicle.id === formData.vehicleId ? vehicleOverrides : [],
          vehicle.id,
          _mtd,
          false, // skipSurcharges
          false, // stackSurcharges resolved from weekendConfig
          selectedDailyPrices, // per-day manual prices (selected vehicle)
        );
        if (result.pricingTier === 'monthly' && result.rentalDays > 0) {
          // Scale total to an effective per-month figure (mtd days = 1 month)
          effectiveMonthlyRate = Math.round((result.rentalPrice / result.rentalDays) * _mtd * 100) / 100;
        }
      }
      const secondaryPrices: string[] = [];
      if (weeklyRent > 0) secondaryPrices.push(`${formatCurrency(weeklyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / week`);
      if (dailyRent > 0) secondaryPrices.push(`${formatCurrency(dailyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / day`);
      return { price: effectiveMonthlyRate, label: '/ month', secondaryPrices };
    } else if (days >= 7 && days < _mtd && weeklyRent > 0) {
      // Weekly rental - show weekly price as primary, surcharge-adjusted when dates set
      let effectiveWeeklyRate = weeklyRent;
      const selectedDailyPrices = vehicle.id === formData.vehicleId ? dailyPrices : [];
      if (formData.pickupDate && formData.dropoffDate && (weekendConfig || holidays.length > 0 || selectedDailyPrices.length > 0)) {
        const result = calculateRentalPriceBreakdown(
          formData.pickupDate,
          formData.dropoffDate,
          { daily_rent: dailyRent, weekly_rent: weeklyRent, monthly_rent: monthlyRent },
          weekendConfig,
          holidays,
          vehicle.id === formData.vehicleId ? vehicleOverrides : [],
          vehicle.id,
          _mtd,
          false, // skipSurcharges
          false, // stackSurcharges resolved from weekendConfig
          selectedDailyPrices, // per-day manual prices (selected vehicle)
        );
        if (result.pricingTier === 'weekly' && result.rentalDays > 0) {
          // Scale total to an effective per-week figure (7 days = 1 week)
          effectiveWeeklyRate = Math.round((result.rentalPrice / result.rentalDays) * 7 * 100) / 100;
        }
      }
      const secondaryPrices: string[] = [];
      if (dailyRent > 0) secondaryPrices.push(`${formatCurrency(dailyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / day`);
      if (monthlyRent > 0) secondaryPrices.push(`${formatCurrency(monthlyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / month`);
      return { price: effectiveWeeklyRate, label: '/ week', secondaryPrices };
    } else if (dailyRent > 0) {
      // Daily rental - apply dynamic pricing to show effective average daily rate
      let effectiveDailyRate = dailyRent;
      const selectedDailyPrices = vehicle.id === formData.vehicleId ? dailyPrices : [];
      if (formData.pickupDate && formData.dropoffDate) {
        if (weekendConfig || holidays.length > 0 || selectedDailyPrices.length > 0) {
          const result = calculateRentalPriceBreakdown(
            formData.pickupDate,
            formData.dropoffDate,
            { daily_rent: dailyRent, weekly_rent: weeklyRent, monthly_rent: monthlyRent },
            weekendConfig,
            holidays,
            vehicle.id === formData.vehicleId ? vehicleOverrides : [],
            vehicle.id,
            _mtd,
            false, // skipSurcharges
            false, // stackSurcharges resolved from weekendConfig
            selectedDailyPrices, // per-day manual prices (selected vehicle)
          );
          if (result.pricingTier === 'daily' && result.rentalDays > 0) {
            effectiveDailyRate = Math.round((result.rentalPrice / result.rentalDays) * 100) / 100;
          }
        }
      }
      const secondaryPrices: string[] = [];
      if (weeklyRent > 0) secondaryPrices.push(`${formatCurrency(weeklyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / week`);
      if (monthlyRent > 0) secondaryPrices.push(`${formatCurrency(monthlyRent, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / month`);
      return { price: effectiveDailyRate, label: '/ day', secondaryPrices };
    } else {
      // Fallback to monthly or whatever is available
      const primaryPrice = monthlyRent || weeklyRent || dailyRent || 0;
      const primaryLabel = monthlyRent ? '/ month' : weeklyRent ? '/ week' : '/ day';
      return { price: primaryPrice, label: primaryLabel, secondaryPrices: [] };
    }
  };

  // Helper function to get vehicle price based on selected price filter mode
  const getVehiclePriceByMode = (vehicle: Vehicle, mode: "daily" | "weekly" | "monthly"): number => {
    switch (mode) {
      case "daily":
        return vehicle.daily_rent || 0;
      case "weekly":
        return vehicle.weekly_rent || 0;
      case "monthly":
        return vehicle.monthly_rent || 0;
      default:
        return vehicle.daily_rent || 0;
    }
  };

  // Helper function to recalculate price range when mode changes
  const recalculatePriceRange = (mode: "daily" | "weekly" | "monthly") => {
    const prices = vehicles
      .map(v => getVehiclePriceByMode(v, mode))
      .filter(p => p > 0);

    if (prices.length > 0) {
      const minPrice = Math.min(...prices);
      const maxPrice = Math.max(...prices);
      const dynamicRange: [number, number] = [minPrice, maxPrice];
      setOriginalPriceRange(dynamicRange);
      setFilters(prev => ({
        ...prev,
        priceRange: dynamicRange
      }));
    }
  };

  // Handle price filter mode change
  const handlePriceFilterModeChange = (mode: "daily" | "weekly" | "monthly") => {
    setPriceFilterMode(mode);
    recalculatePriceRange(mode);
  };

  // Helper function to get readable sort label
  const getSortLabel = (sortValue: string): string => {
    switch (sortValue) {
      case "price_low":
        return "Price: Low → High";
      case "price_high":
        return "Price: High → Low";
      case "seats_most":
        return "Seats: Most → Fewest";
      case "newest":
        return "Newest Models";
      case "recommended":
        return "Recommended";
      default:
        return sortValue;
    }
  };

  // Filter and sort vehicles
  const getFilteredAndSortedVehicles = () => {
    let filtered = [...vehicles];

    // Filter by availability based on rental duration
    if (formData.pickupDate && formData.dropoffDate) {
      const pickup = parseDateString(formData.pickupDate);
      const dropoff = parseDateString(formData.dropoffDate);
      const days = Math.max(1, Math.ceil((dropoff.getTime() - pickup.getTime()) / (1000 * 60 * 60 * 24)));
      const __mtd = tenant?.monthly_tier_days ?? 30;
      filtered = filtered.filter(v => {
        if (days >= __mtd) return (v as any).available_monthly !== false;
        if (days >= 7) return (v as any).available_weekly !== false;
        return (v as any).available_daily !== false;
      });
    }

    // Pickup-location filter: when the customer picked a specific delivery location,
    // show only vehicles assigned to it plus unassigned ones (null = any location).
    if (formData.pickupLocationId) {
      filtered = filtered.filter(v => {
        const loc = (v as any).pickup_location_id;
        return !loc || loc === formData.pickupLocationId;
      });
    }

    // Search filter - search in make, model, reg, and color
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      // Two reasons this is not `v.reg.toLowerCase()` any more. A field that is
      // hidden but still searchable is not hidden — typing a plate and watching
      // exactly one car appear confirms that car's plate. And `reg` is no longer
      // selected at all for a tenant who hides it, so the old unguarded call
      // would now throw on undefined and take the whole fleet list down.
      const searchReg = canSearchByRegistration(tenant);
      filtered = filtered.filter(v =>
        (v.make && v.make.toLowerCase().includes(term)) ||
        (v.model && v.model.toLowerCase().includes(term)) ||
        (searchReg && v.reg && v.reg.toLowerCase().includes(term)) ||
        (v.colour && v.colour.toLowerCase().includes(term))
      );
    }

    // Category filter (skip for portal - no category field)
    // Portal vehicles don't have categories, so this filter is disabled

    // Transmission filter (skip for portal - no transmission field)
    // Portal vehicles don't have transmission info, so this filter is disabled
    // if (filters.transmission.length > 0) {
    //   filtered = filtered.filter(v => v.transmission && filters.transmission.includes(v.transmission));
    // }

    // Seats filter (skip for portal - no capacity field)
    // Portal vehicles don't have capacity info, so this filter is disabled

    // Price range filter - use selected price filter mode (daily/weekly/monthly)
    filtered = filtered.filter(v => {
      const price = getVehiclePriceByMode(v, priceFilterMode);
      return price >= filters.priceRange[0] && price <= filters.priceRange[1];
    });

    // Filter out vehicles based on buffer time and overlapping rentals
    if (formData.pickupDate && formData.dropoffDate) {
      // Buffer time: hide vehicles whose last completed rental ended within the buffer period
      const bufferMinutes = tenant?.buffer_time_minutes || 0;
      if (bufferMinutes > 0 && existingRentals.length > 0) {
        const bufferMs = bufferMinutes * 60 * 1000;
        const pickupDateTime = new Date(`${formData.pickupDate}T${formData.pickupTime || '00:00'}`);

        filtered = filtered.filter(vehicle => {
          const vehicleRentals = existingRentals.filter(r => r.vehicle_id === vehicle.id);

          for (const rental of vehicleRentals) {
            // When the rental ended
            const rentalEnd = new Date(`${rental.end_date}T${rental.return_time || '23:59'}`);
            // Buffer deadline = rental end + buffer minutes
            const bufferDeadline = new Date(rentalEnd.getTime() + bufferMs);

            // If pickup falls before buffer deadline, vehicle is still in cooldown
            if (pickupDateTime < bufferDeadline && pickupDateTime >= rentalEnd) {
              console.log(`[BufferTime] Vehicle ${vehicle.make} ${vehicle.model} hidden: rental ended ${rental.end_date} ${rental.return_time || '23:59'}, buffer until ${bufferDeadline.toISOString()}`);
              return false;
            }
          }
          return true;
        });
      }

      // Filter out vehicles whose LIVE rental occupies the chosen window.
      // Occupied = overlaps the window, OR is an Active rental whose end_date is
      // already past (car physically still out — stale/overdue). See
      // rentalOccupiesWindow in lib/vehicle-availability.ts (shared with the
      // vehicles page so both stay consistent).
      if (liveRentalRanges.length > 0) {
        const today = todayStr();
        const bookedIds = new Set(
          liveRentalRanges
            .filter(r => rentalOccupiesWindow(r, formData.pickupDate, formData.dropoffDate, today))
            .map(r => r.vehicle_id)
            .filter(Boolean) as string[]
        );
        if (bookedIds.size > 0) {
          filtered = filtered.filter(vehicle => !bookedIds.has(vehicle.id));
        }
      }

      // Filter out vehicles manually blocked (blocked_dates) for the chosen window.
      // Overlap: block.start <= dropoff AND block.end >= pickup. A null vehicle_id is
      // a tenant-wide block that hides every vehicle for that window.
      if (blockedDateRanges.length > 0) {
        const overlapping = blockedDateRanges.filter(
          b => b.start_date <= formData.dropoffDate && b.end_date >= formData.pickupDate
        );
        if (overlapping.some(b => !b.vehicle_id)) {
          filtered = [];
        } else if (overlapping.length > 0) {
          const blockedIds = new Set(overlapping.map(b => b.vehicle_id).filter(Boolean) as string[]);
          filtered = filtered.filter(vehicle => !blockedIds.has(vehicle.id));
        }
      }
    }

    // Sort
    switch (sortBy) {
      case "price_low":
        filtered.sort((a, b) => {
          const aPrice = a.monthly_rent || a.daily_rent || 0;
          const bPrice = b.monthly_rent || b.daily_rent || 0;
          return aPrice - bPrice;
        });
        break;
      case "price_high":
        filtered.sort((a, b) => {
          const aPrice = a.monthly_rent || a.daily_rent || 0;
          const bPrice = b.monthly_rent || b.daily_rent || 0;
          return bPrice - aPrice;
        });
        break;
      case "seats_most":
        // No capacity field in portal, skip this sort
        break;
      case "newest":
        filtered.sort((a, b) => {
          const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
          return bDate - aDate;
        });
        break;
      case "recommended":
      default:
        // Sort by make/model alphabetically
        filtered.sort((a, b) => {
          const aName = `${a.make || ''} ${a.model || ''}`.trim().toLowerCase();
          const bName = `${b.make || ''} ${b.model || ''}`.trim().toLowerCase();
          return aName.localeCompare(bName);
        });
    }
    return filtered;
  };
  const filteredVehicles = getFilteredAndSortedVehicles();
  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }
    searchDebounceTimer.current = setTimeout(() => {
      if ((window as any).gtag) {
        (window as any).gtag('event', 'fleet_search_changed', {
          term: value
        });
      }
    }, 250);
  };

  // Format time to 12-hour format with AM/PM
  const formatTimeWithPeriod = (time: string): string => {
    if (!time) return "—";
    const [hours, minutes] = time.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12; // Convert 0 to 12 for midnight
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
  };

  const handleViewModeChange = (mode: "grid" | "list") => {
    setViewMode(mode);
    localStorage.setItem('viewMode', mode);
  };
  const toggleCategory = (category: string) => {
    setSelectedCategories(prev => prev.includes(category) ? prev.filter(c => c !== category) : [...prev, category]);
    if ((window as any).gtag) {
      (window as any).gtag('event', 'fleet_filter_changed', {
        filter: 'category',
        value: category
      });
    }
  };
  const clearAllFilters = () => {
    setSearchTerm("");
    setSelectedCategories([]);
    setPriceFilterMode("daily"); // Reset to daily mode
    // Recalculate range for daily prices
    const prices = vehicles.map(v => v.daily_rent || 0).filter(p => p > 0);
    const newRange: [number, number] = prices.length > 0
      ? [Math.min(...prices), Math.max(...prices)]
      : [0, 1000];
    setOriginalPriceRange(newRange);
    setFilters({
      transmission: [],
      fuel: [],
      seats: [2, 7],
      priceRange: newRange
    });
    setSortBy("recommended");
  };
  // Portal vehicles don't have transmission/fuel data, so we exclude those filters
  const hasActiveFilters = searchTerm || selectedCategories.length > 0 || sortBy !== "recommended";
  const selectedVehicle = vehicles.find(v => v.id === formData.vehicleId);
  const estimatedBooking = selectedVehicle ? calculateEstimatedTotal(selectedVehicle) : null;

  // Abandoned-booking tracking: report how far the renter got (debounced,
  // fire-and-forget) so a mid-way drop-off can be followed up. Payment and
  // completion are reported by BookingCheckoutStep and the success pages.
  const trackedVehicleName = selectedVehicle ? `${selectedVehicle.make ?? ''} ${selectedVehicle.model ?? ''}`.trim() : null;
  const trackedTotal = estimatedBooking?.total ?? null;
  useEffect(() => {
    if (!tenant?.id) return;
    if (currentStep === 1 && !formData.pickupDate && !formData.vehicleId) return; // only looking
    const stage: BookingStage =
      currentStep >= 5 ? 'checkout' : currentStep === 4 ? 'details' : currentStep === 3 ? 'insurance' : currentStep === 2 ? 'vehicle' : 'dates';
    const timer = window.setTimeout(() => {
      trackBookingProgress({
        tenantId: tenant.id,
        site: 'v1',
        stage,
        vehicleId: formData.vehicleId || null,
        vehicleName: trackedVehicleName || null,
        pickupDate: formData.pickupDate || null,
        pickupTime: formData.pickupTime || null,
        dropoffDate: formData.dropoffDate || null,
        dropoffTime: formData.dropoffTime || null,
        pickupLocation: formData.pickupLocation || null,
        customerName: formData.customerName || null,
        customerEmail: formData.customerEmail || null,
        customerPhone: formData.customerPhone || null,
        estimatedTotal: trackedTotal,
        // What "Finish your booking" needs to rebuild the wizard on another device.
        resumeState: {
          dropoffLocation: formData.dropoffLocation,
          pickupLocationId: formData.pickupLocationId,
          returnLocationId: formData.returnLocationId,
          pickupDeliveryFee: formData.pickupDeliveryFee,
          returnDeliveryFee: formData.returnDeliveryFee,
          promoCode: formData.promoCode,
          customerTimezone: formData.customerTimezone,
          specialRequests: formData.specialRequests,
          selectedExtras,
        },
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    tenant?.id,
    currentStep,
    formData.vehicleId,
    formData.pickupDate,
    formData.pickupTime,
    formData.dropoffDate,
    formData.dropoffTime,
    formData.pickupLocation,
    formData.dropoffLocation,
    formData.pickupLocationId,
    formData.returnLocationId,
    formData.pickupDeliveryFee,
    formData.returnDeliveryFee,
    formData.promoCode,
    formData.customerTimezone,
    formData.specialRequests,
    formData.customerName,
    formData.customerEmail,
    formData.customerPhone,
    selectedExtras,
    trackedVehicleName,
    trackedTotal,
  ]);

  // "Finish your booking" from the recovery email (?resume=<token>): rebuild the
  // wizard from what the renter entered and reopen the step they left at — on
  // any device. The furthest step reopened is Details: date of birth, licence
  // and identity verification are never stored, so they are confirmed there and
  // Review & Pay follows as usual. A browser that already holds this booking
  // keeps its own, fuller copy.
  useEffect(() => {
    if (!tenant?.id) return;
    let cancelled = false;
    void takeResumedBooking(tenant.id).then((resumed) => {
      if (cancelled || !resumed) return;
      clearResumeParam();
      if (!resumed.ok) {
        if (resumed.reason === 'completed') toast.info("This booking has already been completed.");
        else if (resumed.reason === 'expired') toast.info("That booking link has expired — please start a new booking.");
        return;
      }
      if (resumed.site !== 'v1' || resumed.sameSession) return;

      const s = resumed.state;
      const restored: WidgetFormData = { ...initialWidgetFormData };
      for (const key of Object.keys(initialWidgetFormData) as (keyof WidgetFormData)[]) {
        const value = s[key];
        if (typeof value === typeof initialWidgetFormData[key] && value !== null) {
          (restored as unknown as Record<string, unknown>)[key] = value;
        }
      }
      const datesStillAhead = isUpcomingIsoDate(restored.pickupDate) && isUpcomingIsoDate(restored.dropoffDate);
      if (!datesStillAhead) {
        restored.pickupDate = "";
        restored.dropoffDate = "";
        restored.pickupTime = "";
        restored.dropoffTime = "";
      }

      const STEP_FOR_STAGE: Record<string, number> = { dates: 1, vehicle: 2, insurance: 3, details: 4, checkout: 4, payment: 4 };
      let step = STEP_FOR_STAGE[resumed.stage] ?? 1;
      if (step >= 3 && !restored.vehicleId) step = 2;
      if (step >= 2 && (!restored.pickupDate || !restored.dropoffDate || !restored.pickupLocation)) step = 1;
      if (step === 3 && skipInsurance) step = 4;

      setFormData(restored);
      // What the step 1 and step 2 Continue handlers would have recorded on the way.
      if (step >= 2) {
        updateBookingContext({
          pickupLocation: restored.pickupLocation,
          dropoffLocation: restored.dropoffLocation,
          pickupLocationId: restored.pickupLocationId,
          returnLocationId: restored.returnLocationId,
          pickupDeliveryFee: restored.pickupDeliveryFee,
          returnDeliveryFee: restored.returnDeliveryFee,
          pickupDate: restored.pickupDate,
          pickupTime: restored.pickupTime,
          dropoffDate: restored.dropoffDate,
          dropoffTime: restored.dropoffTime,
          customerTimezone: restored.customerTimezone,
          ...(step >= 3 ? { selectedVehicleId: restored.vehicleId } : {}),
        } as any);
      }
      const extras = s.selectedExtras;
      setSelectedExtras(extras && typeof extras === 'object' && !Array.isArray(extras) ? (extras as unknown as string[]) : []);
      setHighestStepReached(step);
      setCurrentStep(step);
      if (!datesStillAhead && resumed.stage !== 'dates') {
        toast.info("Welcome back! Your dates have passed, so please choose new ones.");
      } else {
        toast.success(step === 4 ? "Welcome back! Please confirm your details to finish your booking." : "Welcome back! Your booking is just as you left it.");
      }
    });
    return () => { cancelled = true; };
    // Runs once per tenant: the setters are stable store actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id]);

  /** What a vehicle card shows for price: shared by the legacy cards and the custom site's. */
  const getVehicleCardPricing = (vehicle: Vehicle) => {
    const estimation = calculateEstimatedTotal(vehicle);
    // #1 (per-tenant show_effective_daily_rate): show the effective AVERAGE $/day
    // (trip rental total ÷ days) instead of the base tier rate, which misleads once
    // weekend/length pricing applies. Only when dates are chosen (estimation present).
    const avgDailyRate = estimation && estimation.days > 0 && estimation.vehicleTotal > 0
      ? estimation.vehicleTotal / estimation.days
      : 0;
    const avgDailyOn = !!tenant?.show_effective_daily_rate && avgDailyRate > 0;
    // Promo Logic for Display
    let displayPrice = estimation?.total || 0;
    const originalPrice = displayPrice;
    let hasDiscount = false;
    let promoErrorMsg: string | null = null;

    if (promoDetails && estimation) {
      if (promoDetails.type === 'fixed_amount') {
        if (estimation.total > promoDetails.value) {
          displayPrice = estimation.total - promoDetails.value;
          hasDiscount = true;
        } else {
          promoErrorMsg = "Promo code cannot be applied on this vehicle price";
        }
      } else if (promoDetails.type === 'percentage') {
        const discount = (estimation.total * promoDetails.value) / 100;
        displayPrice = estimation.total - discount;
        hasDiscount = true;
      }
    }
    return { estimation, avgDailyRate, avgDailyOn, displayPrice, originalPrice, hasDiscount, promoErrorMsg };
  };

  /** The price filter's Reset: back to daily prices across the whole fleet. */
  const resetPriceFilters = () => {
    setPriceFilterMode("daily"); // Reset to daily mode
    // Recalculate range for daily prices
    const prices = vehicles.map(v => v.daily_rent || 0).filter(p => p > 0);
    const newRange: [number, number] = prices.length > 0
      ? [Math.min(...prices), Math.max(...prices)]
      : [0, 1000];
    setOriginalPriceRange(newRange);
    setFilters({
      transmission: [],
      fuel: [],
      seats: [2, 7],
      priceRange: newRange
    });
  };

  /**
   * Everything the custom site's vehicle step shows, as plain formatted values,
   * and every action it can take, pointing back at this component. The figures
   * come from the same helpers the legacy cards and sidebar use.
   */
  const buildCbpVehicleStepProps = (): CbpVehicleStepProps => {
    const money0 = (n: number) => formatCurrency(n, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    const place = (loc: string) => (loc || "").split(',').slice(0, 2).join(',').trim();
    const when = (d: string, t: string) =>
      d ? `${format(parseDateString(d), "EEE, MMM d")}${t ? ` · ${formatTimeWithPeriod(t)}` : ""}` : "—";
    const duration = calculateRentalDuration();
    const durationLabel = !duration
      ? "—"
      : duration.formatted.includes("day")
        ? duration.formatted
        : `${duration.formatted} · ${duration.days} ${duration.days === 1 ? "day" : "days"}`;

    const toCar = (vehicle: Vehicle): CbpCar => {
      // Loaded by vehiclePublicColumns but not declared on the local type.
      const extra = vehicle as Vehicle & { year?: number | string | null; fuel_type?: string | null; category?: string | null };
      const card = getVehicleCardPricing(vehicle);
      const rate = getDynamicPriceDisplay(vehicle);
      const photos = vehicle.vehicle_photos ?? [];
      const src = customerPhotoUrl(photos[getVehicleImageIndex(vehicle.id)], tenant)
        || customerPhotoUrl(photos[0], tenant)
        || vehicle.photo_url
        || null;
      const fuel = extra.fuel_type ? String(extra.fuel_type) : "";
      return {
        id: vehicle.id,
        name: vehicleDisplayName(vehicle, tenant),
        meta: [extra.year, fuel ? fuel.charAt(0).toUpperCase() + fuel.slice(1) : null].filter(Boolean).join(" · "),
        colour: vehicle.colour || null,
        category: extra.category || null,
        mileage: getVehicleMileageDisplay(vehicle),
        unlimited: isUnlimitedMileage(vehicle),
        photo: src ? optimizedImageUrl(src, { width: 800, quality: 65, resize: "cover" }) : null,
        hasPhotos: photos.length > 0 || !!vehicle.photo_url,
        // When a promo applies the figure is the discounted trip total, as on
        // the legacy card; otherwise it is the period rate.
        pricing: card.hasDiscount
          ? { price: money0(card.displayPrice), was: money0(card.originalPrice), unit: "for your trip", rank: card.displayPrice }
          : {
              price: money0(card.avgDailyOn ? card.avgDailyRate : rate.price),
              unit: card.avgDailyOn ? "per day" : rate.label.replace("/", "per").trim(),
              aside: card.avgDailyOn ? undefined : (rate.secondaryPrices.find(s => s.endsWith("/ day")) ?? rate.secondaryPrices[0]),
              promoError: card.promoErrorMsg,
              rank: card.estimation?.total ?? rate.price,
            },
      };
    };

    // The trip summary mirrors the legacy sidebar, figure for figure.
    const sel = selectedVehicle ?? null;
    const selCard = sel ? getVehicleCardPricing(sel) : null;
    const showTotal = !!(sel && estimatedBooking && formData.pickupLocation);
    const lines: { label: string; value: string }[] = [];
    let note: string | null = null;
    if (sel && estimatedBooking && showTotal) {
      if (estimatedBooking.deliveryFees > 0) {
        lines.push({ label: "Vehicle rental", value: money0(estimatedBooking.vehicleTotal) });
        if (formData.pickupDeliveryFee > 0) lines.push({ label: "Pickup delivery", value: `+${money0(formData.pickupDeliveryFee)}` });
        if (formData.returnDeliveryFee > 0) lines.push({ label: "Return collection", value: `+${money0(formData.returnDeliveryFee)}` });
      }
      const days = estimatedBooking.days || 0;
      if (days <= 0 || isUnlimitedMileage(sel)) {
        lines.push({ label: "Mileage", value: "Unlimited" });
      } else {
        const allowance = calculateTotalMileageAllowance(sel, days, tenant?.monthly_tier_days ?? 30);
        if (allowance !== null) {
          lines.push({ label: "Mileage allowance", value: formatDistance(allowance, distanceUnit) });
          if (sel.excess_mileage_rate != null && sel.excess_mileage_rate > 0) {
            lines.push({
              label: "Excess rate",
              value: `${formatCurrency(sel.excess_mileage_rate, currencyCode, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/${getDistanceUnitShort(distanceUnit)}`,
            });
          }
          const hint = getUnlimitedMileageOption(sel as any, days, tenant?.monthly_tier_days ?? 30);
          if (hint.available) note = `Unlimited mileage available at checkout · ${money0(hint.flatAmount)} flat`;
        }
      }
    }

    return {
      cars: filteredVehicles.map(toCar),
      categories: Array.from(new Set(
        vehicles.map(v => (v as Vehicle & { category?: string | null }).category).filter((c): c is string => !!c),
      )).sort(),
      anyUnlimited: vehicles.some(v => isUnlimitedMileage(v)),
      initialType: initialVehicleType,
      selectedId: formData.vehicleId,
      onSelect: (id, toggle) => {
        const deselect = toggle && formData.vehicleId === id;
        setFormData({ ...formData, vehicleId: deselect ? '' : id });
        if (errors.vehicleId) setErrors({ ...errors, vehicleId: "" });
        if ((window as any).gtag) {
          if (!toggle) {
            (window as any).gtag('event', 'vehicle_card_viewed', { vehicle_id: id });
          } else if (!deselect) {
            const v = vehicles.find(x => x.id === id);
            (window as any).gtag('event', 'vehicle_selected', { vehicle_id: id, est_total: (v && calculateEstimatedTotal(v)?.total) || 0 });
          }
        }
      },
      onOpenPhotos: (id) => {
        setLightboxIndex(getVehicleImageIndex(id));
        setLightboxVehicleId(id);
      },
      trip: {
        dates: formData.pickupDate && formData.dropoffDate
          ? `${format(parseDateString(formData.pickupDate), "MMM d")} → ${format(parseDateString(formData.dropoffDate), "MMM d, yyyy")}`
          : "Choose your dates",
        location: place(formData.pickupLocation),
        duration: durationLabel,
        pickup: {
          when: when(formData.pickupDate, formData.pickupTime),
          where: place(formData.pickupLocation) || "—",
          fee: formData.pickupDeliveryFee > 0 ? `+${money0(formData.pickupDeliveryFee)} delivery` : undefined,
        },
        dropoff: {
          when: when(formData.dropoffDate, formData.dropoffTime),
          where: place(formData.dropoffLocation) || "—",
          fee: formData.returnDeliveryFee > 0 ? `+${money0(formData.returnDeliveryFee)} collection` : undefined,
        },
      },
      summary: {
        vehicle: sel ? vehicleDisplayName(sel, tenant) : null,
        total: showTotal && selCard && estimatedBooking ? money0(selCard.hasDiscount ? selCard.displayPrice : estimatedBooking.total) : null,
        was: showTotal && selCard?.hasDiscount && estimatedBooking ? money0(estimatedBooking.total) : null,
        lines,
        note,
      },
      onBack: () => transitionToStep(1),
      onStartOver: handleClearForm,
      onContinue: handleStep2Continue,
      search: searchTerm,
      onSearch: handleSearchChange,
      sort: sortBy,
      onSort: (value) => {
        setSortBy(value);
        if ((window as any).gtag) (window as any).gtag('event', 'fleet_sort_changed', { sortKey: value });
      },
      view: viewMode,
      onView: handleViewModeChange,
      priceFilter: {
        mode: priceFilterMode,
        onMode: handlePriceFilterModeChange,
        range: filters.priceRange as [number, number],
        bounds: originalPriceRange,
        onRange: (range) => setFilters(prev => ({ ...prev, priceRange: range })),
        onReset: resetPriceFilters,
        active: filters.priceRange[0] > originalPriceRange[0] || filters.priceRange[1] < originalPriceRange[1],
        format: money0,
      },
      onClearFilters: clearAllFilters,
      error: errors.vehicleId || undefined,
      help: {
        phone: tenant?.contact_phone || tenant?.phone || null,
        email: tenant?.contact_email || null,
        hours: tenant?.business_hours || null,
      },
    };
  };
  const priceBreakdown = calculatePriceBreakdown();

  // Validate individual field in real-time
  const validateSingleField = (fieldName: string, value: any) => {
    let error = "";
    switch (fieldName) {
      case "customerName":
        const nameValue = String(value).trim();
        if (!nameValue) {
          error = "Full name is required";
        } else if (nameValue.length < 2) {
          error = "Full name must be at least 2 characters";
        } else if (!/^[a-zA-Z\s\-']+$/.test(nameValue)) {
          error = "Name must contain only letters, spaces, hyphens, and apostrophes";
        } else if (!/[a-zA-Z]{2,}/.test(nameValue)) {
          error = "Name must contain at least 2 alphabetic characters";
        } else if (nameValue.replace(/[\s\-']/g, '').length < 2) {
          error = "Name must have actual alphabetic content";
        }
        break;
      case "customerEmail":
        if (!String(value).trim()) {
          error = "Email address is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) {
          error = "Please enter a valid email address";
        }
        break;
      case "customerPhone":
        const phoneValue = String(value).trim();
        if (!phoneValue) {
          error = "Phone number is required";
        } else {
          const cleaned = phoneValue.replace(/[\s\-()]/g, '');
          const digitCount = (cleaned.match(/\d/g) || []).length;
          // Valid international phone: 7-15 digits, optional + at start
          if (digitCount < 7 || digitCount > 15) {
            error = "Please enter a valid phone number (7-15 digits)";
          } else if (cleaned.startsWith('+') && !/^\+\d+$/.test(cleaned)) {
            error = "Invalid phone number format";
          } else if (!cleaned.startsWith('+') && !/^\d+$/.test(cleaned.replace(/[\s\-()]/g, ''))) {
            error = "Phone number should contain only digits";
          }
        }
        break;
    }
    if (error) {
      setErrors(prev => ({
        ...prev,
        [fieldName]: error
      }));
    } else {
      setErrors(prev => {
        const newErrors = {
          ...prev
        };
        delete newErrors[fieldName];
        return newErrors;
      });
    }
  };

  // Calculate age from date of birth
  const calculateAge = (dob: Date): number => {
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  };

  const validateStep1 = () => {
    const newErrors: {
      [key: string]: string;
    } = {};

    // Auto-populate fixed addresses if the useEffect in LocationPicker hasn't fired yet
    // This handles race conditions where the auto-set effect runs after validation
    const pickupFixedEnabled = tenant?.pickup_fixed_enabled ?? tenant?.fixed_address_enabled ?? false;
    const returnFixedEnabled = tenant?.return_fixed_enabled ?? tenant?.fixed_address_enabled ?? false;
    let pickupLocation = formData.pickupLocation;
    let dropoffLocation = formData.dropoffLocation;

    if (!pickupLocation && pickupFixedEnabled && tenant?.fixed_pickup_address) {
      pickupLocation = tenant.fixed_pickup_address;
      setFormData(prev => ({ ...prev, pickupLocation: tenant.fixed_pickup_address!, pickupDeliveryFee: 0 }));
    }
    if (!dropoffLocation && returnFixedEnabled && tenant?.fixed_return_address) {
      dropoffLocation = tenant.fixed_return_address;
      setFormData(prev => ({ ...prev, dropoffLocation: tenant.fixed_return_address!, returnDeliveryFee: 0 }));
    }

    // Security check: Detect potentially malicious input patterns
    if (!isInputSafe(pickupLocation) || !isInputSafe(dropoffLocation)) {
      toast.error("Invalid input detected. Please enter valid addresses.");
      return false;
    }

    // Validate pickup location
    if (!pickupLocation.trim()) {
      newErrors.pickupLocation = "Pickup location is required";
    } else {
      const pickupText = pickupLocation.trim();
      // Check for meaningful location data (at least 5 characters and contains letters)
      if (pickupText.length < 5) {
        newErrors.pickupLocation = "Please enter a valid pickup address (minimum 5 characters)";
      } else if (!/[a-zA-Z]{3,}/.test(pickupText)) {
        newErrors.pickupLocation = "Please enter a meaningful pickup address with letters";
      } else if (/^[@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~!]{3,}/.test(pickupText)) {
        newErrors.pickupLocation = "Please enter a valid pickup address, not symbols";
      } else if (/^[a-zA-Z]+$/.test(pickupText) && pickupText.length < 15) {
        // If it's only letters and short, it's likely gibberish like "mmmmmmm"
        newErrors.pickupLocation = "Please enter a complete address (e.g., street name, city, postcode)";
      } else if (!/[\d]/.test(pickupText) && !/[,]/.test(pickupText) && pickupText.split(' ').length < 2) {
        // Valid addresses usually have numbers or commas or multiple words
        newErrors.pickupLocation = "Please enter a complete address with street name or postcode";
      }
    }

    // Validate drop-off location
    if (!dropoffLocation.trim()) {
      newErrors.dropoffLocation = "Drop-off location is required";
    } else {
      const dropoffText = dropoffLocation.trim();
      // Check for meaningful location data (at least 5 characters and contains letters)
      if (dropoffText.length < 5) {
        newErrors.dropoffLocation = "Please enter a valid drop-off address (minimum 5 characters)";
      } else if (!/[a-zA-Z]{3,}/.test(dropoffText)) {
        newErrors.dropoffLocation = "Please enter a meaningful drop-off address with letters";
      } else if (/^[@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~!]{3,}/.test(dropoffText)) {
        newErrors.dropoffLocation = "Please enter a valid drop-off address, not symbols";
      } else if (/^[a-zA-Z]+$/.test(dropoffText) && dropoffText.length < 15) {
        // If it's only letters and short, it's likely gibberish like "mmmmmmm"
        newErrors.dropoffLocation = "Please enter a complete address (e.g., street name, city, postcode)";
      } else if (!/[\d]/.test(dropoffText) && !/[,]/.test(dropoffText) && dropoffText.split(' ').length < 2) {
        // Valid addresses usually have numbers or commas or multiple words
        newErrors.dropoffLocation = "Please enter a complete address with street name or postcode";
      }
    }
    if (!formData.pickupDate) {
      newErrors.pickupDate = "Please select a pickup location.";
    }
    if (!formData.pickupTime) {
      newErrors.pickupTime = "Please choose pickup and return date & time.";
    }
    if (!formData.dropoffDate) {
      newErrors.dropoffDate = "Please choose pickup and return date & time.";
    }
    if (!formData.dropoffTime) {
      newErrors.dropoffTime = "Please choose pickup and return date & time.";
    }

    // Validate rental duration using tenant settings
    if (formData.pickupDate && formData.dropoffDate && formData.pickupTime && formData.dropoffTime) {
      const duration = calculateRentalDuration();
      const minDays = tenant?.min_rental_days ?? 0;
      const minHours = tenant?.min_rental_hours ?? 1;
      const minTotalHours = Math.max(1, minDays * 24 + minHours);
      const maxDays = tenant?.max_rental_days ?? 90;
      if (duration) {
        if (duration.hours < minTotalHours) {
          // Format a human-readable minimum duration message
          const displayDays = Math.floor(minTotalHours / 24);
          const displayHours = minTotalHours % 24;
          const parts: string[] = [];
          if (displayDays > 0) parts.push(`${displayDays} day${displayDays !== 1 ? 's' : ''}`);
          if (displayHours > 0) parts.push(`${displayHours} hour${displayHours !== 1 ? 's' : ''}`);
          newErrors.dropoffDate = `Minimum rental period is ${parts.join(' ')}.`;
        } else if (duration.days > maxDays) {
          newErrors.dropoffDate = `Maximum rental period is ${maxDays} day${maxDays !== 1 ? 's' : ''}.`;
        }
      }
    }

    // Validate booking lead time (minimum advance notice)
    if (formData.pickupDate && formData.pickupTime) {
      const leadTimeHours = tenant?.booking_lead_time_hours ?? 24;
      if (leadTimeHours > 0) {
        const bookingTimezone = formData.customerTimezone || tenant?.timezone || 'America/Chicago';
        const pickupDateTime = fromZonedTime(`${formData.pickupDate}T${formData.pickupTime}:00`, bookingTimezone);
        const now = new Date();
        const hoursUntilPickup = (pickupDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);
        if (hoursUntilPickup < leadTimeHours) {
          const displayValue = leadTimeHours >= 24 && leadTimeHours % 24 === 0
            ? `${leadTimeHours / 24} day${leadTimeHours / 24 !== 1 ? 's' : ''}`
            : `${leadTimeHours} hour${leadTimeHours !== 1 ? 's' : ''}`;
          newErrors.pickupDate = `Bookings must be made at least ${displayValue} in advance.`;
        }
      }
    }

    // DOB validation moved to Step 4 (Customer Details)

    setErrors(newErrors);
    const firstError = Object.values(newErrors).find(Boolean);
    if (firstError) {
      // Several errors render below compact date controls and are easy to miss
      // on mobile. Always explain why Continue did not advance.
      toast.error(firstError);
    }
    return !firstError;
  };
  const validateStep2 = () => {
    const newErrors: {
      [key: string]: string;
    } = {};
    if (!formData.vehicleId) {
      newErrors.vehicleId = "Please select a vehicle";
      toast.error("Please select a vehicle to continue");
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Instant field validation for onChange events
  const validateField = (fieldName: string, value: string) => {
    const newErrors: { [key: string]: string } = {};

    switch (fieldName) {
      case 'pickupLocation':
        if (!value.trim()) {
          newErrors.pickupLocation = "Pickup location is required";
        } else {
          const pickupText = value.trim();
          if (pickupText.length < 5) {
            newErrors.pickupLocation = "Please enter a valid pickup address (minimum 5 characters)";
          } else if (!/[a-zA-Z]{3,}/.test(pickupText)) {
            newErrors.pickupLocation = "Please enter a meaningful pickup address with letters";
          } else if (/^[@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~!]{3,}/.test(pickupText)) {
            newErrors.pickupLocation = "Please enter a valid pickup address, not symbols";
          } else if (/^[a-zA-Z]+$/.test(pickupText) && pickupText.length < 15) {
            newErrors.pickupLocation = "Please enter a complete address (e.g., street name, city, postcode)";
          } else if (!/[\d]/.test(pickupText) && !/[,]/.test(pickupText) && pickupText.split(' ').length < 2) {
            newErrors.pickupLocation = "Please enter a complete address with street name or postcode";
          }
        }
        break;

      case 'dropoffLocation':
        if (!value.trim()) {
          newErrors.dropoffLocation = "Drop-off location is required";
        } else {
          const dropoffText = value.trim();
          if (dropoffText.length < 5) {
            newErrors.dropoffLocation = "Please enter a valid drop-off address (minimum 5 characters)";
          } else if (!/[a-zA-Z]{3,}/.test(dropoffText)) {
            newErrors.dropoffLocation = "Please enter a meaningful drop-off address with letters";
          } else if (/^[@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~!]{3,}/.test(dropoffText)) {
            newErrors.dropoffLocation = "Please enter a valid drop-off address, not symbols";
          } else if (/^[a-zA-Z]+$/.test(dropoffText) && dropoffText.length < 15) {
            newErrors.dropoffLocation = "Please enter a complete address (e.g., street name, city, postcode)";
          } else if (!/[\d]/.test(dropoffText) && !/[,]/.test(dropoffText) && dropoffText.split(' ').length < 2) {
            newErrors.dropoffLocation = "Please enter a complete address with street name or postcode";
          }
        }
        break;

      case 'customerName':
        const nameValue = value.trim();
        if (!nameValue) {
          newErrors.customerName = "Full name is required";
        } else if (nameValue.length < 2) {
          newErrors.customerName = "Full name must be at least 2 characters";
        } else if (!/^[a-zA-Z\s\-']+$/.test(nameValue)) {
          newErrors.customerName = "Name must contain only letters, spaces, hyphens, and apostrophes";
        } else if (!/[a-zA-Z]{2,}/.test(nameValue)) {
          newErrors.customerName = "Name must contain at least 2 alphabetic characters";
        } else if (nameValue.replace(/[\s\-']/g, '').length < 2) {
          newErrors.customerName = "Name must have actual alphabetic content";
        }
        break;

      case 'customerEmail':
        if (!value.trim()) {
          newErrors.customerEmail = "Email address is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          newErrors.customerEmail = "Please enter a valid email address";
        }
        break;

      case 'customerPhone':
        const phoneValue = value.trim();
        if (!phoneValue) {
          newErrors.customerPhone = "Phone number is required";
        } else {
          // Strip country code (e.g., +1, +44) and non-digit characters for validation
          let cleaned = phoneValue.replace(/[\s\-()]/g, '');
          // Remove country code prefix if present (e.g., +1, +44, +353)
          if (cleaned.startsWith('+')) {
            cleaned = cleaned.replace(/^\+\d{1,3}/, '');
          }
          const digitCount = (cleaned.match(/\d/g) || []).length;
          // Validate local number is 7-12 digits (most countries)
          if (digitCount < 7 || digitCount > 12) {
            newErrors.customerPhone = "Please enter a valid phone number (7-12 digits)";
          } else if (!/^\d+$/.test(cleaned)) {
            newErrors.customerPhone = "Phone number should contain only digits";
          }
        }
        break;

      case 'driverDOB':
        if (!value || value.trim() === "") {
          newErrors.driverDOB = "Date of birth is required.";
        } else {
          const dob = parseDateString(value);
          if (isNaN(dob.getTime())) {
            newErrors.driverDOB = "Please enter a valid date of birth.";
          } else {
            const age = calculateAge(dob);
            const minAge = tenant?.minimum_rental_age || 18;
            if (age < minAge) {
              newErrors.driverDOB = `You must be at least ${minAge} years old to rent a vehicle.`;
            }
          }
        }
        break;

      // licenseNumber case removed - not collected in UI
    }

    // Update errors state - clear error if valid, set error if invalid
    setErrors(prev => ({
      ...prev,
      [fieldName]: newErrors[fieldName] || ""
    }));
  };

  const handleStep1Continue = () => {
    if (validateStep1()) {
      // Resolve pickup/return locations - use form data, falling back to fixed addresses
      const pickupFixedEnabled = tenant?.pickup_fixed_enabled ?? tenant?.fixed_address_enabled ?? false;
      const returnFixedEnabled = tenant?.return_fixed_enabled ?? tenant?.fixed_address_enabled ?? false;
      const resolvedPickupLocation = formData.pickupLocation || (pickupFixedEnabled && tenant?.fixed_pickup_address) || "";
      const resolvedDropoffLocation = formData.dropoffLocation || (returnFixedEnabled && tenant?.fixed_return_address) || "";

      // Store rental details in booking context (DOB collected in Step 4)
      const bookingContext = {
        pickupLocation: resolvedPickupLocation,
        dropoffLocation: resolvedDropoffLocation,
        pickupLocationId: formData.pickupLocationId,
        returnLocationId: formData.returnLocationId,
        pickupDeliveryFee: formData.pickupDeliveryFee,
        returnDeliveryFee: formData.returnDeliveryFee,
        pickupDate: formData.pickupDate,
        pickupTime: formData.pickupTime,
        dropoffDate: formData.dropoffDate,
        dropoffTime: formData.dropoffTime,
        customerTimezone: formData.customerTimezone,
      };
      updateBookingContext(bookingContext as any);

      // DEBUG: Check if verification session ID is still in formData before moving to step 2
      console.log('Moving to Step 2 with formData:', formData);
      console.log('Verification Session ID in formData:', formData.verificationSessionId);

      // Note: We DON'T clear verification state here anymore because we need it for checkout linking

      // Analytics tracking
      const duration = calculateRentalDuration();
      if ((window as any).gtag) {
        (window as any).gtag('event', 'booking_step1_submitted', {
          pickup_location: formData.pickupLocation,
          return_location: formData.dropoffLocation,
          rental_days: duration?.days || 0,
          has_promo: !!formData.promoCode,
        });
      }
      transitionToStep(2);
    }
  };
  const handleStep2Continue = () => {
    if (validateStep2()) {
      // Analytics
      if ((window as any).gtag && selectedVehicle && estimatedBooking) {
        const vehicleName = vehicleDisplayName(selectedVehicle, tenant);
        (window as any).gtag('event', 'continue_to_extras_clicked', {
          vehicle_id: formData.vehicleId,
          vehicle_name: vehicleName,
          est_total: estimatedBooking.total
        });
      }

      // Update booking context
      updateBookingContext({
        selectedVehicleId: formData.vehicleId,
      } as any);
      // Skip insurance step for exempt tenants (like Kedic Services)
      if (skipInsurance) {
        transitionToStep(4); // Skip directly to customer details
      } else {
        transitionToStep(3); // Go to insurance verification
      }
    }
  };

  // New Step 3: Insurance verification
  const handleStep3Continue = () => {
    // DEV: Check for bypass flag
    const devSkip = typeof window !== 'undefined' && localStorage.getItem('dev_skip_insurance') === 'true';
    if (devSkip) {
      console.log('DEV MODE: Skipping insurance verification');
      setHasInsurance(true);
      setUploadedDocumentId('dev-bypass-doc-id');
    }

    // Insurance step - just move to customer details (Step 4)
    transitionToStep(4);
  };

  // Handle Bonzah coverage change from BonzahInsuranceSelector
  const handleBonzahCoverageChange = (coverage: CoverageOptions, premium: number) => {
    setBonzahCoverage(coverage);
    setBonzahPremium(premium);
  };

  // Handle Bonzah details form submission (address, license, DOB)
  const handleBonzahDetailsSubmit = async (values: BonzahDetailsValues) => {
    // Sync data to formData so Step 4 and checkout get it
    setFormData(prev => ({
      ...prev,
      addressStreet: values.addressStreet,
      addressCity: values.addressCity,
      addressState: values.addressState,
      addressZip: values.addressZip,
      licenseNumber: values.licenseNumber,
      licenseState: values.licenseState,
      driverDOB: values.driverDOB,
    }));

    // For auth users: save to customers table (fire-and-forget)
    if (isAuthenticated && customerUser?.customer?.id) {
      supabase
        .from('customers')
        .update({
          address_street: values.addressStreet,
          address_city: values.addressCity,
          address_state: values.addressState,
          address_zip: values.addressZip,
          license_number: values.licenseNumber,
          license_state: values.licenseState,
          date_of_birth: values.driverDOB ? String(values.driverDOB).split("T")[0] : values.driverDOB,
        })
        .eq('id', customerUser.customer.id)
        .then(({ error }) => {
          if (error) console.error('Error saving Bonzah details to customer profile:', error);
        });
    }

    setBonzahDetailsCompleted(true);
  };

  // Handle skip insurance from BonzahInsuranceSelector
  const handleBonzahSkipInsurance = () => {
    setBonzahCoverage({ cdw: false, rcli: false, sli: false, pai: false });
    setBonzahPremium(0);
    setBonzahPolicyId(null);
  };

  // Same reasoning for the tenant-level block: if Bonzah stops being sellable
  // (test mode), the selector unmounts and any coverage picked beforehand must
  // be cleared, or a stale premium rides into checkout and the customer is
  // charged for a policy the server will refuse to issue.
  useEffect(() => {
    if (bonzahSellable) return;
    const hasSelection =
      bonzahPremium > 0 || bonzahCoverage.cdw || bonzahCoverage.rcli || bonzahCoverage.sli || bonzahCoverage.pai;
    if (hasSelection) {
      handleBonzahSkipInsurance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bonzahSellable, bonzahPremium, bonzahCoverage]);

  // If the dates change to a window Bonzah can't insure (zero nights after the
  // LA clamp), the selector unmounts — clear any previously selected coverage
  // too, or a stale premium rides into checkout for a purchase that is
  // guaranteed to fail.
  useEffect(() => {
    const d = formData.pickupDate;
    const e = formData.dropoffDate;
    // Bonzah: never after the start day, and at least 30 minutes before pickup.
    const insurable = !!(d && e && e > clampToBonzahStart(d)) && !bonzahOriginalBlockedReason(d, formData.pickupTime, tenant?.timezone);
    const hasSelection =
      bonzahPremium > 0 || bonzahCoverage.cdw || bonzahCoverage.rcli || bonzahCoverage.sli || bonzahCoverage.pai;
    if (!insurable && hasSelection) {
      handleBonzahSkipInsurance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.pickupDate, formData.pickupTime, formData.dropoffDate, bonzahPremium, bonzahCoverage, tenant?.timezone]);

  // Step 4: Customer Details
  const handleStep4Continue = async () => {
    console.log('handleStep4Continue called');
    console.log('Current verification status:', verificationStatus);
    console.log('Button disabled state:', verificationStatus !== 'verified');

    const isValid = validateStep4();
    console.log('Validation returned:', isValid);

    if (!isValid) {
      console.log('Validation failed! Not moving to step 5');
      return;
    }

    console.log('Validation passed! Moving to step 5');

    // Calculate age from DOB for young driver check
    const driverAge = formData.driverDOB ? calculateAge(parseDateString(formData.driverDOB)) : 0;
    const isYoungDriver = driverAge < 25;

    // Update booking context with customer details and DOB
    updateBookingContext({
      customerName: formData.customerName,
      customerEmail: formData.customerEmail,
      customerPhone: formData.customerPhone,
      driverDOB: formData.driverDOB,
      driverAge: driverAge,
      young_driver: isYoungDriver,
      isGigDriver: isGigDriver,
    } as any);

    // Analytics tracking
    if ((window as any).gtag) {
      (window as any).gtag('event', 'booking_step4_submitted', {
        verification_status: verificationStatus,
        driver_age: driverAge
      });
    }
    transitionToStep(5);
  };

  const validateStep3 = () => {
    // Step 3 is insurance - optional, always valid
    return true;
  };

  const validateStep4 = () => {
    // Validation for customer details
    const newErrors: { [key: string]: string } = {};

    if (!formData.customerName || formData.customerName.trim() === '') {
      newErrors.customerName = 'Please enter your name';
    }
    if (!formData.customerEmail || !formData.customerEmail.includes('@')) {
      newErrors.customerEmail = 'Please enter a valid email';
    }
    if (!formData.customerPhone || formData.customerPhone.trim() === '') {
      newErrors.customerPhone = 'Please enter your phone number';
    }
    // DOB validation
    if (!formData.driverDOB || formData.driverDOB.trim() === '') {
      newErrors.driverDOB = 'Date of birth is required';
    } else {
      const dob = parseDateString(formData.driverDOB);
      if (isNaN(dob.getTime())) {
        newErrors.driverDOB = 'Please enter a valid date of birth';
      } else {
        const minAge = tenant?.minimum_rental_age || 21;
        const age = calculateAge(dob);
        if (age < minAge) {
          newErrors.driverDOB = `You must be at least ${minAge} years old to rent a vehicle`;
        }
      }
    }

    // Check verification status (with dev bypass)
    const devBypassVerification = typeof window !== 'undefined' && localStorage.getItem('dev_bypass_verification') === 'true';
    if (verificationStatus !== 'verified' && !devBypassVerification) {
      console.log('Verification not completed:', verificationStatus);
      toast.error('Please complete identity verification to continue');
      return false;
    }
    if (devBypassVerification) {
      console.log('DEV MODE: Bypassing verification check');
    }

    setErrors(newErrors);
    // Signed-in customers see name, email and phone read-only, so an error on
    // one of those has no field to appear under. Say it out loud instead of
    // leaving the button looking dead.
    const hiddenError = isAuthenticated && isCustomerDataPopulated
      ? (['customerName', 'customerEmail', 'customerPhone'] as const).map(k => newErrors[k]).find(Boolean)
      : undefined;
    if (hiddenError) {
      // The phone field above takes a missing number directly; the rest are
      // changed in the account page behind the card's Edit button.
      toast.error(hiddenError === newErrors.customerPhone && accountPhoneMissing
        ? hiddenError
        : `${hiddenError} — you can update it in your account (Edit).`);
    }
    return Object.keys(newErrors).length === 0;
  };

  const validateStep5 = () => {
    // Step 5 is review/confirm, no additional validation needed
    // All validation has been done in previous steps
    return true;
  };
  if (showConfirmation && bookingDetails) {
    return <BookingConfirmation bookingDetails={bookingDetails} onClose={handleCloseConfirmation} />;
  }

  // Dynamic title based on step
  const getStepTitle = () => {
    const defaultTitle = cmsContent.booking_header?.title || "Book Your Rental";
    switch (currentStep) {
      case 1:
        return defaultTitle;
      case 2:
        return "Choose Vehicle";
      case 3:
        return "Insurance Verification";
      case 4:
        return "Your Details";
      case 5:
        return "Review & Confirm";
      default:
        return defaultTitle;
    }
  };
  return <>
    {/* Booking Hero Header — the custom site's booking page has its own page head per step. */}
    {!isCustomSite && <section className="bk-hero">
      <div className="bk-hero__inner">
        <h1 className="bk-hero__title">{getStepTitle()}</h1>
        <div className="flex items-center justify-center mt-4">
          <div className="h-[1px] w-24 bg-gradient-to-r from-transparent via-primary to-transparent" />
        </div>
        <p className="bk-hero__subtitle">
          {cmsContent.booking_header?.subtitle || "Quick, easy, and affordable car rentals — from pickup to drop-off, we've got you covered."}
        </p>

        <p className="bk-hero__meta">{(cmsContent.booking_header?.trust_points || ["Serving Your Area", "Transparent Rates", "24/7 Support"]).join(" · ")}</p>
      </div>
    </section>}

    {isCustomSite && (
      <CbpBookStepper
        steps={skipInsurance ? [
          { step: 1, label: "Trip details" },
          { step: 2, label: "Choose vehicle" },
          { step: 4, label: "Your details" },
          { step: 5, label: "Review & confirm" },
        ] : [
          { step: 1, label: "Trip details" },
          { step: 2, label: "Choose vehicle" },
          { step: 3, label: "Insurance" },
          { step: 4, label: "Your details" },
          { step: 5, label: "Review & confirm" },
        ]}
        current={currentStep}
        highest={highestStepReached}
        onGo={step => setCurrentStep(step)}
      />
    )}

    <Card ref={stepContainerRef} className={isCustomSite
      ? "border-0 bg-transparent p-0 shadow-none"
      : "p-4 md:p-8 bg-card backdrop-blur-sm border-border shadow-[0_8px_30px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.4)]"}>
      <div className="space-y-8 bk-steps">
        {/* Enhanced Progress Indicator */}
        {!isCustomSite && <div className="w-full overflow-x-auto py-4">
          <div className="flex items-center justify-between relative min-w-[280px]">
            {/* Dynamic steps based on whether tenant is insurance exempt */}
            {(skipInsurance ? [
              { step: 1, displayStep: 1, label: "Trip", fullLabel: "Trip Details" },
              { step: 2, displayStep: 2, label: "Vehicle", fullLabel: "Choose Vehicle" },
              { step: 4, displayStep: 3, label: "Details", fullLabel: "Customer Details" },
              { step: 5, displayStep: 4, label: "Review", fullLabel: "Review & Confirm" }
            ] : [
              { step: 1, displayStep: 1, label: "Trip", fullLabel: "Trip Details" },
              { step: 2, displayStep: 2, label: "Vehicle", fullLabel: "Choose Vehicle" },
              { step: 3, displayStep: 3, label: "Insurance", fullLabel: "Insurance Verification" },
              { step: 4, displayStep: 4, label: "Details", fullLabel: "Customer Details" },
              { step: 5, displayStep: 5, label: "Review", fullLabel: "Review & Confirm" }
            ]).map(({
              step,
              displayStep,
              label,
              fullLabel
            }, index, arr) => {
              const isCompleted = currentStep > step;
              const isReachable = step <= highestStepReached;
              const isClickable = currentStep !== step && isReachable;
              return <div
                key={step}
                className={cn("flex flex-col items-center flex-1 relative z-10", isClickable && "cursor-pointer group", !isReachable && "opacity-50")}
                onClick={() => { if (isClickable) setCurrentStep(step); }}
              >
                <div className={cn("bk-step__node flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-full border-2 transition-all", currentStep >= step ? 'bg-primary border-primary shadow-glow' : 'border-border bg-muted', currentStep === step && 'bk-step__node--active shadow-glow', isClickable && 'group-hover:opacity-80')} aria-label={`Step ${displayStep} of ${arr.length}: ${fullLabel}`} aria-current={currentStep === step ? "step" : undefined}>
                  {currentStep > step ? <Check className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 text-primary-foreground" /> : <span className={cn("text-base sm:text-lg md:text-xl font-bold", currentStep === step ? "text-primary-foreground" : "text-muted-foreground")}>
                    {displayStep}
                  </span>}
                </div>
                <span className={`mt-1.5 sm:mt-2 text-[10px] sm:text-xs md:text-sm font-medium text-center leading-tight ${currentStep >= step ? 'text-primary' : 'text-muted-foreground'}`}>
                  <span className="hidden sm:inline">{fullLabel}</span>
                  <span className="sm:hidden">{label}</span>
                </span>
                {index < arr.length - 1 && <div className={cn("bk-step__line absolute top-5 sm:top-6 md:top-7 left-[calc(50%+20px)] sm:left-[calc(50%+24px)] md:left-[calc(50%+28px)] w-[calc(100%-40px)] sm:w-[calc(100%-48px)] md:w-[calc(100%-56px)] h-0.5", currentStep > step ? 'bg-primary' : 'bg-border')} />}
              </div>;
            })}
          </div>
        </div>}

        {/* Step content wrapper with transition */}
        <div className="relative min-h-[200px]">
          {/* Transition overlay */}
          <div className={cn("step-transition-overlay", isStepTransitioning ? "step-overlay-visible" : "step-overlay-hidden")}>
            <div className="step-transition-dots">
              <span /><span /><span />
            </div>
            <div className="step-transition-bar" />
          </div>

          {/* Fade wrapper for step content. The TRAX motion: the step sinks 12px and fades out (200ms ease-in), then
              rises back in (200ms ease-out). `translate` rests at none so the wrapper
              never becomes a containing block for fixed-position children. */}
          <div className={cn(
            "[transition-property:opacity,translate] duration-200 motion-reduce:transition-none",
            isStepTransitioning ? "opacity-0 [translate:0_0.75rem] ease-in" : "opacity-100 [translate:none] ease-out",
          )}>

        {/* Step 1: Rental Details */}
        {currentStep === 1 && <div className="space-y-8">
          {/* Header with underline */}
          <div className="flex items-center justify-between pb-2 border-b-2 border-primary/30">
            <h3 className="text-2xl md:text-3xl font-display font-semibold text-foreground">
              Rental Details
            </h3>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:text-destructive hover:bg-destructive/10 hover:border-destructive text-xs gap-1.5 shrink-0">
                  <RefreshCw className="w-3 h-3" /> Start over
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start a new booking?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will clear all your booking details across all steps. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Clear form
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {/* Timezone Info Bar - Compact & Highlighted */}
          <div className="flex flex-wrap items-center gap-3 text-sm py-2.5 px-4 rounded-lg bg-primary/5 border border-primary/20">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10">
                <Globe className="h-3.5 w-3.5 text-primary" />
              </div>
              <span className="text-muted-foreground">You:</span>
              {isAuthenticated && isCustomerDataPopulated && customerHasTimezone ? (
                <span className="font-semibold text-foreground">
                  {findTimezone(formData.customerTimezone)?.label || formData.customerTimezone}
                </span>
              ) : (
                <Select
                  value={formData.customerTimezone}
                  onValueChange={(value) => setFormData({ ...formData, customerTimezone: value })}
                >
                  <SelectTrigger className="h-7 w-auto min-w-[180px] text-sm border-0 bg-transparent p-0 font-semibold text-foreground focus:ring-0">
                    <SelectValue placeholder="Select timezone">
                      {findTimezone(formData.customerTimezone)?.label || 'Select timezone'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="max-h-[300px]">
                    {getTimezonesByRegion().map((group) => (
                      <div key={group.region}>
                        <div className="px-2 py-1.5 text-sm font-semibold text-muted-foreground bg-muted/50">
                          {group.label}
                        </div>
                        {group.timezones.map((tz) => (
                          <SelectItem key={tz.value} value={tz.value}>
                            {tz.label}
                          </SelectItem>
                        ))}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="h-4 w-px bg-primary/20 hidden sm:block" />
            <LiveClock timezone={formData.customerTimezone} />
          </div>

          {/* Pickup & Return Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto] gap-x-6 gap-y-4">
            {/* PICKUP SECTION */}
            <div className="flex flex-col gap-4 lg:grid lg:grid-rows-subgrid lg:row-span-3">
              <div className="flex items-center gap-2 pb-2 border-b border-border">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <h4 className="font-medium text-sm uppercase tracking-wide text-muted-foreground">Pickup</h4>
              </div>

              {/* Pickup Location */}
              <div className="space-y-2 lg:self-start">
                <Label htmlFor="pickupLocation" className="text-xs text-muted-foreground">Location</Label>
                <LocationPicker
                  type="pickup"
                  value={formData.pickupLocation}
                  locationId={formData.pickupLocationId}
                  onChange={(address, locId, lat, lon, deliveryFee) => {
                    setFormData(prev => ({
                      ...prev,
                      pickupLocation: address,
                      pickupLocationId: locId || "",
                      pickupDeliveryFee: deliveryFee ?? 0,
                    }));
                    setLocationCoords(prev => ({
                      ...prev,
                      pickupLat: lat || null,
                      pickupLon: lon || null
                    }));
                    validateField('pickupLocation', address);
                  }}
                  placeholder="Enter pickup address"
                  className="h-11"
                />
                {errors.pickupLocation && <p className="text-sm text-destructive">{errors.pickupLocation}</p>}
              </div>

              {/* Pickup Date & Time */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Date & Time</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-11", !formData.pickupDate && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.pickupDate ? format(parseDateString(formData.pickupDate), "MMM dd") : <span>Date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={formData.pickupDate ? parseDateString(formData.pickupDate) : undefined} onSelect={date => {
                        if (date) {
                          const dateStr = format(date, "yyyy-MM-dd");
                          setFormData({
                            ...formData,
                            pickupDate: dateStr
                          });
                          if (errors.pickupDate) {
                            setErrors({
                              ...errors,
                              pickupDate: ""
                            });
                          }
                        }
                      }} disabled={date => {
                        const dateStr = format(date, "yyyy-MM-dd");
                        const today = new Date(new Date().setHours(0, 0, 0, 0));
                        const leadTimeHours = tenant?.booking_lead_time_hours ?? 24;
                        const earliestPickup = new Date(Date.now() + leadTimeHours * 60 * 60 * 1000);
                        earliestPickup.setHours(0, 0, 0, 0);
                        const oneYearFromNow = new Date(today);
                        oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);
                        const dayWorkingHours = getWorkingHoursForDate(date, tenant);
                        const isClosedDay = !dayWorkingHours.enabled;
                        return date < earliestPickup || date > oneYearFromNow || isClosedDay;
                      }} initialFocus className="pointer-events-auto" />
                    </PopoverContent>
                  </Popover>
                  <TimePicker
                    id="pickupTime"
                    value={formData.pickupTime}
                    onChange={value => {
                      setFormData({
                        ...formData,
                        pickupTime: value
                      });
                      if (errors.pickupTime) {
                        setErrors({
                          ...errors,
                          pickupTime: ""
                        });
                      }
                    }}
                    className="h-11"
                    businessHoursOpen={effectivePickupOpen}
                    businessHoursClose={!pickupDateWorkingHours.isAlwaysOpen && pickupDateWorkingHours.enabled ? pickupDateWorkingHours.close : undefined}
                    customerTimezone={formData.customerTimezone}
                    tenantTimezone={workingHours.timezone}
                    referenceDate={formData.pickupDate}
                  />
                </div>
                {errors.pickupDate && <p className="text-sm text-destructive">{errors.pickupDate}</p>}
                {errors.pickupTime && !errors.pickupDate && <p className="text-sm text-destructive">{errors.pickupTime}</p>}
              </div>
            </div>

            {/* RETURN SECTION */}
            <div className="flex flex-col gap-4 lg:grid lg:grid-rows-subgrid lg:row-span-3">
              <div className="flex items-center gap-2 pb-2 border-b border-border">
                <div className="w-2 h-2 rounded-full bg-orange-500" />
                <h4 className="font-medium text-sm uppercase tracking-wide text-muted-foreground">Return</h4>
              </div>

              {/* Return Location */}
              <div className="space-y-2 lg:self-start">
                <Label htmlFor="dropoffLocation" className="text-xs text-muted-foreground">Location</Label>
                <LocationPicker
                  type="return"
                  value={formData.dropoffLocation}
                  locationId={formData.returnLocationId}
                  onChange={(address, locId, lat, lon, deliveryFee) => {
                    setFormData(prev => ({
                      ...prev,
                      dropoffLocation: address,
                      returnLocationId: locId || "",
                      returnDeliveryFee: deliveryFee ?? 0,
                    }));
                    setLocationCoords(prev => ({
                      ...prev,
                      dropoffLat: lat || null,
                      dropoffLon: lon || null
                    }));
                    validateField('dropoffLocation', address);
                  }}
                  placeholder="Enter return address"
                  className="h-11"
                />
                {errors.dropoffLocation && <p className="text-sm text-destructive">{errors.dropoffLocation}</p>}
              </div>

              {/* Return Date & Time */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Date & Time</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-11", !formData.dropoffDate && "text-muted-foreground")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.dropoffDate ? format(parseDateString(formData.dropoffDate), "MMM dd") : <span>Date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={formData.dropoffDate ? parseDateString(formData.dropoffDate) : undefined} onSelect={date => {
                        if (date) {
                          const dateStr = format(date, "yyyy-MM-dd");
                          setFormData({
                            ...formData,
                            dropoffDate: dateStr
                          });
                          if (errors.dropoffDate) {
                            setErrors({
                              ...errors,
                              dropoffDate: ""
                            });
                          }
                        }
                      }} disabled={date => {
                        const pickupDate = formData.pickupDate ? parseDateString(formData.pickupDate) : new Date();
                        const minTotalHours = Math.max(1, (tenant?.min_rental_days ?? 0) * 24 + (tenant?.min_rental_hours ?? 1));
                        // Calculate earliest return date based on minimum rental duration
                        const earliestReturn = new Date(pickupDate);
                        earliestReturn.setHours(earliestReturn.getHours() + minTotalHours);
                        // Set to start of day — if the pickup time + min hours lands partway through the day, that day is still valid
                        const earliestReturnDay = new Date(earliestReturn.getFullYear(), earliestReturn.getMonth(), earliestReturn.getDate());
                        const oneYearFromPickup = new Date(pickupDate);
                        oneYearFromPickup.setFullYear(oneYearFromPickup.getFullYear() + 1);
                        const dateStr = format(date, "yyyy-MM-dd");
                        const dayWorkingHours = getWorkingHoursForDate(date, tenant);
                        const isClosedDay = !dayWorkingHours.enabled;
                        return date < earliestReturnDay || date > oneYearFromPickup || isClosedDay;
                      }} initialFocus className="pointer-events-auto" />
                    </PopoverContent>
                  </Popover>
                  <TimePicker
                    id="dropoffTime"
                    value={formData.dropoffTime}
                    onChange={value => {
                      setFormData({
                        ...formData,
                        dropoffTime: value
                      });
                      if (errors.dropoffTime) {
                        setErrors({
                          ...errors,
                          dropoffTime: ""
                        });
                      }
                    }}
                    className="h-11"
                    businessHoursOpen={effectiveReturnOpen}
                    businessHoursClose={!dropoffDateWorkingHours.isAlwaysOpen && dropoffDateWorkingHours.enabled ? dropoffDateWorkingHours.close : undefined}
                    customerTimezone={formData.customerTimezone}
                    tenantTimezone={workingHours.timezone}
                    referenceDate={formData.dropoffDate}
                  />
                </div>
                {errors.dropoffDate && <p className="text-sm text-destructive">{errors.dropoffDate}</p>}
                {errors.dropoffTime && !errors.dropoffDate && <p className="text-sm text-destructive">{errors.dropoffTime}</p>}
              </div>
            </div>
          </div>

          <Button
            onClick={handleStep1Continue}
            className="w-full h-14 sm:h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-base shadow-md hover:shadow-lg transition-all"
            size="lg"
          >
            Continue to Vehicle Selection <ChevronRight className="ml-2 w-5 h-5" />
          </Button>
        </div>}

        {/* Step 2: Vehicle Selection — the custom site's own design, same engine */}
        {currentStep === 2 && isCustomSite && <CbpVehicleStep {...buildCbpVehicleStepProps()} />}
        {currentStep === 2 && !isCustomSite && <div className="space-y-6">
          {/* Back Button */}
          <Button onClick={() => transitionToStep(1)} variant="ghost" className="text-muted-foreground hover:text-foreground -ml-2">
            <ChevronLeft className="mr-1 w-5 h-5" /> Back to Trip Details
          </Button>

          {/* Header */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-3xl md:text-4xl font-display font-semibold text-foreground">
                Select Your Vehicle
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:text-destructive hover:bg-destructive/10 hover:border-destructive text-xs gap-1.5 shrink-0">
                      <RefreshCw className="w-3 h-3" /> Start over
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Start a new booking?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will clear all your booking details across all steps. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleClearForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                        Clear form
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
            <p className="text-muted-foreground text-base">
              Choose from our curated fleet of premium rentals.
            </p>
            {formData.pickupDate && formData.dropoffDate && <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarIcon className="w-4 h-4" />
              <span>
                {format(parseDateString(formData.pickupDate), "MMM dd")} → {format(parseDateString(formData.dropoffDate), "MMM dd")}
              </span>
              <span>•</span>
              <span>{formData.pickupLocation.split(',')[0] || 'Selected location'}</span>
              <span>•</span>
              <span>{calculateRentalDuration()?.formatted || '0 days'}</span>
            </div>}
          </div>

          {/* Toolbar */}
          <Card className="p-4 bg-card/90 backdrop-blur-sm border-primary/15 sticky top-20 z-30 shadow-lg">
            <div className="flex flex-col gap-4">
              {/* Top Row: Search, Sort, View Toggle */}
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input value={searchTerm} onChange={e => handleSearchChange(e.target.value)} placeholder="Search brand, model, or color…" className="pl-10 h-10 bg-background focus-visible:ring-primary" aria-label="Search vehicles" />
                </div>

                {/* Sort */}
                <Select value={sortBy} onValueChange={value => {
                  setSortBy(value);
                  if ((window as any).gtag) {
                    (window as any).gtag('event', 'fleet_sort_changed', {
                      sortKey: value
                    });
                  }
                }}>
                  <SelectTrigger className="w-full sm:w-[200px] h-10 focus-visible:ring-primary">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-primary/20">
                    <SelectItem value="recommended">Recommended</SelectItem>
                    <SelectItem value="price_low">Price: Low → High</SelectItem>
                    <SelectItem value="price_high">Price: High → Low</SelectItem>
                  </SelectContent>
                </Select>

                {/* More Filters */}
                <Popover open={showFilters} onOpenChange={setShowFilters}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="h-10 gap-2 border-primary/30 hover:bg-primary/10">
                      <SlidersHorizontal className="w-4 h-4" />
                      Filters
                      {(filters.transmission.length > 0 || filters.fuel.length > 0) && <Badge className="ml-1 h-5 w-5 rounded-full p-0 bg-primary text-primary-foreground">
                        {filters.transmission.length + filters.fuel.length}
                      </Badge>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 bg-card border-primary/20 p-4" align="end">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold">Filters</h4>
                        <Button variant="ghost" size="sm" onClick={resetPriceFilters}>
                          Reset
                        </Button>
                      </div>

                      {/* Transmission - Hidden for portal (no transmission data in portal DB) */}
                      {/* <div className="space-y-2">
                          <Label className="text-sm font-medium">Transmission</Label>
                          <div className="flex flex-col gap-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <Checkbox checked={filters.transmission.includes("automatic")} onCheckedChange={checked => {
                              setFilters(prev => ({
                                ...prev,
                                transmission: checked ? [...prev.transmission, "automatic"] : prev.transmission.filter(t => t !== "automatic")
                              }));
                            }} />
                              <span className="text-sm">Automatic</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <Checkbox checked={filters.transmission.includes("manual")} onCheckedChange={checked => {
                              setFilters(prev => ({
                                ...prev,
                                transmission: checked ? [...prev.transmission, "manual"] : prev.transmission.filter(t => t !== "manual")
                              }));
                            }} />
                              <span className="text-sm">Manual</span>
                            </label>
                          </div>
                        </div> */}

                      {/* Seats - Hidden for portal (no capacity data in portal DB) */}
                      {/* <div className="space-y-2">
                          <Label className="text-sm font-medium">Seats: {filters.seats[0]} - {filters.seats[1]}+</Label>
                          <Slider value={filters.seats} onValueChange={value => setFilters(prev => ({
                          ...prev,
                          seats: value as [number, number]
                        }))} min={2} max={7} step={1} className="py-2" />
                        </div> */}

                      {/* Price Filter Mode */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Filter By Price</Label>
                        <div className="flex gap-1 p-1 bg-muted/50 rounded-lg">
                          <button
                            type="button"
                            onClick={() => handlePriceFilterModeChange("daily")}
                            className={cn(
                              "flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                              priceFilterMode === "daily"
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                          >
                            Daily
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePriceFilterModeChange("weekly")}
                            className={cn(
                              "flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                              priceFilterMode === "weekly"
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                          >
                            Weekly
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePriceFilterModeChange("monthly")}
                            className={cn(
                              "flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                              priceFilterMode === "monthly"
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                          >
                            Monthly
                          </button>
                        </div>
                      </div>

                      {/* Price Range */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">
                          Price Range: {formatCurrency(filters.priceRange[0], currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} - {formatCurrency(filters.priceRange[1], currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                          <span className="text-xs text-muted-foreground ml-1">
                            / {priceFilterMode === "daily" ? "day" : priceFilterMode === "weekly" ? "week" : "month"}
                          </span>
                        </Label>
                        <div className="flex justify-between text-xs text-muted-foreground mb-1">
                          <span>Budget</span>
                          <span>Premium</span>
                        </div>
                        <Slider value={filters.priceRange} onValueChange={value => setFilters(prev => ({
                          ...prev,
                          priceRange: value as [number, number]
                        }))} min={originalPriceRange[0]} max={originalPriceRange[1]} step={10} className="py-2" />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                {/* View Toggle */}
                <div className="flex gap-1 border border-primary/30 rounded-md p-1">
                  <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", viewMode === "grid" && "bg-primary/20 text-primary")} onClick={() => handleViewModeChange("grid")} aria-label="Grid view">
                    <Grid3x3 className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="sm" className={cn("h-8 w-8 p-0", viewMode === "list" && "bg-primary/20 text-primary")} onClick={() => handleViewModeChange("list")} aria-label="List view">
                    <List className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Category Chips - Hidden for portal (no categories in portal DB) */}
              {/* <div className="flex flex-wrap gap-2">
                  {["Ultra Luxury", "Executive", "Luxury SUV", "Sport Coupe", "Convertible", "Group Transport"].map(category => <Button key={category} variant="outline" size="sm" className={cn("h-8 rounded-full border-primary/30 transition-colors", selectedCategories.includes(category) ? "bg-primary text-primary-foreground border-primary hover:bg-primary/90" : "hover:bg-primary/10 hover:border-primary/50")} onClick={() => toggleCategory(category)} aria-pressed={selectedCategories.includes(category)}>
                      {category}
                    </Button>)}
                </div> */}

              {/* Active Filters */}
              {hasActiveFilters && <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50">
                <span className="text-xs text-muted-foreground">Active filters:</span>
                {searchTerm && <Badge variant="secondary" className="gap-1">
                  Search: {searchTerm}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => setSearchTerm("")} />
                </Badge>}
                {selectedCategories.map(cat => <Badge key={cat} variant="secondary" className="gap-1">
                  {cat}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => toggleCategory(cat)} />
                </Badge>)}
                {sortBy !== "recommended" && <Badge variant="secondary" className="gap-1">
                  {getSortLabel(sortBy)}
                  <X className="w-3 h-3 cursor-pointer" onClick={() => setSortBy("recommended")} />
                </Badge>}
                <Button variant="ghost" size="sm" className="h-6 text-xs text-primary hover:text-primary/80" onClick={clearAllFilters}>
                  Clear all
                </Button>
              </div>}
            </div>
          </Card>

          {errors.vehicleId && <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
            <p className="text-sm text-destructive">{errors.vehicleId}</p>
          </div>}

          <div className="grid lg:grid-cols-4 gap-6">
            {/* Vehicle Grid/List - Independent scrollable container */}
            <div className="lg:col-span-3">
              {filteredVehicles.length === 0 ? <Card className="p-12 text-center bg-card/50">
                <Car className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-40" />
                <p className="text-lg font-medium text-foreground mb-2">No vehicles match your filters</p>
                <p className="text-sm text-muted-foreground mb-4">
                  Try adjusting your dates or categories — or send us an inquiry from the top navigation.
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <Button variant="outline" onClick={clearAllFilters} className="border-primary/30">
                    Clear Filters
                  </Button>
                </div>
              </Card> : <div className="max-h-[70vh] overflow-y-auto pr-2 vehicle-list-scroll" style={{ scrollbarGutter: 'stable' }}>
                <div className={cn("grid gap-6", viewMode === "grid" ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1")}>
                  {filteredVehicles.map(vehicle => {
                    const badge = getVehicleBadge(vehicle);
                    const vehicleName = vehicleDisplayName(vehicle, tenant);
                    const isRollsRoyce = (vehicle.make || '').toLowerCase().includes("rolls") || (vehicle.model || '').toLowerCase().includes("phantom");
                    const isSelected = formData.vehicleId === vehicle.id;
                    const { estimation, avgDailyRate, avgDailyOn, displayPrice, originalPrice, hasDiscount, promoErrorMsg } = getVehicleCardPricing(vehicle);

                    if (viewMode === "list") {
                      // List View Card
                      return <Card key={vehicle.id} className={cn("group transition-all duration-300 overflow-hidden border-2 relative",
                        "cursor-pointer hover:shadow-2xl",
                        isSelected ? "border-primary bg-primary/5 shadow-glow" : "border-border/30 hover:border-primary/40")} onClick={() => {
                          setFormData({
                            ...formData,
                            vehicleId: vehicle.id
                          });
                          if (errors.vehicleId) {
                            setErrors({
                              ...errors,
                              vehicleId: ""
                            });
                          }
                          if ((window as any).gtag) {
                            (window as any).gtag('event', 'vehicle_card_viewed', {
                              vehicle_id: vehicle.id
                            });
                          }
                        }}>
                        <div className="flex flex-col sm:flex-row">
                          {/* Image with Carousel */}
                          <div className="relative w-full sm:w-64 aspect-video sm:aspect-square overflow-hidden bg-gradient-to-br from-muted/30 to-muted/5">
                            {vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0 ? (
                              <>
                                <img
                                  src={optimizedImageUrl(customerPhotoUrl(vehicle.vehicle_photos[getVehicleImageIndex(vehicle.id)], tenant) || customerPhotoUrl(vehicle.vehicle_photos[0], tenant) || '', { width: 800, quality: 65, resize: "cover" })}
                                  alt={vehicleName}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                                {/* Carousel Navigation - only show if more than 1 image */}
                                {vehicle.vehicle_photos.length > 1 && (
                                  <>
                                    <button
                                      onClick={(e) => prevVehicleImage(e, vehicle.id, vehicle.vehicle_photos!.length)}
                                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center text-white transition-colors z-10"
                                    >
                                      <ChevronLeft className="w-5 h-5" />
                                    </button>
                                    <button
                                      onClick={(e) => nextVehicleImage(e, vehicle.id, vehicle.vehicle_photos!.length)}
                                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center text-white transition-colors z-10"
                                    >
                                      <ChevronRight className="w-5 h-5" />
                                    </button>
                                    {/* Dots indicator */}
                                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                                      {vehicle.vehicle_photos.map((_, idx) => (
                                        <div
                                          key={idx}
                                          className={cn(
                                            "w-2 h-2 rounded-full transition-colors",
                                            idx === getVehicleImageIndex(vehicle.id) ? "bg-white" : "bg-white/50"
                                          )}
                                        />
                                      ))}
                                    </div>
                                  </>
                                )}
                              </>
                            ) : vehicle.photo_url ? (
                              <img
                                src={optimizedImageUrl(vehicle.photo_url, { width: 800, quality: 65, resize: "cover" })}
                                alt={vehicleName}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : null}
                            <div className={`${(vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0) || vehicle.photo_url ? 'hidden' : 'flex'} items-center justify-center h-full w-full absolute inset-0`}>
                              <Car className="w-16 h-16 opacity-20 text-muted-foreground" />
                            </div>

                            {/* Expand button - open full-screen photo gallery */}
                            {((vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0) || vehicle.photo_url) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLightboxIndex(getVehicleImageIndex(vehicle.id));
                                  setLightboxVehicleId(vehicle.id);
                                }}
                                className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/75 z-20"
                                aria-label="View larger photos"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                                <span>View photos</span>
                              </button>
                            )}

                            {/* Registration Chip - hide when selected, show tick instead */}
                            {!isSelected && displayRegistration(vehicle, tenant) ? (
                              <div className="absolute top-3 right-3 px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded-full z-20">
                                {displayRegistration(vehicle, tenant)}
                              </div>
                            ) : isSelected ? (
                              <div className="absolute top-3 right-3 w-8 h-8 bg-primary rounded-full flex items-center justify-center shadow-lg z-20">
                                <Check className="w-5 h-5 text-black" />
                              </div>
                            ) : null}

                          </div>

                          {/* Content */}
                          <div className="flex-1 p-6 flex flex-col justify-between">
                            <div className="space-y-3">
                              {/* Title */}
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <h4 className="font-display text-2xl font-semibold text-foreground flex items-center gap-2">
                                    {vehicleName}
                                    {isRollsRoyce && <Crown className="w-5 h-5 text-primary" />}
                                  </h4>
                                  {vehicle.colour && <p className="text-xs text-muted-foreground mt-1">{vehicle.colour}</p>}
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                                    <Gauge className="h-3 w-3" />
                                    <span>{getVehicleMileageDisplay(vehicle)}</span>
                                  </div>
                                  {(() => {
                                    if (vehicle.unlimited_mileage_available !== true) return null;
                                    const prices = [
                                      vehicle.unlimited_mileage_price_daily,
                                      vehicle.unlimited_mileage_price_weekly,
                                      vehicle.unlimited_mileage_price_monthly,
                                    ]
                                      .map((p) => (p == null ? null : Number(p)))
                                      .filter((n): n is number => Number.isFinite(n) && (n as number) > 0);
                                    if (!prices.length) return null;
                                    const min = Math.min(...prices);
                                    return (
                                      <p className="text-[11px] text-accent/80 mt-1">
                                        Unlimited mileage upgrade available · from {formatCurrency(min, currencyCode)}
                                      </p>
                                    );
                                  })()}
                                </div>
                                {isSelected && <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center">
                                  <Check className="w-4 h-4 text-black" />
                                </div>}
                              </div>

                              {/* Description */}
                              {vehicle.description && (
                                <div className="space-y-1">
                                  <p className="text-sm text-muted-foreground leading-relaxed">
                                    {getDisplayDescription(vehicle)}
                                  </p>
                                  {vehicle.description.length > MAX_DESCRIPTION_LENGTH && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleDescription(vehicle.id);
                                      }}
                                      className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                                    >
                                      {expandedDescriptions.has(vehicle.id) ? 'Show less' : 'Show more'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Pricing & CTA */}
                            {(() => {
                              const priceDisplay = getDynamicPriceDisplay(vehicle);
                              return (
                                <div className="flex items-end justify-between gap-4 mt-4">
                                  <div className="space-y-1">
                                    <div className="flex items-baseline gap-2">
                                      {hasDiscount ? (
                                        <>
                                          <span className="text-base text-muted-foreground line-through">{formatCurrency(Number(originalPrice), currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                          <span className="text-3xl font-bold text-green-600">{formatCurrency(Number(displayPrice), currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                        </>
                                      ) : (
                                        <span className="text-3xl font-bold text-primary">{formatCurrency(avgDailyOn ? avgDailyRate : priceDisplay.price, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                      )}
                                      {/* Show the "/ month" tier label only on the per-period RATE.
                                          When a discount is applied the number is the trip TOTAL, so the
                                          period label would misread as "$2700 / month" — drop it there. */}
                                      <span className="text-sm text-muted-foreground">{!hasDiscount ? `${avgDailyOn ? '/ day' : priceDisplay.label} *` : '*'}</span>
                                    </div>
                                    {promoErrorMsg && <p className="text-xs text-destructive">{promoErrorMsg}</p>}
                                    {priceDisplay.secondaryPrices.length > 0 && (
                                      <p className="text-xs text-muted-foreground">
                                        {priceDisplay.secondaryPrices.join(' • ')}
                                      </p>
                                    )}
                                    <p className="text-[11px] text-muted-foreground">* + taxes and fees</p>
                                  </div>


                                  <Button
                                    className={cn("w-40 h-11 font-medium transition-colors",
                                      isSelected ? "bg-primary text-primary-foreground hover:bg-primary/90" :
                                        "bg-background border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground")}
                                    onClick={e => {
                                      e.stopPropagation();
                                      // Toggle: if already selected, deselect; otherwise select
                                      setFormData({
                                        ...formData,
                                        vehicleId: isSelected ? '' : vehicle.id
                                      });
                                      if ((window as any).gtag && !isSelected) {
                                        (window as any).gtag('event', 'vehicle_selected', {
                                          vehicle_id: vehicle.id,
                                          est_total: estimation?.total || 0
                                        });
                                      }
                                    }}>
                                    {isSelected ? "Selected" : "Select"}
                                  </Button>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </Card>;
                    }

                    // Grid View Card (existing design)
                    return <Card key={vehicle.id} className={cn("group transition-all duration-300 overflow-hidden border-2 relative flex flex-col h-full",
                      "cursor-pointer hover:shadow-2xl hover:scale-[1.02]",
                      isSelected ? "border-primary bg-primary/5 shadow-glow" : "border-border/30 hover:border-primary/40",
                      isRollsRoyce && "shadow-glow")} onClick={() => {
                        setFormData({
                          ...formData,
                          vehicleId: vehicle.id
                        });
                        if (errors.vehicleId) {
                          setErrors({
                            ...errors,
                            vehicleId: ""
                          });
                        }
                        if ((window as any).gtag) {
                          (window as any).gtag('event', 'vehicle_card_viewed', {
                            vehicle_id: vehicle.id
                          });
                        }
                      }}>
                      {/* Registration Chip - hide when selected, show tick instead */}
                      {!isSelected && displayRegistration(vehicle, tenant) && (
                        <div className="absolute top-3 right-3 z-10 px-3 py-1 bg-primary text-primary-foreground text-xs font-semibold rounded-full">
                          {displayRegistration(vehicle, tenant)}
                        </div>
                      )}

                      {/* Selected Tick Icon */}
                      {isSelected && <div className="absolute top-3 right-3 z-20 w-8 h-8 bg-primary rounded-full flex items-center justify-center shadow-lg">
                        <Check className="w-5 h-5 text-black" />
                      </div>}

                      {/* Image Block with Carousel */}
                      <div className={cn("relative aspect-video overflow-hidden bg-gradient-to-br", isRollsRoyce ? "from-primary/10 to-primary/20" : "from-muted/30 to-muted/5")}>
                        {vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0 ? (
                          <>
                            <img
                              src={customerPhotoUrl(vehicle.vehicle_photos[getVehicleImageIndex(vehicle.id)], tenant) || customerPhotoUrl(vehicle.vehicle_photos[0], tenant) || ''}
                              alt={vehicleName}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            {/* Carousel Navigation - only show if more than 1 image */}
                            {vehicle.vehicle_photos.length > 1 && (
                              <>
                                <button
                                  onClick={(e) => prevVehicleImage(e, vehicle.id, vehicle.vehicle_photos!.length)}
                                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center text-white transition-colors z-10"
                                >
                                  <ChevronLeft className="w-5 h-5" />
                                </button>
                                <button
                                  onClick={(e) => nextVehicleImage(e, vehicle.id, vehicle.vehicle_photos!.length)}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center text-white transition-colors z-10"
                                >
                                  <ChevronRight className="w-5 h-5" />
                                </button>
                                {/* Dots indicator */}
                                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                                  {vehicle.vehicle_photos.map((_, idx) => (
                                    <div
                                      key={idx}
                                      className={cn(
                                        "w-2 h-2 rounded-full transition-colors",
                                        idx === getVehicleImageIndex(vehicle.id) ? "bg-white" : "bg-white/50"
                                      )}
                                    />
                                  ))}
                                </div>
                              </>
                            )}
                          </>
                        ) : vehicle.photo_url ? (
                          <img
                            src={optimizedImageUrl(vehicle.photo_url, { width: 800, quality: 65, resize: "cover" })}
                            alt={vehicleName}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : null}
                        <div className={`${(vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0) || vehicle.photo_url ? 'hidden' : 'flex'} flex-col items-center justify-center h-full w-full absolute inset-0`}>
                          <Car className={cn("w-16 h-16 mb-2 opacity-20", isRollsRoyce ? "text-primary" : "text-muted-foreground")} />
                        </div>

                        {/* Expand button - open full-screen photo gallery */}
                        {((vehicle.vehicle_photos && vehicle.vehicle_photos.length > 0) || vehicle.photo_url) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxIndex(getVehicleImageIndex(vehicle.id));
                              setLightboxVehicleId(vehicle.id);
                            }}
                            className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/75 z-20"
                            aria-label="View larger photos"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>View photos</span>
                          </button>
                        )}

                      </div>

                      {/* Content */}
                      <div className="p-6 flex-1 flex flex-col">
                        {/* Card info section with spacing */}
                        <div className="space-y-4 mb-4">
                          {/* Title */}
                          <div>
                            <h4 className="font-display text-xl font-semibold text-foreground mb-1 flex items-center gap-2">
                              {vehicleName}
                              {isRollsRoyce && <Crown className="w-5 h-5 text-primary" />}
                            </h4>
                            {vehicle.colour && <p className="text-xs text-muted-foreground">{vehicle.colour}</p>}
                          </div>

                          {/* Description */}
                          {vehicle.description && (
                            <div className="space-y-1">
                              <p className="text-sm text-muted-foreground leading-relaxed">
                                {getDisplayDescription(vehicle)}
                              </p>
                              {vehicle.description.length > MAX_DESCRIPTION_LENGTH && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleDescription(vehicle.id);
                                  }}
                                  className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                                >
                                  {expandedDescriptions.has(vehicle.id) ? 'Show less' : 'Show more'}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Spec Bar */}
                          <div className="flex items-center gap-4 text-xs text-muted-foreground pb-3 border-b border-border/50">
                            <span className="flex items-center gap-1" title="Mileage Allowance">
                              <Gauge className="h-3 w-3" />
                              {getVehicleMileageDisplay(vehicle)}
                            </span>
                          </div>

                          {/* Price Section */}
                          {(() => {
                            const priceDisplay = getDynamicPriceDisplay(vehicle);
                            return (
                              <div className="space-y-1">
                                <div className="flex items-baseline justify-between">
                                  {hasDiscount ? (
                                    <div className="flex flex-col items-end w-full">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground line-through">{formatCurrency(Number(originalPrice), currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                        <span className="text-2xl font-bold text-green-600">{formatCurrency(Number(displayPrice), currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-2xl font-bold text-primary">
                                      {formatCurrency(avgDailyOn ? avgDailyRate : priceDisplay.price, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                    </span>
                                  )}
                                  <span className="text-sm text-muted-foreground">{!hasDiscount ? `${avgDailyOn ? '/ day' : priceDisplay.label} *` : '*'}</span>
                                </div>
                                {promoErrorMsg && <p className="text-xs text-destructive text-right">{promoErrorMsg}</p>}
                                {priceDisplay.secondaryPrices.length > 0 && (
                                  <p className="text-xs text-muted-foreground">
                                    {priceDisplay.secondaryPrices.join(' • ')}
                                  </p>
                                )}
                                <p className="text-[11px] text-muted-foreground">* + taxes and fees</p>
                              </div>
                            );
                          })()}
                        </div>

                        {/* CTA - pushed to bottom with mt-auto */}
                        <Button
                          className={cn("w-full h-11 font-medium transition-colors mt-auto",
                              isSelected ? "bg-primary text-primary-foreground hover:bg-primary/90" :
                                "bg-background border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground")}
                          onClick={e => {
                            e.stopPropagation();
                            // Toggle: if already selected, deselect; otherwise select
                            setFormData({
                              ...formData,
                              vehicleId: isSelected ? '' : vehicle.id
                            });
                            if ((window as any).gtag && !isSelected) {
                              (window as any).gtag('event', 'vehicle_selected', {
                                vehicle_id: vehicle.id,
                                est_total: estimation?.total || 0
                              });
                            }
                          }}>
                          {isSelected ? "Selected" : "Select"}
                        </Button>
                      </div>
                    </Card>;
                  })}
                </div>
              </div>}
            </div>
            {/* Sidebar Summary (Desktop Only) */}
            <div className="hidden lg:block">
              <Card className="sticky top-24 p-6 bg-card border-primary/20 space-y-4 max-h-[calc(100vh-7rem)] overflow-y-auto">
                <h4 className="font-display text-xl font-semibold">Your Trip</h4>

                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Pickup</p>
                    <p className="font-medium">{formData.pickupDate ? format(parseDateString(formData.pickupDate), "MMM dd, yyyy") : "—"}</p>
                    <p className="text-muted-foreground text-xs">{formatTimeWithPeriod(formData.pickupTime)}</p>
                  </div>

                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Return</p>
                    <p className="font-medium">{formData.dropoffDate ? format(parseDateString(formData.dropoffDate), "MMM dd, yyyy") : "—"}</p>
                    <p className="text-muted-foreground text-xs">{formatTimeWithPeriod(formData.dropoffTime)}</p>
                  </div>

                  <div className="pt-3 border-t border-border/50">
                    <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Duration</p>
                    <p className="font-semibold text-lg">{calculateRentalDuration()?.formatted || "—"}</p>
                  </div>

                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Pickup Location</p>
                    <p className="font-medium text-xs">{formData.pickupLocation.split(',').slice(0, 2).join(',') || "—"}</p>
                    {formData.pickupDeliveryFee > 0 && (
                      <p className="text-xs text-amber-500">+{formatCurrency(formData.pickupDeliveryFee, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} delivery</p>
                    )}
                  </div>

                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Return Location</p>
                    <p className="font-medium text-xs">{formData.dropoffLocation.split(',').slice(0, 2).join(',') || "—"}</p>
                    {formData.returnDeliveryFee > 0 && (
                      <p className="text-xs text-amber-500">+{formatCurrency(formData.returnDeliveryFee, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} collection</p>
                    )}
                  </div>
                </div>

                {selectedVehicle && estimatedBooking && formData.pickupLocation && <div className="pt-4 border-t border-border/50 space-y-3">
                  {/* Selected Vehicle */}
                  <div className="flex gap-3">
                    <div className="w-16 h-16 rounded-md overflow-hidden bg-muted flex-shrink-0 relative">
                      {customerPhotoUrl(selectedVehicle.vehicle_photos?.[0], tenant) || selectedVehicle.photo_url ? (
                        <img
                          src={customerPhotoUrl(selectedVehicle.vehicle_photos?.[0], tenant) || selectedVehicle.photo_url || ''}
                          alt={vehicleDisplayName(selectedVehicle, tenant)}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                            if (fallback) fallback.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <div className={`${customerPhotoUrl(selectedVehicle.vehicle_photos?.[0], tenant) || selectedVehicle.photo_url ? 'hidden' : 'flex'} w-full h-full items-center justify-center absolute inset-0`}>
                        <Car className="w-6 h-6 text-muted-foreground opacity-30" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-2">
                        <p className="font-semibold text-sm truncate flex-1 min-w-0">
                          {vehicleDisplayName(selectedVehicle, tenant)}
                        </p>
                        {/* Wrong car? Take it off here and pick another from the list,
                            without starting the booking over. */}
                        <button
                          type="button"
                          data-testid="remove-selected-vehicle"
                          aria-label={`Remove ${vehicleDisplayName(selectedVehicle, tenant)}`}
                          title="Remove this car"
                          onClick={() => setFormData({ ...formData, vehicleId: '' })}
                          className="-mr-1 -mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">{estimatedBooking.days} days</p>
                      {(() => {
                        let displayPrice = estimatedBooking.total;
                        let originalPrice = displayPrice;
                        let hasDiscount = false;

                        if (promoDetails) {
                          if (promoDetails.type === 'fixed_amount') {
                            if (displayPrice > promoDetails.value) {
                              displayPrice = displayPrice - promoDetails.value;
                              hasDiscount = true;
                            }
                          } else if (promoDetails.type === 'percentage') {
                            const discount = (displayPrice * promoDetails.value) / 100;
                            displayPrice = displayPrice - discount;
                            hasDiscount = true;
                          }
                        }

                        return hasDiscount ? (
                          <div className="mt-1 flex items-baseline gap-2">
                            <span className="text-xs text-muted-foreground line-through">{formatCurrency(originalPrice, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                            <span className="text-lg font-bold text-green-600">
                              {formatCurrency(displayPrice, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                            </span>
                          </div>
                        ) : (
                          <p className="text-lg font-bold text-primary mt-1">
                            {formatCurrency(estimatedBooking.total, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                          </p>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Delivery fees breakdown */}
                  {estimatedBooking.deliveryFees > 0 && (
                    <div className="text-xs space-y-1 pt-2 border-t border-border/30">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Vehicle rental</span>
                        <span>{formatCurrency(estimatedBooking.vehicleTotal, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                      </div>
                      {formData.pickupDeliveryFee > 0 && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Pickup delivery</span>
                          <span>+{formatCurrency(formData.pickupDeliveryFee, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                        </div>
                      )}
                      {formData.returnDeliveryFee > 0 && (
                        <div className="flex justify-between text-muted-foreground">
                          <span>Return collection</span>
                          <span>+{formatCurrency(formData.returnDeliveryFee, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mileage allowance */}
                  {(() => {
                    const days = estimatedBooking.days || 0;
                    if (days <= 0 || isUnlimitedMileage(selectedVehicle)) {
                      return (
                        <div className="text-xs pt-2 border-t border-border/30">
                          <div className="flex justify-between text-muted-foreground">
                            <span className="flex items-center gap-1"><Gauge className="h-3 w-3" /> Mileage</span>
                            <span>Unlimited</span>
                          </div>
                        </div>
                      );
                    }
                    const totalAllowance = calculateTotalMileageAllowance(selectedVehicle, days, tenant?.monthly_tier_days ?? 30);
                    if (totalAllowance === null) return null;
                    const unlimitedHint = getUnlimitedMileageOption(selectedVehicle as any, days, tenant?.monthly_tier_days ?? 30);
                    return (
                      <div className="text-xs space-y-1 pt-2 border-t border-border/30">
                        <div className="flex justify-between text-muted-foreground">
                          <span className="flex items-center gap-1"><Gauge className="h-3 w-3" /> Mileage allowance</span>
                          <span className="font-medium text-foreground">{formatDistance(totalAllowance, distanceUnit)}</span>
                        </div>
                        {selectedVehicle.excess_mileage_rate != null && selectedVehicle.excess_mileage_rate > 0 && (
                          <div className="flex justify-between text-muted-foreground">
                            <span>Excess rate</span>
                            <span>{formatCurrency(selectedVehicle.excess_mileage_rate, currencyCode, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/{getDistanceUnitShort(distanceUnit)}</span>
                          </div>
                        )}
                        {unlimitedHint.available && (
                          <p className="text-[11px] text-accent/80 leading-snug">
                            Unlimited mileage available at checkout · {formatCurrency(unlimitedHint.flatAmount, currencyCode, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} flat
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  <p className="text-xs text-muted-foreground">
                    Final total at checkout
                  </p>
                </div>}

                {(!selectedVehicle || !formData.pickupLocation) && <div className="pt-4 border-t border-border/50">
                  <p className="text-xs text-muted-foreground">
                    {!formData.pickupLocation
                      ? "Select a location to see pricing."
                      : "Select a vehicle to see total price."}
                  </p>
                </div>}

                <Button onClick={handleStep2Continue} disabled={!selectedVehicle} className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed" size="lg">
                  Next <ChevronRight className="ml-2 w-5 h-5" />
                </Button>
              </Card>
            </div>
          </div>


          {/* Phones have no summary column: the chosen car, with a way to take it off. */}
          {selectedVehicle && (
            <div className="lg:hidden mt-8 flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
              <Check className="h-4 w-4 flex-shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Your car</p>
                <p className="truncate text-sm font-semibold">{vehicleDisplayName(selectedVehicle, tenant)}</p>
              </div>
              <button
                type="button"
                data-testid="remove-selected-vehicle-mobile"
                aria-label={`Remove ${vehicleDisplayName(selectedVehicle, tenant)}`}
                onClick={() => setFormData({ ...formData, vehicleId: '' })}
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Mobile Action Bar */}
          <div className={cn("flex flex-col sm:flex-row gap-3 lg:hidden", selectedVehicle ? "mt-3" : "mt-8")}>
            <Button onClick={() => transitionToStep(1)} variant="outline" className="w-full sm:flex-1" size="lg">
              <ChevronLeft className="mr-2 w-5 h-5" /> Back
            </Button>
            <Button onClick={handleStep2Continue} disabled={!selectedVehicle} className="w-full sm:flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50" size="lg">
              Review & Pay <ChevronRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        </div>}

        {/* Step 3: Insurance Verification (skipped for insurance-exempt tenants) */}
        {currentStep === 3 && !skipInsurance && <div className={cn("space-y-8", isCustomSite && "cbp-bk-panel")}>
          {/* Header */}
          <div className="flex justify-end">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:text-destructive hover:bg-destructive/10 hover:border-destructive text-xs gap-1.5 shrink-0">
                  <RefreshCw className="w-3 h-3" /> Start over
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start a new booking?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will clear all your booking details across all steps. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Clear form
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <div className="text-center space-y-2 -mt-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <Shield className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-2xl md:text-3xl font-display font-bold text-foreground">
              Insurance Verification
            </h3>
            <p className="text-base text-muted-foreground max-w-2xl mx-auto">
              Protect your rental with insurance coverage. Choose from your existing policy or get instant coverage through our partner.
            </p>

            {/* Insurance Status Indicator */}
            {uploadedDocumentId && (
              <div className="flex items-center justify-center gap-2 mt-4">
                <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${scanningDocument ? 'bg-amber-500/10 border border-amber-500/30' : 'bg-primary/10 border border-primary/30'}`}>
                  {scanningDocument ? (
                    <>
                      <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                      <span className="text-sm font-medium text-amber-600">Verifying insurance...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm font-medium text-primary">Insurance document uploaded</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Insurance Question */}
          {hasInsurance === null && (
            <div className="max-w-4xl mx-auto">
              <Card className="overflow-hidden border-2 border-border/50 hover:border-primary/30 transition-all">
                <div className="p-8 md:p-12">
                  <h4 className="text-xl md:text-2xl font-semibold text-center mb-8">
                    Do you have existing insurance coverage?
                  </h4>

                  <div className="grid md:grid-cols-2 gap-6">
                    {/* YES Option */}
                    <Card
                      className="group relative overflow-hidden border-2 border-border hover:border-primary hover:shadow-lg transition-all bg-gradient-to-br from-primary/5 to-transparent h-full"
                    >
                      <div className="p-8 text-center flex flex-col h-full">
                        <div className="space-y-4 flex-1 flex flex-col">
                          <div className="flex justify-center items-center h-16">
                            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10">
                              <CheckCircle className="w-8 h-8 text-primary" />
                            </div>
                          </div>
                          <div>
                            <h5 className="text-lg font-semibold mb-2">Yes, I Have Insurance</h5>
                            <p className="text-sm text-muted-foreground">
                              {isAuthenticated && existingInsuranceDocuments.length > 0
                                ? "Select from your existing documents or upload a new one"
                                : "Upload your current insurance certificate and we'll verify it instantly"}
                            </p>
                          </div>

                          {/* Show dropdown for logged-in users with existing documents */}
                          {isAuthenticated && existingInsuranceDocuments.length > 0 && (
                            <div className="space-y-3">
                              <Select
                                value={selectedExistingDocument || ""}
                                onValueChange={(value) => {
                                  setSelectedExistingDocument(value);
                                }}
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Select existing insurance" />
                                </SelectTrigger>
                                <SelectContent>
                                  {existingInsuranceDocuments.map((doc) => (
                                    <SelectItem key={doc.id} value={doc.id}>
                                      {doc.insurance_provider || doc.document_name}
                                      {doc.policy_number && ` - ${doc.policy_number}`}
                                      {doc.end_date && ` (Expires: ${parseDateOnly(doc.end_date).toLocaleDateString('en-US')})`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Button
                                className="w-full bg-primary hover:bg-primary/90"
                                size="lg"
                                disabled={!selectedExistingDocument}
                                onClick={() => {
                                  if (selectedExistingDocument) {
                                    setUploadedDocumentId(selectedExistingDocument);
                                    setHasInsurance(true);
                                    // Skip the upload success screen — existing docs are already verified
                                    transitionToStep(4);
                                  }
                                }}
                              >
                                <CheckCircle className="mr-2 h-5 w-5" />
                                Use Selected Document
                              </Button>
                              <div className="relative">
                                <div className="absolute inset-0 flex items-center">
                                  <span className="w-full border-t" />
                                </div>
                                <div className="relative flex justify-center text-xs uppercase">
                                  <span className="bg-card px-2 text-muted-foreground">or</span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-4 pt-4 mt-auto">
                          <Button
                            className="w-full bg-primary hover:bg-primary/90"
                            size="lg"
                            onClick={() => {
                              setHasInsurance(true);
                              setShowUploadDialog(true);
                            }}
                          >
                            <Upload className="mr-2 h-5 w-5" />
                            Upload New Certificate
                          </Button>
                          <div className="pt-4 border-t border-border/50">
                            <p className="text-xs text-muted-foreground">
                              Instant AI verification<br />
                              Accepted formats: PDF, JPG, PNG<br />
                              Max file size: 10MB
                            </p>
                          </div>
                        </div>
                      </div>
                    </Card>

                    {/* NO Option */}
                    {!bonzahSellable ? (
                      /* Bonzah cannot issue real cover for this tenant (test mode),
                         so no purchase is offered — the customer simply continues. */
                      <Card
                        className="group relative overflow-hidden border-2 border-border hover:border-accent hover:shadow-lg transition-all bg-gradient-to-br from-accent/5 to-transparent h-full cursor-pointer"
                        onClick={() => setHasInsurance(false)}
                      >
                        <div className="p-8 text-center flex flex-col h-full">
                          <div className="space-y-4 flex-1 flex flex-col">
                            <div className="flex justify-center items-center h-16">
                              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/10">
                                <Shield className="w-8 h-8 text-accent" />
                              </div>
                            </div>
                            <div>
                              <h5 className="text-lg font-semibold mb-2">No, I Don't Have Insurance</h5>
                              <p className="text-sm text-muted-foreground">
                                Continue with your booking and our team will go through your
                                coverage options with you before pickup.
                              </p>
                            </div>
                          </div>
                          <div className="space-y-4 pt-4 mt-auto">
                            <Button className="w-full bg-accent hover:bg-accent/90" size="lg">
                              Continue Without Insurance
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ) : (
                    <Card
                      className={cn(
                        "group relative overflow-hidden border-2 transition-all bg-gradient-to-br from-accent/5 to-transparent h-full",
                        isBonzahEligibilityLoading || !isBonzahEligible
                          ? "border-border opacity-60 cursor-not-allowed"
                          : "border-border hover:border-accent hover:shadow-lg cursor-pointer"
                      )}
                      onClick={() => {
                        if (!isBonzahEligibilityLoading && isBonzahEligible) {
                          setHasInsurance(false);
                        }
                      }}
                    >
                      <div className="p-8 text-center flex flex-col h-full">
                        <div className="space-y-4 flex-1 flex flex-col">
                          <div className="flex justify-center items-center h-16">
                            <img src="/bonzah-logo.svg" alt="Bonzah" className="h-8 w-auto dark:hidden" />
                            <img src="/bonzah-logo-dark.svg" alt="Bonzah" className="h-8 w-auto hidden dark:block" />
                          </div>
                          <div>
                            <h5 className="text-lg font-semibold mb-2">No, I Need Insurance</h5>
                            {isBonzahEligibilityLoading ? (
                              <div className="flex items-center justify-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin text-[#CC004A]" />
                                <p className="text-sm text-muted-foreground">
                                  Checking vehicle eligibility...
                                </p>
                              </div>
                            ) : !isBonzahEligible ? (
                              <div className="space-y-3">
                                <div className="rounded-lg border border-[#CC004A]/30 bg-[#CC004A]/5 p-3 text-left">
                                  <div className="flex items-start gap-2">
                                    <AlertCircle className="w-4 h-4 text-[#CC004A] mt-0.5 flex-shrink-0" />
                                    <div className="space-y-1">
                                      <p className="text-xs font-medium text-[#CC004A]">Not covered by Bonzah</p>
                                      <p className="text-xs text-muted-foreground">
                                        <span className="font-medium">{eligibilityVehicle?.make} {eligibilityVehicle?.model}</span> is not eligible for Bonzah insurance coverage.
                                        {bonzahIneligibilityReason && <> {bonzahIneligibilityReason}</>}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                                <a
                                  href="https://bonzah.com/included-and-restricted-vehicle-types"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-[#CC004A]/70 hover:text-[#CC004A] underline"
                                >
                                  View Bonzah vehicle restrictions
                                </a>
                              </div>
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                Get instant coverage through our trusted partner Bonzah
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-4 pt-4 mt-auto">
                          <Button
                            className="w-full bg-accent hover:bg-accent/90"
                            size="lg"
                            disabled={isBonzahEligibilityLoading || !isBonzahEligible}
                          >
                            <Shield className="mr-2 h-5 w-5" />
                            Get Insurance Now
                          </Button>
                          {isBonzahEligible && !isBonzahEligibilityLoading && (
                            <div className="pt-4 border-t border-border/50">
                              <p className="text-xs text-muted-foreground">
                                Instant online quotes<br />
                                Affordable rates<br />
                                Quick 5-minute setup
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                    )}
                  </div>
                </div>
              </Card>

              {/* Back Button */}
              <div className="flex justify-center mt-6">
                <Button onClick={() => transitionToStep(2)} variant="outline" size="lg">
                  <ChevronLeft className="mr-2 w-5 h-5" /> Back to Vehicles
                </Button>
              </div>
            </div>
          )}

          {/* YES Path - Upload completed or scanning */}
          {hasInsurance === true && (
            <div className="max-w-3xl mx-auto space-y-6">
              {uploadedDocumentId ? (
                <Card className="overflow-hidden border-2 border-primary/30 bg-card">
                  <div className="p-8 space-y-6">
                    {/* Header with icon - centered */}
                    <div className="flex flex-col items-center text-center gap-4">
                      <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                        <FileCheck className="w-8 h-8 text-primary" />
                      </div>
                      <div>
                        <h4 className="text-xl font-semibold text-foreground mb-2">
                          Documents Uploaded Successfully!
                        </h4>
                        <p className="text-muted-foreground">
                          Our team is reviewing your insurance certificate now.
                        </p>
                      </div>
                    </div>

                    {/* Upload Complete Progress - Full width centered */}
                    <div className="bg-gradient-to-br from-primary/5 to-transparent rounded-lg p-6 border-2 border-primary/20">
                      <div className="flex flex-col items-center text-center space-y-6">
                        {/* Success Icon with animated background */}
                        <div className="relative">
                          <div className="absolute inset-0 bg-primary/10 rounded-full blur-2xl animate-pulse"></div>
                          <div className="relative">
                            <CheckCircle className="h-16 w-16 text-primary" />
                          </div>
                        </div>

                        <h3 className="text-2xl md:text-3xl font-bold text-primary">
                          Upload Complete!
                        </h3>

                        <p className="text-base md:text-lg text-muted-foreground max-w-lg">
                          Upload received — we'll review your insurance once you complete your booking.
                        </p>

                        {/* Progress Bar at 100% */}
                        <div className="w-full max-w-md space-y-3 pt-2">
                          <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
                            <div className="bg-primary h-full w-full transition-all duration-500"></div>
                          </div>
                          <p className="text-sm font-medium text-primary">
                            100% complete
                          </p>

                          {/* AI indicator - shows scanning state or completion */}
                          <div className="flex items-center justify-center gap-2 pt-2">
                            {scanningDocument ? (
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20">
                                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></div>
                                <span className="text-xs text-muted-foreground">AI verification in progress...</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20">
                                <CheckCircle className="w-3.5 h-3.5 text-primary" />
                                <span className="text-xs text-muted-foreground">Document uploaded successfully</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>
                </Card>
              ) : (
                <Card className="overflow-hidden border-2 border-border/50">
                  <div className="p-8 text-center space-y-6">
                    <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10">
                      <Upload className="w-10 h-10 text-primary" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-xl font-semibold">Upload Your Insurance Certificate</h4>
                      <p className="text-muted-foreground max-w-md mx-auto">
                        Please upload your current insurance certificate. Our AI will instantly verify the details.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                      <Button
                        onClick={() => setShowUploadDialog(true)}
                        size="lg"
                        className="bg-primary hover:bg-primary/90 px-8"
                      >
                        <Upload className="mr-2 h-5 w-5" />
                        Choose File to Upload
                      </Button>
                      <Button
                        onClick={() => setHasInsurance(null)}
                        variant="ghost"
                        size="lg"
                      >
                        Go Back
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-border/50">
                      <div className="text-center space-y-1">
                        <FileCheck className="w-5 h-5 mx-auto text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">PDF, JPG, PNG</p>
                      </div>
                      <div className="text-center space-y-1">
                        <Shield className="w-5 h-5 mx-auto text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">Max 10MB</p>
                      </div>
                      <div className="text-center space-y-1">
                        <CheckCircle className="w-5 h-5 mx-auto text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">AI Verified</p>
                      </div>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* NO Path - Bonzah Details Form then Coverage Selector */}
          {/* Bonzah not sellable: no purchase flow at all — just acknowledge and move on. */}
          {hasInsurance === false && !bonzahSellable && (
            <div className="max-w-3xl mx-auto space-y-6">
              <Card className="overflow-hidden border-2 border-border/50">
                <div className="p-8 md:p-10 text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/10">
                      <Shield className="w-8 h-8 text-accent" />
                    </div>
                  </div>
                  <h4 className="text-xl font-semibold">Continuing without insurance</h4>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    No problem — you can carry on with your booking. Our team will go through
                    your coverage options with you before you collect the vehicle.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                    <Button variant="outline" size="lg" onClick={() => setHasInsurance(null)}>
                      <ChevronLeft className="mr-2 w-5 h-5" /> Back
                    </Button>
                    <Button size="lg" onClick={handleStep3Continue}>
                      Continue to Details <ChevronRight className="ml-2 w-5 h-5" />
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {hasInsurance === false && bonzahSellable && !bonzahDetailsCompleted && (
            <BonzahDetailsForm
              initialValues={{
                addressStreet: formData.addressStreet,
                addressCity: formData.addressCity,
                addressState: formData.addressState,
                addressZip: formData.addressZip,
                licenseNumber: formData.licenseNumber,
                licenseState: formData.licenseState,
                driverDOB: formData.driverDOB,
              }}
              isAuthenticated={isAuthenticated}
              onSubmit={handleBonzahDetailsSubmit}
              onBack={() => setHasInsurance(null)}
            />
          )}

          {hasInsurance === false && bonzahSellable && bonzahDetailsCompleted && (
            <div className="max-w-4xl mx-auto space-y-6">
              {/* Edit Details link */}
              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setBonzahDetailsCompleted(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Edit Details
                </Button>
              </div>

              {(() => {
                // Bonzah policies can't start on the purchase day (Los Angeles
                // time) — clamp like the server does so we show what it will
                // actually sell, and gate windows with nothing left to insure.
                const d = formData.pickupDate;
                const e = formData.dropoffDate;
                const effectiveStart = d ? clampToBonzahStart(d) : null;
                const windowInsurable = !!(effectiveStart && e && e > effectiveStart);
                if (bonzahOriginalBlockedReason(d, formData.pickupTime, tenant?.timezone)) {
                  return (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs">
                      <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                      <span>
                        {bonzahRentalHasStarted(d, tenant?.timezone)
                          ? 'Bonzah insurance can be added before a rental starts or on the day it starts, but never after. Your pick-up date has passed, so please arrange coverage with the rental team.'
                          : `Bonzah insurance has to be bought at least ${BONZAH_MIN_MINUTES_BEFORE_PICKUP} minutes before pick-up, so the policy is in place before your rental starts. Please choose a later pick-up time, or arrange coverage with the rental team.`}
                      </span>
                    </div>
                  );
                }
                if (!windowInsurable) {
                  return (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs">
                      <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                      <span>
                        Bonzah insurance isn't available for these dates — cover can't start before
                        today (US Eastern time), which is on or after your return date. You can
                        adjust your dates, or continue and arrange coverage with the rental team.
                      </span>
                    </div>
                  );
                }
                const warnings: string[] = [];
                if (d && effectiveStart && d < effectiveStart) {
                  warnings.push(`Bonzah cannot backdate cover — coverage will begin ${new Date(effectiveStart + 'T00:00:00').toLocaleDateString('en-US')}, not ${new Date(d + 'T00:00:00').toLocaleDateString('en-US')}.`);
                }
                if (effectiveStart && e) {
                  const s = new Date(effectiveStart + 'T00:00:00');
                  const maxEnd = new Date(s);
                  maxEnd.setDate(maxEnd.getDate() + 30);
                  if (new Date(e + 'T00:00:00') > maxEnd) {
                    const totalDays = Math.ceil((new Date(e + 'T00:00:00').getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
                    const policyCount = Math.ceil(totalDays / 30);
                    warnings.push(`${policyCount} insurance policies will be created to cover your full rental (Bonzah max 30 days per policy).`);
                  }
                }
                return (
                  <>
                    {warnings.length > 0 && (
                      <div className="space-y-1.5">
                        {warnings.map((w, i) => (
                          <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs">
                            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <BonzahInsuranceSelector
                      tripStartDate={effectiveStart}
                      tripEndDate={e || null}
                      pickupState={formData.addressState || "FL"}
                      onCoverageChange={handleBonzahCoverageChange}
                      onSkipInsurance={handleBonzahSkipInsurance}
                      initialCoverage={bonzahCoverage}
                    />
                  </>
                );
              })()}

              {/* Navigation for Bonzah flow */}
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <Button
                  onClick={() => setBonzahDetailsCompleted(false)}
                  variant="outline"
                  className="w-full sm:flex-1"
                  size="lg"
                >
                  <ChevronLeft className="mr-2 w-5 h-5" /> Go Back
                </Button>
                <Button
                  onClick={handleStep3Continue}
                  className="w-full sm:flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-md hover:shadow-lg transition-all"
                  size="lg"
                >
                  Continue to Details <ChevronRight className="ml-2 w-5 h-5" />
                </Button>
              </div>
            </div>
          )}

          {/* Navigation - Only show for YES path (upload flow) when hasInsurance is true */}
          {hasInsurance === true && (
            <>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  onClick={() => transitionToStep(2)}
                  variant="outline"
                  className="w-full sm:flex-1"
                  size="lg"
                >
                  <ChevronLeft className="mr-2 w-5 h-5" /> Back to Vehicles
                </Button>
                <Button
                  onClick={handleStep3Continue}
                  disabled={!uploadedDocumentId}
                  className="w-full sm:flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                  size="lg"
                >
                  Continue to Details <ChevronRight className="ml-2 w-5 h-5" />
                </Button>
              </div>
              {/* Requirement notice */}
              {!uploadedDocumentId && (
                <p className="text-center text-sm text-muted-foreground">
                  <AlertCircle className="w-4 h-4 inline mr-1" />
                  Please upload your insurance certificate to continue
                </p>
              )}
            </>
          )}
        </div>}

        {/* Step 4: Customer Details */}
        {currentStep === 4 && <div className={cn("space-y-8", isCustomSite && "cbp-bk-panel")}>
          {/* Header with underline */}
          <div className="flex items-center justify-between pb-2 border-b-2 border-primary/30">
            <h3 className="text-2xl md:text-3xl font-display font-semibold text-foreground">
              Your Details
            </h3>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:text-destructive hover:bg-destructive/10 hover:border-destructive text-xs gap-1.5 shrink-0">
                  <RefreshCw className="w-3 h-3" /> Start over
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start a new booking?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will clear all your booking details across all steps. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Clear form
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {/* Authenticated User — Read-Only Details Card */}
          {isAuthenticated && isCustomerDataPopulated ? (
            <div className="space-y-8">
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-full bg-primary/10">
                      <UserCheck className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Welcome back, {customerUser?.customer?.name}!
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Your details from your account
                        {isCustomerAlreadyVerified && ' — ID verified'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isCustomerAlreadyVerified && (
                      <Badge variant="default" className="bg-green-500 hover:bg-green-500/90 text-white">
                        <CheckCircle className="w-3 h-3 mr-1" /> Verified
                      </Badge>
                    )}
                    <a
                      href="/portal/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button variant="outline" size="sm" className="gap-1.5">
                        Edit <ExternalLink className="w-3.5 h-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex items-center gap-3 bg-background/60 rounded-md px-3 py-2.5">
                    <User className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Name</p>
                      <p className="text-sm font-medium text-foreground truncate">{formData.customerName || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 bg-background/60 rounded-md px-3 py-2.5">
                    <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Email</p>
                      <p className="text-sm font-medium text-foreground truncate">{formData.customerEmail || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 bg-background/60 rounded-md px-3 py-2.5">
                    <PhoneIcon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Phone</p>
                      <p className="text-sm font-medium text-foreground truncate">
                        {(() => {
                          if (!formData.customerPhone) return '—';
                          const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
                          const match = sorted.find(c => formData.customerPhone.startsWith(c.code));
                          if (match) return `${match.flag} ${formData.customerPhone}`;
                          return formData.customerPhone;
                        })()}
                      </p>
                    </div>
                  </div>
                </div>

                {accountPhoneMissing && (
                  <div className="space-y-2 mt-4 md:max-w-md">
                    <Label htmlFor="customerPhone" className="font-medium">Phone Number *</Label>
                    <PhoneInput
                      id="customerPhone"
                      value={formData.customerPhone}
                      defaultCountry="US"
                      onChange={value => {
                        setFormData({
                          ...formData,
                          customerPhone: value
                        });
                        validateField('customerPhone', value);
                        savePhoneToProfile(value);
                      }}
                      error={!!errors.customerPhone}
                      className="h-12"
                    />
                    {errors.customerPhone
                      ? <p className="text-sm text-destructive">{errors.customerPhone}</p>
                      : <p className="text-xs text-muted-foreground">Your account has no phone number yet — it will be saved to your profile.</p>}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Guest User — Editable Form Fields */
            <div className="space-y-8">
              {/* Row 1: Customer Name & Email */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div className="space-y-2">
                  <Label htmlFor="customerName" className="font-medium">Full Name *</Label>
                  <Input
                    id="customerName"
                    value={formData.customerName}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData({
                        ...formData,
                        customerName: value
                      });
                      validateField('customerName', value);
                    }}
                    placeholder="Enter your full name"
                    className={cn(
                      "h-12 focus-visible:ring-primary",
                      verificationStatus === 'verified' && "bg-muted cursor-not-allowed"
                    )}
                    disabled={verificationStatus === 'verified'}
                  />
                  {verificationStatus === 'verified' && (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" /> Verified from ID document
                    </p>
                  )}
                  {errors.customerName && <p className="text-sm text-destructive">{errors.customerName}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="customerEmail" className="font-medium">Email Address *</Label>
                  <Input
                    id="customerEmail"
                    type="email"
                    value={formData.customerEmail}
                    onChange={e => {
                      const value = e.target.value;
                      setFormData({
                        ...formData,
                        customerEmail: value
                      });
                      validateField('customerEmail', value);
                    }}
                    placeholder="your@email.com"
                    className="h-12 focus-visible:ring-primary"
                  />
                  {errors.customerEmail && <p className="text-sm text-destructive">{errors.customerEmail}</p>}
                </div>
              </div>

              {/* Row 2: Customer Phone */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div className="space-y-2">
                  <Label htmlFor="customerPhone" className="font-medium">Phone Number *</Label>
                  <PhoneInput
                    id="customerPhone"
                    value={formData.customerPhone}
                    defaultCountry="US"
                    onChange={value => {
                      setFormData({
                        ...formData,
                        customerPhone: value
                      });
                      validateField('customerPhone', value);
                      savePhoneToProfile(value);
                    }}
                    error={!!errors.customerPhone}
                    className="h-12"
                  />
                  {errors.customerPhone && <p className="text-sm text-destructive">{errors.customerPhone}</p>}
                </div>
              </div>
            </div>
          )}

          {/* Form Fields (shared between authenticated & guest) */}
          <div className="space-y-8">

            {/* Gig Driver Checkbox — hidden when the tenant disables the gig driver option */}
            {tenant?.gig_driver_enabled !== false && (
            <div className="flex items-start gap-3 pt-2">
              <Checkbox
                id="isGigDriver"
                checked={isGigDriver}
                onCheckedChange={(checked) => {
                  const val = checked === true;
                  if (val) {
                    if (customerId && hasExistingGigImages) {
                      setIsGigDriver(true);
                    } else {
                      setIsGigDriver(true);
                      setShowGigDriverUpload(true);
                    }
                  } else {
                    setIsGigDriver(false);
                    clearPendingGigDriverFiles();
                  }
                }}
              />
              <div className="grid gap-1 leading-none">
                <Label htmlFor="isGigDriver" className="text-sm font-medium cursor-pointer flex items-center gap-2">
                  <Briefcase className="h-4 w-4" />
                  Are you a gig driver?
                </Label>
                <p className="text-xs text-muted-foreground">
                  Tick this if you drive for Uber, Bolt, Lyft, DoorDash, etc.
                </p>
                {isGigDriver && customerId && hasExistingGigImages && (
                  <p className="text-xs text-green-600">Your gig driver documents are on file.</p>
                )}
              </div>
            </div>
            )}

            <GigDriverUploadDialog
              open={showGigDriverUpload}
              onOpenChange={(open) => {
                setShowGigDriverUpload(open);
                if (!open && useBookingStore.getState().pendingGigDriverFiles.length === 0 && !(customerId && hasExistingGigImages)) {
                  setIsGigDriver(false);
                }
              }}
              onUploadComplete={() => {
                setShowGigDriverUpload(false);
              }}
            />

            {/* Address Information - Required for Bonzah Insurance */}
            {bonzahPremium > 0 && (
              <div className="border-t border-border/50 pt-6">
                <h4 className="text-base sm:text-lg font-semibold mb-4 flex items-center gap-2">
                  Address Information
                  <span className="text-xs font-normal text-muted-foreground">(Required for insurance)</span>
                </h4>

                {/* Street Address */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="addressStreet" className="font-medium">Street Address *</Label>
                    <Input
                      id="addressStreet"
                      value={formData.addressStreet}
                      onChange={e => setFormData({ ...formData, addressStreet: e.target.value })}
                      placeholder="123 Main Street"
                      className="h-12 focus-visible:ring-primary"
                    />
                  </div>

                  {/* City, State, Zip */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="addressCity" className="font-medium">City *</Label>
                      <Input
                        id="addressCity"
                        value={formData.addressCity}
                        onChange={e => setFormData({ ...formData, addressCity: e.target.value })}
                        placeholder="Miami"
                        className="h-12 focus-visible:ring-primary"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="addressState" className="font-medium">State *</Label>
                      <Select value={formData.addressState} onValueChange={value => setFormData({ ...formData, addressState: value })}>
                        <SelectTrigger id="addressState" className="h-12 focus-visible:ring-primary">
                          <SelectValue placeholder="Select state" />
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4}>
                          <SelectItem value="AL">Alabama</SelectItem>
                          <SelectItem value="AK">Alaska</SelectItem>
                          <SelectItem value="AZ">Arizona</SelectItem>
                          <SelectItem value="AR">Arkansas</SelectItem>
                          <SelectItem value="CA">California</SelectItem>
                          <SelectItem value="CO">Colorado</SelectItem>
                          <SelectItem value="CT">Connecticut</SelectItem>
                          <SelectItem value="DE">Delaware</SelectItem>
                          <SelectItem value="FL">Florida</SelectItem>
                          <SelectItem value="GA">Georgia</SelectItem>
                          <SelectItem value="HI">Hawaii</SelectItem>
                          <SelectItem value="ID">Idaho</SelectItem>
                          <SelectItem value="IL">Illinois</SelectItem>
                          <SelectItem value="IN">Indiana</SelectItem>
                          <SelectItem value="IA">Iowa</SelectItem>
                          <SelectItem value="KS">Kansas</SelectItem>
                          <SelectItem value="KY">Kentucky</SelectItem>
                          <SelectItem value="LA">Louisiana</SelectItem>
                          <SelectItem value="ME">Maine</SelectItem>
                          <SelectItem value="MD">Maryland</SelectItem>
                          <SelectItem value="MA">Massachusetts</SelectItem>
                          <SelectItem value="MI">Michigan</SelectItem>
                          <SelectItem value="MN">Minnesota</SelectItem>
                          <SelectItem value="MS">Mississippi</SelectItem>
                          <SelectItem value="MO">Missouri</SelectItem>
                          <SelectItem value="MT">Montana</SelectItem>
                          <SelectItem value="NE">Nebraska</SelectItem>
                          <SelectItem value="NV">Nevada</SelectItem>
                          <SelectItem value="NH">New Hampshire</SelectItem>
                          <SelectItem value="NJ">New Jersey</SelectItem>
                          <SelectItem value="NM">New Mexico</SelectItem>
                          <SelectItem value="NY">New York</SelectItem>
                          <SelectItem value="NC">North Carolina</SelectItem>
                          <SelectItem value="ND">North Dakota</SelectItem>
                          <SelectItem value="OH">Ohio</SelectItem>
                          <SelectItem value="OK">Oklahoma</SelectItem>
                          <SelectItem value="OR">Oregon</SelectItem>
                          <SelectItem value="PA">Pennsylvania</SelectItem>
                          <SelectItem value="RI">Rhode Island</SelectItem>
                          <SelectItem value="SC">South Carolina</SelectItem>
                          <SelectItem value="SD">South Dakota</SelectItem>
                          <SelectItem value="TN">Tennessee</SelectItem>
                          <SelectItem value="TX">Texas</SelectItem>
                          <SelectItem value="UT">Utah</SelectItem>
                          <SelectItem value="VT">Vermont</SelectItem>
                          <SelectItem value="VA">Virginia</SelectItem>
                          <SelectItem value="WA">Washington</SelectItem>
                          <SelectItem value="WV">West Virginia</SelectItem>
                          <SelectItem value="WI">Wisconsin</SelectItem>
                          <SelectItem value="WY">Wyoming</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="addressZip" className="font-medium">ZIP Code *</Label>
                      <Input
                        id="addressZip"
                        value={formData.addressZip}
                        onChange={e => setFormData({ ...formData, addressZip: e.target.value })}
                        placeholder="33101"
                        className="h-12 focus-visible:ring-primary"
                        maxLength={10}
                      />
                    </div>
                  </div>

                  {/* Driver's License */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                    <div className="space-y-2">
                      <Label htmlFor="licenseNumber" className="font-medium">Driver's License Number *</Label>
                      <Input
                        id="licenseNumber"
                        value={formData.licenseNumber}
                        onChange={e => setFormData({ ...formData, licenseNumber: e.target.value })}
                        placeholder="License number"
                        className="h-12 focus-visible:ring-primary"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="licenseState" className="font-medium">License State *</Label>
                      <Select value={formData.licenseState} onValueChange={value => setFormData({ ...formData, licenseState: value })}>
                        <SelectTrigger id="licenseState" className="h-12 focus-visible:ring-primary">
                          <SelectValue placeholder="Select state" />
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4}>
                          <SelectItem value="AL">Alabama</SelectItem>
                          <SelectItem value="AK">Alaska</SelectItem>
                          <SelectItem value="AZ">Arizona</SelectItem>
                          <SelectItem value="AR">Arkansas</SelectItem>
                          <SelectItem value="CA">California</SelectItem>
                          <SelectItem value="CO">Colorado</SelectItem>
                          <SelectItem value="CT">Connecticut</SelectItem>
                          <SelectItem value="DE">Delaware</SelectItem>
                          <SelectItem value="FL">Florida</SelectItem>
                          <SelectItem value="GA">Georgia</SelectItem>
                          <SelectItem value="HI">Hawaii</SelectItem>
                          <SelectItem value="ID">Idaho</SelectItem>
                          <SelectItem value="IL">Illinois</SelectItem>
                          <SelectItem value="IN">Indiana</SelectItem>
                          <SelectItem value="IA">Iowa</SelectItem>
                          <SelectItem value="KS">Kansas</SelectItem>
                          <SelectItem value="KY">Kentucky</SelectItem>
                          <SelectItem value="LA">Louisiana</SelectItem>
                          <SelectItem value="ME">Maine</SelectItem>
                          <SelectItem value="MD">Maryland</SelectItem>
                          <SelectItem value="MA">Massachusetts</SelectItem>
                          <SelectItem value="MI">Michigan</SelectItem>
                          <SelectItem value="MN">Minnesota</SelectItem>
                          <SelectItem value="MS">Mississippi</SelectItem>
                          <SelectItem value="MO">Missouri</SelectItem>
                          <SelectItem value="MT">Montana</SelectItem>
                          <SelectItem value="NE">Nebraska</SelectItem>
                          <SelectItem value="NV">Nevada</SelectItem>
                          <SelectItem value="NH">New Hampshire</SelectItem>
                          <SelectItem value="NJ">New Jersey</SelectItem>
                          <SelectItem value="NM">New Mexico</SelectItem>
                          <SelectItem value="NY">New York</SelectItem>
                          <SelectItem value="NC">North Carolina</SelectItem>
                          <SelectItem value="ND">North Dakota</SelectItem>
                          <SelectItem value="OH">Ohio</SelectItem>
                          <SelectItem value="OK">Oklahoma</SelectItem>
                          <SelectItem value="OR">Oregon</SelectItem>
                          <SelectItem value="PA">Pennsylvania</SelectItem>
                          <SelectItem value="RI">Rhode Island</SelectItem>
                          <SelectItem value="SC">South Carolina</SelectItem>
                          <SelectItem value="SD">South Dakota</SelectItem>
                          <SelectItem value="TN">Tennessee</SelectItem>
                          <SelectItem value="TX">Texas</SelectItem>
                          <SelectItem value="UT">Utah</SelectItem>
                          <SelectItem value="VT">Vermont</SelectItem>
                          <SelectItem value="VA">Virginia</SelectItem>
                          <SelectItem value="WA">Washington</SelectItem>
                          <SelectItem value="WV">West Virginia</SelectItem>
                          <SelectItem value="WI">Wisconsin</SelectItem>
                          <SelectItem value="WY">Wyoming</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Date of Birth & ID Expiry Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              {/* Date of Birth - Always shown */}
              <div className="space-y-2">
                <Label className="font-medium">Date of Birth *</Label>
                {/* Show read-only display when DOB is verified (from account profile or ID document) */}
                {verificationStatus === 'verified' && formData.driverDOB ? (
                  <div className="space-y-2">
                    <Input
                      value={formData.driverDOB ? format(parseDateString(String(formData.driverDOB).split("T")[0]), "MMMM d, yyyy") : ""}
                      readOnly
                      className="h-12 bg-muted/50"
                    />
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-primary" />
                      {isAuthenticated && customerHasDOB ? 'From your account profile' : 'From your ID document'}
                    </p>
                    {formData.driverDOB && (
                      <p className="text-sm text-muted-foreground">Age: <span className="font-medium text-foreground">{calculateAge(parseDateString(String(formData.driverDOB).split("T")[0]))} years old</span></p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {/* Month Select */}
                      <Select
                        value={formData.driverDOB ? (parseDateString(String(formData.driverDOB).split("T")[0]).getMonth() + 1).toString().padStart(2, '0') : ""}
                        onValueChange={(month) => {
                          const currentDate = formData.driverDOB ? parseDateString(String(formData.driverDOB).split("T")[0]) : new Date(2000, 0, 1);
                          const newDate = new Date(currentDate.getFullYear(), parseInt(month) - 1, Math.min(currentDate.getDate(), new Date(currentDate.getFullYear(), parseInt(month), 0).getDate()));
                          const dateStr = format(newDate, "yyyy-MM-dd");
                          setFormData({ ...formData, driverDOB: dateStr });
                          validateField('driverDOB', dateStr);
                        }}
                      >
                        <SelectTrigger className={cn("h-12", errors.driverDOB && "border-destructive")}>
                          <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent>
                          {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((month, i) => (
                            <SelectItem key={i} value={(i + 1).toString().padStart(2, '0')}>{month}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {/* Day Select */}
                      <Select
                        value={formData.driverDOB ? parseDateString(String(formData.driverDOB).split("T")[0]).getDate().toString() : ""}
                        onValueChange={(day) => {
                          const currentDate = formData.driverDOB ? parseDateString(String(formData.driverDOB).split("T")[0]) : new Date(2000, 0, 1);
                          const newDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), parseInt(day));
                          const dateStr = format(newDate, "yyyy-MM-dd");
                          setFormData({ ...formData, driverDOB: dateStr });
                          validateField('driverDOB', dateStr);
                        }}
                      >
                        <SelectTrigger className={cn("h-12", errors.driverDOB && "border-destructive")}>
                          <SelectValue placeholder="Day" />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 31 }, (_, i) => (
                            <SelectItem key={i + 1} value={(i + 1).toString()}>{i + 1}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {/* Year Select */}
                      <Select
                        value={formData.driverDOB ? parseDateString(String(formData.driverDOB).split("T")[0]).getFullYear().toString() : ""}
                        onValueChange={(year) => {
                          const currentDate = formData.driverDOB ? parseDateString(String(formData.driverDOB).split("T")[0]) : new Date(2000, 0, 1);
                          const newDate = new Date(parseInt(year), currentDate.getMonth(), Math.min(currentDate.getDate(), new Date(parseInt(year), currentDate.getMonth() + 1, 0).getDate()));
                          const dateStr = format(newDate, "yyyy-MM-dd");
                          setFormData({ ...formData, driverDOB: dateStr });
                          validateField('driverDOB', dateStr);
                        }}
                      >
                        <SelectTrigger className={cn("h-12", errors.driverDOB && "border-destructive")}>
                          <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - (tenant?.minimum_rental_age || 18) - i).map((year) => (
                            <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {formData.driverDOB && (
                      <p className="text-sm text-muted-foreground">Age: <span className={cn("font-medium", errors.driverDOB ? "text-destructive" : "text-foreground")}>{calculateAge(parseDateString(String(formData.driverDOB).split("T")[0]))} years old</span></p>
                    )}
                    {errors.driverDOB && <p className="text-sm text-destructive">{errors.driverDOB}</p>}
                    <p className="text-xs text-muted-foreground">Driver must be at least {tenant?.minimum_rental_age || 21} years old</p>
                  </>
                )}
              </div>

              {/* ID Document Expiry Date - Show when verified */}
              {(verificationStatus === 'verified' || (isAuthenticated && isCustomerAlreadyVerified)) && customerVerification?.document_expiry_date && (
                <div className="space-y-2">
                  <Label className="font-medium">ID Document Expiry</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={format(parseDateOnly(customerVerification.document_expiry_date), "MMMM d, yyyy")}
                      readOnly
                      className="h-12 bg-muted/50 flex-1"
                    />
                    {new Date(customerVerification.document_expiry_date) < new Date() ? (
                      <span className="text-xs text-destructive font-medium px-2 py-1 bg-destructive/10 rounded">Expired</span>
                    ) : new Date(customerVerification.document_expiry_date) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) ? (
                      <span className="text-xs text-amber-600 font-medium px-2 py-1 bg-amber-500/10 rounded">Expires Soon</span>
                    ) : (
                      <span className="text-xs text-green-600 font-medium px-2 py-1 bg-green-500/10 rounded">Valid</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <CheckCircle className="w-3 h-3 text-primary" /> From your verified ID document
                  </p>
                </div>
              )}
            </div>

            {/* Identity Verification Section */}
            <div className="border-t border-border/50 pt-6 sm:pt-8">
              <h4 className="text-base sm:text-lg font-semibold mb-2 flex items-center gap-2">
                Identity Verification <span className="text-destructive">*</span>
              </h4>
              <p className="text-xs sm:text-sm text-muted-foreground mb-4">
                <strong>Required:</strong> To ensure security and compliance, all customers must complete identity verification before proceeding with their rental.
              </p>

              {/* Already Verified from Account - Show green success state */}
              {isAuthenticated && isCustomerAlreadyVerified && verificationStatus === 'verified' && (
                <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1">
                      <div className="p-2 rounded-full bg-green-500/20 flex-shrink-0">
                        <Shield className="w-6 h-6 text-green-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-semibold mb-1 text-green-600 dark:text-green-500">
                          Already Verified
                        </p>
                        <p className="text-xs sm:text-sm text-muted-foreground">
                          Your identity has been verified from your account. You don't need to verify again.
                        </p>
                        {customerVerification && (
                          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                            {customerVerification.document_type && (
                              <div>
                                <span className="text-muted-foreground">Document Type:</span>
                                <p className="font-medium">{customerVerification.document_type.replace(/_/g, ' ').replace(/\bid\b/gi, 'ID').replace(/\b\w/g, c => c.toUpperCase())}</p>
                              </div>
                            )}
                            {customerVerification.document_number && (
                              <div>
                                <span className="text-muted-foreground">Document Number:</span>
                                <p className="font-medium">****{customerVerification.document_number.slice(-4)}</p>
                              </div>
                            )}
                            {customerVerification.verification_provider && (
                              <div>
                                <span className="text-muted-foreground">Verified via:</span>
                                <p className="font-medium capitalize">
                                  {formatVerificationProvider(customerVerification.verification_provider)}
                                </p>
                              </div>
                            )}
                            {customerVerification.ai_face_match_score && (
                              <div>
                                <span className="text-muted-foreground">Face Match:</span>
                                <p className="font-medium">{Math.round(customerVerification.ai_face_match_score * 100)}%</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <Badge variant="default" className="bg-green-500 hover:bg-green-500/90 text-white self-start">
                      <CheckCircle className="w-3 h-3 mr-1" /> Verified
                    </Badge>
                  </div>
                </div>
              )}

              {/* Not verified yet - show verification required */}
              {verificationStatus === 'init' && !isCustomerAlreadyVerified && (
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 sm:p-4">
                  <div className="flex items-start gap-2 sm:gap-3">
                    <AlertCircle className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium mb-2 text-destructive">Verification Required</p>
                      <p className="text-xs sm:text-sm text-muted-foreground mb-4">
                        <strong>You must verify your identity to continue.</strong> Please fill in your details above, then click the button below to start the verification process.
                      </p>
                      <Button
                        onClick={handleStartAIVerification}
                        disabled={isVerifying || !formData.customerName || !formData.customerEmail || !formData.customerPhone}
                        variant="outline"
                        className="border-accent text-accent hover:bg-accent hover:text-white w-full sm:w-auto text-sm"
                        size="sm"
                      >
                        {isVerifying ? (
                          <>
                            <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                            <span className="truncate">Starting...</span>
                          </>
                        ) : (
                          <>
                            <FileCheck className="w-4 h-4 mr-2 flex-shrink-0" />
                            <span>Start Identity Verification</span>
                          </>
                        )}
                      </Button>
                      {/* DEV MODE: Mock verification button - only visible when dev_mode is enabled in localStorage */}
                      {typeof window !== 'undefined' && localStorage.getItem('dev_mode') === 'true' && (
                        <Button
                          onClick={handleDevMockVerification}
                          variant="outline"
                          className="border-purple-500 text-purple-600 hover:bg-purple-500 hover:text-white w-full sm:w-auto text-sm"
                          size="sm"
                        >
                          <span className="mr-2"></span>
                          DEV: Mock Verify
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {verificationStatus === 'pending' && (
                <>
                  {/* AI Verification - Show QR Code */}
                  {aiSessionData && (
                    <AIVerificationQR
                      sessionId={aiSessionData.sessionId}
                      qrUrl={aiSessionData.qrUrl}
                      expiresAt={aiSessionData.expiresAt}
                      onVerified={handleAIVerificationComplete}
                      onExpired={handleAIVerificationExpired}
                      onRetry={handleStartAIVerification}
                    />
                  )}
                </>
              )}

              {/* Show this verification box ONLY for non-authenticated users who verified during this session */}
              {/* Authenticated users with existing verification see the "Already Verified" box above instead */}
              {verificationStatus === 'verified' && !(isAuthenticated && isCustomerAlreadyVerified) && (
                <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="flex items-start gap-2 sm:gap-3 flex-1">
                      <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium mb-1 text-green-600 dark:text-green-500">Identity Verified</p>
                        <p className="text-xs sm:text-sm text-muted-foreground">
                          Your identity has been verified as <strong>{formData.customerName}</strong>. Your details have been updated with verified information.
                        </p>
                        {formData.licenseNumber && (
                          <p className="text-xs text-muted-foreground mt-1">
                            License/ID: {formData.licenseNumber.slice(0, 4)}****
                          </p>
                        )}

                        {/* Verification Images */}
                        {verificationImages && (verificationImages.document_front_url || verificationImages.document_back_url || verificationImages.selfie_image_url) && (
                          <div className="mt-3 pt-3 border-t border-green-500/20">
                            <p className="text-xs text-muted-foreground mb-2">Uploaded Documents</p>
                            <div className="grid grid-cols-3 gap-2">
                              {/* ID Front */}
                              <div className="flex flex-col items-center">
                                <div className={`w-full aspect-[3/4] rounded-md overflow-hidden border bg-muted/30 ${verificationImages.document_front_url ? 'border-green-500/30' : 'border-muted'}`}>
                                  {verificationImages.document_front_url ? (
                                    // QA I4.13: signed link (bucket going private)
                                    <SignedBlurredImage
                                      src={verificationImages.document_front_url}
                                      alt="ID Front"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <FileCheck className="h-4 w-4 text-muted-foreground/50" />
                                    </div>
                                  )}
                                </div>
                                <span className="text-[9px] mt-1 text-muted-foreground">ID Front</span>
                              </div>

                              {/* ID Back */}
                              <div className="flex flex-col items-center">
                                <div className={`w-full aspect-[3/4] rounded-md overflow-hidden border bg-muted/30 ${verificationImages.document_back_url ? 'border-green-500/30' : 'border-muted'}`}>
                                  {verificationImages.document_back_url ? (
                                    // QA I4.13: signed link (bucket going private)
                                    <SignedBlurredImage
                                      src={verificationImages.document_back_url}
                                      alt="ID Back"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <FileCheck className="h-4 w-4 text-muted-foreground/50" />
                                    </div>
                                  )}
                                </div>
                                <span className="text-[9px] mt-1 text-muted-foreground">ID Back</span>
                              </div>

                              {/* Selfie */}
                              <div className="flex flex-col items-center">
                                <div className={`w-full aspect-[3/4] rounded-md overflow-hidden border bg-muted/30 ${verificationImages.selfie_image_url ? 'border-green-500/30' : 'border-muted'}`}>
                                  {verificationImages.selfie_image_url ? (
                                    // QA I4.13: signed link (bucket going private)
                                    <SignedBlurredImage
                                      src={verificationImages.selfie_image_url}
                                      alt="Selfie"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <User className="h-4 w-4 text-muted-foreground/50" />
                                    </div>
                                  )}
                                </div>
                                <span className="text-[9px] mt-1 text-muted-foreground">Selfie</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <Button
                      onClick={handleClearVerification}
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 flex-shrink-0 self-start sm:self-auto ml-7 sm:ml-0"
                      title="Clear verification to verify again"
                    >
                      <X className="w-4 h-4 mr-1" />
                      Clear
                    </Button>
                  </div>
                </div>
              )}

              {verificationStatus === 'rejected' && (
                <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 sm:p-4">
                  <div className="flex items-start gap-2 sm:gap-3">
                    <X className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium mb-2 text-destructive">Verification Failed</p>
                      <p className="text-xs sm:text-sm text-muted-foreground mb-3">
                        Your identity verification was not successful. Please try again or contact support.
                      </p>
                      <Button
                        onClick={handleStartAIVerification}
                        disabled={isVerifying}
                        variant="outline"
                        className="border-accent text-accent hover:bg-accent hover:text-white w-full sm:w-auto"
                        size="sm"
                      >
                        <FileCheck className="w-4 h-4 mr-2 flex-shrink-0" />
                        Retry Verification
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Show validation error if user tries to continue without verification */}
              {errors.verification && (
                <p className="text-sm text-destructive mt-3 font-medium">{errors.verification}</p>
              )}
            </div>
          </div>

          {/* Navigation Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <Button
              onClick={() => transitionToStep(skipInsurance ? 2 : 3)}
              variant="outline"
              className="w-full sm:flex-1 h-11 sm:h-12 border-primary text-primary hover:bg-primary/10 font-semibold text-sm sm:text-base"
              size="lg"
            >
              <ChevronLeft className="mr-2 w-4 h-4 sm:w-5 sm:h-5" /> Back
            </Button>
            <Button
              onClick={handleStep4Continue}
              disabled={verificationStatus !== 'verified' || isDocumentExpired}
              className="w-full sm:flex-1 h-11 sm:h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm sm:text-base shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              size="lg"
            >
              <span className="sm:hidden">Continue</span>
              <span className="hidden sm:inline">Continue to Review</span>
              <ChevronRight className="ml-2 w-4 h-4 sm:w-5 sm:h-5" />
            </Button>
          </div>
          {verificationStatus !== 'verified' && !isDocumentExpired && (
            <p className="text-xs sm:text-sm text-destructive text-center mt-2">
              Please complete identity verification to continue
            </p>
          )}
          {isDocumentExpired && (
            <p className="text-xs sm:text-sm text-destructive text-center mt-2">
              Your ID document has expired. Please update your verification to continue.
            </p>
          )}
        </div>}

        {/* Step 5: Review & Payment */}
        {currentStep === 5 && <div className={cn("space-y-6", isCustomSite && "cbp-bk-panel")}>
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b-2 border-primary/30">
            <h3 className="text-2xl md:text-3xl font-display font-semibold text-foreground">
              Review & Confirm
            </h3>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:text-destructive hover:bg-destructive/10 hover:border-destructive text-xs gap-1.5 shrink-0">
                  <RefreshCw className="w-3 h-3" /> Start over
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start a new booking?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will clear all your booking details across all steps. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Clear form
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          {/* Optional Extras */}
          <ExtrasSelector
            extras={availableExtras}
            selectedExtras={selectedExtras}
            onExtrasChange={setSelectedExtras}
            isLoading={extrasLoading}
            currencyCode={currencyCode}
          />

          <BookingCheckoutStep
            formData={formData}
            selectedVehicle={selectedVehicle}
            extras={availableExtras}
            selectedExtras={selectedExtras}
            rentalDuration={calculateRentalDuration() || {
              days: 1,
              formatted: '1 day'
            }}
            vehicleTotal={estimatedBooking?.vehicleTotal || 0}
            pricingTier={estimatedBooking?.pricingTier || 'daily'}
            dayBreakdown={estimatedBooking?.dayBreakdown || []}
            promoDetails={promoDetails}
            promoCode={formData.promoCode}
            promoError={promoError}
            promoLoading={loading}
            onPromoCodeChange={(value) => {
              setFormData({ ...formData, promoCode: value });
              setPromoError(null);
              if (!value) {
                setPromoDetails(null);
                localStorage.removeItem('appliedPromoCode');
                localStorage.removeItem('appliedPromoDetails');
              }
            }}
            onApplyPromo={validatePromoCode}
            onBack={() => transitionToStep(4)}
            onChangeVehicle={() => transitionToStep(2)}
            uploadedDocumentId={uploadedDocumentId}
            bonzahPremium={bonzahPremium}
            bonzahCoverage={bonzahCoverage}
            pickupDeliveryFee={formData.pickupDeliveryFee}
            returnDeliveryFee={formData.returnDeliveryFee}
          />
        </div>}

          </div>{/* End fade wrapper */}
        </div>{/* End step content wrapper */}
      </div>
    </Card>

    {/* Insurance Upload Dialog */}
    <InsuranceUploadDialog
      open={showUploadDialog}
      onOpenChange={setShowUploadDialog}
      onUploadComplete={async (documentId, fileUrl) => {
        // documentId is the database record ID, fileUrl is the storage path
        setUploadedDocumentId(documentId);
        setShowUploadDialog(false);

        // Skip AI scanning if documentId is 'pending' (file uploaded but no DB record yet)
        // AI scanning will happen after checkout when the document record is created
        if (documentId === 'pending') {
          console.log('[INSURANCE] File uploaded to storage, AI scanning will happen at checkout');
          toast.success("Document uploaded! It will be verified during checkout.");
          return;
        }

        // Trigger AI document review for documents with actual database records
        setScanningDocument(true);
        try {
          const { data, error } = await supabase.functions.invoke('scan-insurance-document', {
            body: { documentId, fileUrl }
          });

          if (error) {
            console.error('Document review error:', error);
            toast.success("Document uploaded — we'll review it once you complete your booking.");
          } else if (data?.data?.requiresManualReview) {
            toast.success("Document uploaded — we'll review it once you complete your booking.");
          } else {
            toast.success("Insurance document verified successfully!");
          }
        } catch (error) {
          console.error('Document review error:', error);
          toast.success("Document uploaded — we'll review it once you complete your booking.");
        } finally {
          setScanningDocument(false);
        }
      }}
    />

    {/* Auth Prompt Dialog for session expiry */}
    <AuthPromptDialog
      open={showAuthDialog}
      onOpenChange={setShowAuthDialog}
      prefillEmail={formData.customerEmail}
      stayInBookingAfterVerify={stayInBookingAfterVerify}
      onSkip={() => {
        setShowAuthDialog(false);
        // User chose to continue as guest
      }}
      onSuccess={() => {
        setShowAuthDialog(false);
        // Reset flags to trigger re-sync of user data and verification
        // The useEffect hooks will detect auth change and fetch fresh data
        setIsCustomerDataPopulated(false);
        // Reset verification status to 'init' so it gets recalculated from user's account
        // If user has existing verification, it will be set to 'verified' by the effect
        if (verificationStatus !== 'verified') {
          setVerificationStatus('init');
        }
        console.log('Auth success, triggering data re-sync');
      }}
    />

    {/* Blocked Account Dialog */}
    <BlockedAccountDialog
      open={showBlockedDialog}
      onOpenChange={setShowBlockedDialog}
    />

    {(() => {
      const lbVehicle = vehicles.find(v => v.id === lightboxVehicleId);
      if (!lbVehicle) return null;
      // Route the lightbox through customerPhotoUrl exactly as the thumbnail
      // does. Mapping p.photo_url directly served the ORIGINAL image for a
      // tenant that hides plates — so a card whose thumbnail was correctly
      // blurred opened full-screen, at higher resolution, with the plate legible.
      const lbImages = (lbVehicle.vehicle_photos && lbVehicle.vehicle_photos.length > 0)
        ? lbVehicle.vehicle_photos.map(p => customerPhotoUrl(p, tenant)).filter(Boolean) as string[]
        : (lbVehicle.photo_url ? [lbVehicle.photo_url] : []);
      if (lbImages.length === 0) return null;
      const lbName = [lbVehicle.make, lbVehicle.model].filter(Boolean).join(" ") || "Vehicle";
      return (
        <VehicleImageLightbox
          open={!!lightboxVehicleId}
          onOpenChange={(open) => { if (!open) setLightboxVehicleId(null); }}
          images={lbImages}
          title={lbName}
          subtitle={lbVehicle.colour || null}
          initialIndex={lightboxIndex}
        />
      );
    })()}
  </>;
};
export default MultiStepBookingWidget;
