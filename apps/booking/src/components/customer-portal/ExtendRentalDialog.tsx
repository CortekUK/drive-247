'use client';

import { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Calendar, AlertCircle, AlertTriangle, CreditCard, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useExtensionConflicts } from '@/hooks/use-extension-conflicts';
import { useExtensionPricing } from '@/hooks/use-extension-pricing';
import { useVehicleBookedDates } from '@/hooks/use-vehicle-booked-dates';
import { CustomerExtensionCalendar } from '@/components/customer-portal/CustomerExtensionCalendar';
import { formatCurrency } from '@/lib/format-utils';
import { format, parseISO } from 'date-fns';
import type { CustomerRental } from '@/hooks/use-customer-rentals';

interface ExtendRentalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rental: CustomerRental;
}

export function ExtendRentalDialog({ open, onOpenChange, rental }: ExtendRentalDialogProps) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();

  const [newEndDate, setNewEndDate] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  // Calculate minimum date (must be after current end date).
  // PAYG rentals have no end_date (open-ended) — the parent route should never
  // mount this dialog for them, but guard anyway so a null end_date can't crash
  // the whole customer portal via the error boundary.
  const currentEndDate = rental.end_date ? parseISO(rental.end_date) : new Date();

  const selectedDate = newEndDate ? parseISO(newEndDate) : null;

  const { extensionCost, extensionDays, dailyRate, hasSurcharges, dayBreakdown, isLoading: loadingRate } = useExtensionPricing({
    vehicleId: rental.vehicles?.id,
    currentEndDate: rental.end_date,
    newEndDate: newEndDate || undefined,
    rentalPeriodType: rental.rental_period_type,
    // Honour the rental's agreed discount, matching the auto-extend cron and
    // the signed agreement. No promo => list price, exactly as before.
    promoCode: (rental as any).promo_code ?? null,
  });

  const currencyCode = tenant?.currency_code || 'USD';

  // Calculate tax and service fee to match admin portal pricing
  const taxPercentage = tenant?.tax_enabled ? (tenant?.tax_percentage || 0) : 0;
  const extensionTaxAmount = taxPercentage > 0
    ? Math.round(extensionCost * (taxPercentage / 100) * 100) / 100
    : 0;
  const serviceFeePercentage = tenant?.service_fee_enabled && tenant?.service_fee_type === 'percentage'
    ? (tenant?.service_fee_value || 0)
    : 0;
  const extensionServiceFee = serviceFeePercentage > 0
    ? Math.round(extensionCost * (serviceFeePercentage / 100) * 100) / 100
    : (tenant?.service_fee_enabled ? (tenant?.service_fee_amount || 0) : 0);
  const extensionTotalAmount = extensionCost + extensionTaxAmount + extensionServiceFee;

  const { hasConflicts, isChecking: isCheckingConflicts } = useExtensionConflicts({
    vehicleId: rental.vehicles?.id,
    currentEndDate: rental.end_date,
    newEndDate: newEndDate || undefined,
    excludeRentalId: rental.id,
  });

  const { occupancyMap, occupancyModifiers } = useVehicleBookedDates(
    rental.vehicles?.id,
    rental.id,
  );

  const handleRequestClick = () => {
    if (!newEndDate) {
      toast.error('Please select a new end date');
      return;
    }

    if (selectedDate && selectedDate <= currentEndDate) {
      toast.error('New end date must be after the current end date');
      return;
    }

    setShowConfirmation(true);
  };

  const handleConfirmSubmit = async () => {
    if (isSubmittingRef.current) return;
    if (!newEndDate || !tenant || !selectedDate) {
      toast.error('Unable to submit. Please try again.');
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);

    try {
      // Update rental with extension request
      const { data: saved, error: updateError } = await supabase.rpc('customer_set_extension_request', {
        p_rental_id: rental.id,
        p_new_end_date: newEndDate,
      });

      if (updateError || !saved) {
        throw new Error(`Failed to submit extension request${updateError ? `: ${updateError.message}` : ''}`);
      }

      // Create notification for admin
      const { error: notifError } = await supabase
        .from('notifications')
        .insert({
          tenant_id: tenant.id,
          type: 'booking',
          title: 'Rental Extension Request',
          message: `Extension requested for ${rental.vehicles?.make || ''} ${rental.vehicles?.model || ''} (${rental.vehicles?.reg || 'N/A'}) - New end date: ${format(selectedDate, 'MMM dd, yyyy')}${extensionTotalAmount > 0 ? ` (Est. cost: ${formatCurrency(extensionTotalAmount, currencyCode)})` : ''}`,
          link: `/rentals/${rental.id}`,
        });

      if (notifError) {
        console.error('Failed to create notification:', notifError);
      }

      toast.success('Extension request submitted successfully');

      queryClient.invalidateQueries({ queryKey: ['customer-rentals'] });

      handleClose();
    } catch (error: any) {
      console.error('Extension request error:', error);
      toast.error(error.message || 'Failed to submit extension request');
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setNewEndDate('');
    setShowConfirmation(false);
    onOpenChange(false);
  };

  const handleBack = () => {
    setShowConfirmation(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-[90vw] sm:max-w-md">
        {!showConfirmation ? (
          <>
            <DialogHeader>
              <DialogTitle>Extend Rental</DialogTitle>
              <DialogDescription>
                Request an extension for your rental. The admin will review your request.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 mt-2">
              {/* Current End Date Info */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                <Calendar className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted-foreground">Current End Date</p>
                  <p className="font-medium">{format(currentEndDate, 'MMMM dd, yyyy')}</p>
                </div>
              </div>

              {/* New End Date Picker */}
              <div className="space-y-2">
                <Label htmlFor="new-end-date">New End Date</Label>
                <CustomerExtensionCalendar
                  currentEndDate={currentEndDate}
                  newEndDate={newEndDate ? parseISO(newEndDate) : undefined}
                  onNewEndDateChange={(date) => {
                    setNewEndDate(date ? format(date, 'yyyy-MM-dd') : '');
                  }}
                  occupancyMap={occupancyMap}
                  occupancyModifiers={occupancyModifiers}
                  disableDate={(date) => {
                    // Block anything on or before the current end date
                    const min = new Date(currentEndDate);
                    min.setHours(0, 0, 0, 0);
                    const d = new Date(date);
                    d.setHours(0, 0, 0, 0);
                    return d <= min;
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Select a date after {format(currentEndDate, 'MMM dd, yyyy')}
                </p>
              </div>

              {/* Cost Estimate */}
              {extensionDays > 0 && (
                <div className="border rounded-lg p-3 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                  <div className="flex items-center gap-2 mb-2">
                    <CreditCard className="h-4 w-4 text-blue-600" />
                    <span className="text-xs text-blue-700 dark:text-blue-400 uppercase tracking-wider font-medium">
                      Estimated Extension Cost
                    </span>
                  </div>
                  {loadingRate ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Calculating...
                    </div>
                  ) : dailyRate ? (
                    <div>
                      <p className="text-lg font-bold text-blue-700 dark:text-blue-300">
                        {formatCurrency(extensionTotalAmount, currencyCode)}
                      </p>
                      {hasSurcharges ? (
                        <div className="space-y-0.5 mt-1">
                          {(() => {
                            const groups: Record<string, { count: number; rate: number; label: string }> = {};
                            dayBreakdown.forEach((d) => {
                              const key = `${d.type}-${d.effectiveRate}`;
                              if (!groups[key]) {
                                const label = (d.appliedSurcharges && d.appliedSurcharges.length > 1)
                                  ? d.appliedSurcharges.map(s => s.label).join(' + ')
                                  : d.type === 'manual' ? 'Custom price'
                                  : d.type === 'holiday' ? (d.holidayName || 'Holiday')
                                  : d.type === 'weekend' ? 'Weekend' : 'Weekday';
                                groups[key] = { count: 0, rate: d.effectiveRate, label };
                              }
                              groups[key].count++;
                            });
                            return Object.values(groups).map((g, i) => (
                              <p key={i} className="text-xs text-blue-600 dark:text-blue-400">
                                {g.label} — {formatCurrency(g.rate, currencyCode)}/day x {g.count} day{g.count !== 1 ? 's' : ''}
                              </p>
                            ));
                          })()}
                        </div>
                      ) : (
                        <p className="text-xs text-blue-600 dark:text-blue-400">
                          {extensionDays} day{extensionDays !== 1 ? 's' : ''} x {formatCurrency(dailyRate, currencyCode)}/day
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      +{extensionDays} day{extensionDays !== 1 ? 's' : ''} (cost will be confirmed by admin)
                    </p>
                  )}
                </div>
              )}

              {/* Availability Conflict */}
              {extensionDays > 0 && isCheckingConflicts && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Checking availability...
                </div>
              )}
              {extensionDays > 0 && hasConflicts && !isCheckingConflicts && (
                <Alert variant="destructive">
                  <Ban className="h-4 w-4" />
                  <AlertDescription>
                    This vehicle is not available for the selected dates. Please choose different dates.
                  </AlertDescription>
                </Alert>
              )}

              {/* Info Alert */}
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Your request will be reviewed by our team. You will be notified once it&apos;s approved or if additional information is needed.
                </AlertDescription>
              </Alert>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  onClick={handleClose}
                  className="flex-1 h-9"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleRequestClick}
                  disabled={!newEndDate || hasConflicts || isCheckingConflicts}
                  className="flex-1 h-9"
                >
                  Request Extension
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
                Confirm Extension Request
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 mt-2">
              {/* Warning Alert */}
              <Alert variant="destructive" className="border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="font-medium">
                  This action cannot be undone!
                </AlertDescription>
              </Alert>

              {/* Extension Summary */}
              <div className="p-4 rounded-lg border bg-muted/50 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Current End Date</span>
                  <span className="font-medium">{format(currentEndDate, 'MMM dd, yyyy')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">New End Date</span>
                  <span className="font-medium text-primary">{selectedDate ? format(selectedDate, 'MMM dd, yyyy') : '-'}</span>
                </div>
                <div className="border-t pt-3 flex justify-between items-center">
                  <span className="text-sm font-medium">Extension Period</span>
                  <span className="font-bold text-lg text-amber-600">+{extensionDays} days</span>
                </div>
                {extensionCost > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Rental Fee</span>
                      <span className="text-sm font-medium">{formatCurrency(extensionCost, currencyCode)}</span>
                    </div>
                    {extensionTaxAmount > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Tax ({taxPercentage}%)</span>
                        <span className="text-sm font-medium">{formatCurrency(extensionTaxAmount, currencyCode)}</span>
                      </div>
                    )}
                    {extensionServiceFee > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Service Fee</span>
                        <span className="text-sm font-medium">{formatCurrency(extensionServiceFee, currencyCode)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1 border-t">
                      <span className="text-sm font-semibold">Estimated Cost</span>
                      <span className="font-bold text-lg">{formatCurrency(extensionTotalAmount, currencyCode)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirmation Text */}
              <p className="text-sm text-muted-foreground text-center">
                By confirming, you are requesting to extend your rental by <strong>{extensionDays} days</strong>.{extensionTotalAmount > 0 ? ` The estimated cost is ${formatCurrency(extensionTotalAmount, currencyCode)}.` : ''} The admin will review and approve your request.
              </p>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  onClick={handleBack}
                  disabled={submitting}
                  className="flex-1 h-9"
                >
                  Go Back
                </Button>
                <Button
                  onClick={handleConfirmSubmit}
                  disabled={submitting || hasConflicts || isCheckingConflicts}
                  className="flex-1 h-9 bg-amber-600 hover:bg-amber-700"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Confirm Request'
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
