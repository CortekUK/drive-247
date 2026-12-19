import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../_shared/cors.ts";
import { getTenantTwilioCredentials, sendTenantSMS, normalizePhoneNumber } from '../_shared/twilio-sms-client.ts';
import {
  sendEmail,
  getTenantBranding,
  getTenantNotificationRecipient,
  isOperatorEmailEnabled,
  TenantBranding,
  wrapWithBrandedTemplate
} from "../_shared/resend-service.ts";
import { renderEmail, EmailTemplateData, resolveEmailData } from "../_shared/email-template-service.ts";
import { formatCurrency } from "../_shared/format-utils.ts";

interface NotifyRequest {
  paymentId: string;
  rentalId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  vehicleName: string;
  vehicleReg: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  pickupDate: string;
  returnDate: string;
  amount: number;
  bookingRef: string;
  tenantId?: string;
}

// Email template for customer
const getCustomerEmailHtml = (data: NotifyRequest, currencyCode: string = 'USD') => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Booking Received - DRIVE 247</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Arial, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; max-width: 100%; border-collapse: collapse; background: white; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.1);">
                    <tr>
                        <td style="background: linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
                            <h1 style="margin: 0; color: #C5A572; font-size: 28px; letter-spacing: 2px;">DRIVE 247</h1>
                            <p style="margin: 10px 0 0; color: #888; font-size: 14px;">Premium Car Rentals</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 30px 30px 0; text-align: center;">
                            <span style="display: inline-block; background: #fef3c7; color: #92400e; padding: 8px 20px; border-radius: 20px; font-weight: 600; font-size: 14px;">
                                Booking Under Review
                            </span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 30px;">
                            <h2 style="margin: 0 0 20px; color: #1a1a1a; font-size: 22px;">Hello ${data.customerName},</h2>
                            <p style="margin: 0 0 20px; color: #444; line-height: 1.6; font-size: 16px;">
                                Thank you for choosing DRIVE 247! We've received your booking request and our team is reviewing it.
                            </p>
                            <p style="margin: 0 0 25px; color: #444; line-height: 1.6; font-size: 16px;">
                                You'll receive a confirmation email within <strong>24 hours</strong> once your booking is approved.
                            </p>
                            <table role="presentation" style="width: 100%; border-collapse: collapse; background: #f8f9fa; border-radius: 8px; margin-bottom: 25px;">
                                <tr>
                                    <td style="padding: 20px;">
                                        <h3 style="margin: 0 0 15px; color: #1a1a1a; font-size: 16px; text-transform: uppercase; letter-spacing: 1px;">Booking Details</h3>
                                        <table role="presentation" style="width: 100%; border-collapse: collapse;">
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Reference:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.bookingRef}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Vehicle:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.vehicleName}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Pickup Date:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.pickupDate}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Return Date:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.returnDate}</td></tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                            <table role="presentation" style="width: 100%; border-collapse: collapse; background: linear-gradient(135deg, #C5A572 0%, #d4b896 100%); border-radius: 8px; margin-bottom: 25px;">
                                <tr>
                                    <td style="padding: 20px; text-align: center;">
                                        <p style="margin: 0 0 5px; color: rgba(255,255,255,0.9); font-size: 14px;">Amount Held</p>
                                        <p style="margin: 0; color: white; font-size: 32px; font-weight: bold;">${formatCurrency(data.amount, currencyCode)}</p>
                                        <p style="margin: 10px 0 0; color: rgba(255,255,255,0.8); font-size: 12px;">Your card has been authorized. You will only be charged upon approval.</p>
                                    </td>
                                </tr>
                            </table>
                            <p style="margin: 0; color: #666; font-size: 14px; line-height: 1.6;">
                                If you have any questions, please don't hesitate to contact us.
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background: #f8f9fa; padding: 25px 30px; border-radius: 0 0 12px 12px; text-align: center;">
                            <p style="margin: 0 0 10px; color: #666; font-size: 14px;">
                                Need help? Contact us at <a href="mailto:support@drive-247.com" style="color: #C5A572; text-decoration: none;">support@drive-247.com</a>
                            </p>
                            <p style="margin: 0; color: #999; font-size: 12px;">&copy; 2024 DRIVE 247. All rights reserved.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`;

// Email content for admin (to be wrapped with branded template)
const getAdminEmailContent = (data: NotifyRequest, branding: TenantBranding, currencyCode: string = 'USD') => `
                    <tr>
                        <td style="padding: 30px 30px 0; text-align: center;">
                            <span style="display: inline-block; background: #fef3c7; color: #f97316; padding: 8px 20px; border-radius: 20px; font-weight: 600; font-size: 14px;">
                                ACTION REQUIRED
                            </span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 30px;">
                            <h2 style="margin: 0 0 20px; color: #1a1a1a; font-size: 22px;">New Booking Requires Approval</h2>
                            <table role="presentation" style="width: 100%; border-collapse: collapse; background: #f8f9fa; border-radius: 8px; margin-bottom: 25px;">
                                <tr>
                                    <td style="padding: 20px;">
                                        <table role="presentation" style="width: 100%; border-collapse: collapse;">
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Customer:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.customerName}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Email:</td><td style="padding: 8px 0; color: #1a1a1a; font-size: 14px; text-align: right;">${data.customerEmail}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Phone:</td><td style="padding: 8px 0; color: #1a1a1a; font-size: 14px; text-align: right;">${data.customerPhone || 'N/A'}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Vehicle:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${data.vehicleName} (${data.vehicleReg})</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Dates:</td><td style="padding: 8px 0; color: #1a1a1a; font-size: 14px; text-align: right;">${data.pickupDate} - ${data.returnDate}</td></tr>
                                            <tr><td style="padding: 8px 0; color: #666; font-size: 14px;">Amount:</td><td style="padding: 8px 0; color: #1a1a1a; font-weight: 600; font-size: 14px; text-align: right;">${formatCurrency(data.amount, currencyCode)}</td></tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                            <div style="text-align: center;">
                                <a href="https://${branding.slug}.portal.drive-247.com/pending-bookings" style="display: inline-block; background: ${branding.accentColor}; color: white; padding: 14px 40px; border-radius: 6px; text-decoration: none; font-weight: 600;">Review Booking</a>
                            </div>
                        </td>
                    </tr>`;

// sendEmail is now imported from resend-service.ts

async function sendSMS(phoneNumber: string, message: string, supabaseClient?: any, tenantId?: string) {
  if (!phoneNumber) {
    console.log('[SMS] No phone number provided, skipping');
    return { success: true, skipped: true };
  }
  if (!supabaseClient || !tenantId) {
    console.log('[SMS] No supabase client or tenantId, skipping SMS');
    return { success: true, skipped: true };
  }
  try {
    const creds = await getTenantTwilioCredentials(supabaseClient, tenantId);
    if (!creds.isConfigured) {
      console.log(`[SMS] Twilio not configured for tenant ${tenantId}, skipping`);
      return { success: true, skipped: true };
    }
    const normalized = normalizePhoneNumber(phoneNumber);
    return await sendTenantSMS(creds, normalized, message);
  } catch (err: any) {
    console.error('[SMS] Error sending via Twilio:', err.message);
    return { success: false, error: err.message };
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const data: NotifyRequest = await req.json();
    console.log('Sending pending booking notifications for:', data.bookingRef);

    const results = {
      customerEmail: null as any,
      customerSMS: null as any,
      adminEmail: null as any,
      adminSMS: null as any,
    };

    // Create supabase client for all email operations
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch tenant currency code
    let currencyCode = 'USD';
    if (data.tenantId) {
      try {
        const { data: tenantData, error: tenantError } = await supabase
          .from('tenants')
          .select('currency_code')
          .eq('id', data.tenantId)
          .single();

        if (tenantError) {
          console.warn('Error fetching tenant currency:', tenantError);
        } else if (tenantData?.currency_code) {
          currencyCode = tenantData.currency_code;
        }
      } catch (error) {
        console.warn('Error fetching tenant currency:', error);
      }
    }

    // Build customer email using template service if tenantId is provided
    let customerSubject = `Booking Received - Reference: ${data.bookingRef} | DRIVE 247`;
    let customerHtml = getCustomerEmailHtml(data, currencyCode);
    let resolvedEmail = data.customerEmail;
    let resolvedPhone = data.customerPhone;

    if (data.tenantId) {
      try {
        // Resolve template data from DB (rental + customer + vehicle + tenant)
        const templateData = await resolveEmailData(supabase, {
          rentalId: data.rentalId,
          tenantId: data.tenantId,
          overrides: {
            // Fallback for callers that don't pass rentalId
            customer_name: data.customerName,
            customer_email: data.customerEmail,
            rental_number: data.bookingRef,
            rental_amount: formatCurrency(data.amount, currencyCode),
          },
        });

        // Use resolved data for sending if caller didn't provide them
        resolvedEmail = resolvedEmail || templateData.customer_email || '';
        resolvedPhone = resolvedPhone || templateData.customer_phone || '';

        // QA R15.1: say what really happened to the card. A paid (captured)
        // booking was told its card was only on hold.
        try {
          if (data.paymentId) {
            const { data: pay } = await supabase
              .from('payments')
              .select('status, paid_at, capture_status')
              .eq('id', data.paymentId)
              .maybeSingle();
            const held = !!pay && !pay.paid_at && /authori[sz]ed|requires_capture|hold/i.test(`${pay.status ?? ''} ${pay.capture_status ?? ''}`);
            templateData.payment_note = held
              ? `A temporary hold of ${formatCurrency(data.amount, currencyCode)} has been placed on your payment card. It will only be charged once your booking is confirmed.`
              : `Your payment of ${formatCurrency(data.amount, currencyCode)} has been received. If we cannot confirm your booking, it will be refunded in full.`;
          }
        } catch (e) {
          console.warn('Could not read the payment for the booking email note:', e);
        }

        // Render email from custom or default template
        const rendered = await renderEmail(supabase, data.tenantId, 'booking_pending', templateData);
        customerSubject = rendered.subject;
        customerHtml = rendered.html;
        console.log('Using custom/default email template for customer');
      } catch (templateError) {
        console.warn('Error rendering email template, using fallback:', templateError);
        // Fall back to hardcoded template
      }
    }

    // Send customer email (with tenant-specific from address)
    if (resolvedEmail) {
      results.customerEmail = await sendEmail(
        resolvedEmail,
        customerSubject,
        customerHtml,
        supabase,
        data.tenantId
      );
      console.log('Customer email result:', results.customerEmail);
    } else {
      console.warn('No customer email available, skipping email send');
    }

    // Get tenant branding for emails and SMS
    const branding = data.tenantId
      ? await getTenantBranding(data.tenantId, supabase)
      : { companyName: 'Drive 247', logoUrl: null, primaryColor: '#1a1a1a', accentColor: '#C5A572', contactEmail: 'support@drive-247.com', contactPhone: null, slug: 'drive247' };

    // Send customer SMS
    if (resolvedPhone) {
      results.customerSMS = await sendSMS(
        resolvedPhone,
        `${branding.companyName}: Your booking ${data.bookingRef} has been received and is under review. We'll confirm within 24 hours.`,
        supabase,
        data.tenantId
      );
      console.log('Customer SMS result:', results.customerSMS);
    }

    // OPERATOR EMAIL GATE (category: bookings). Send the operator heads-up ONLY
    // when the tenant's master email switch AND the "bookings" pref are both on.
    // Recipient resolves via notification_recipient_email -> contact_email ->
    // admin_email -> env ADMIN_EMAIL. The customer email + bell above are left
    // untouched — this gate/retarget applies to the OPERATOR email only.
    if (data.tenantId) {
      const operatorEmailEnabled = await isOperatorEmailEnabled(supabase, data.tenantId, 'bookings');
      if (operatorEmailEnabled) {
        const operatorRecipient = await getTenantNotificationRecipient(supabase, data.tenantId);
        if (operatorRecipient) {
          // Build branded admin email HTML
          const adminEmailContent = getAdminEmailContent(data, branding, currencyCode);
          const adminEmailHtml = wrapWithBrandedTemplate(adminEmailContent, branding);

          results.adminEmail = await sendEmail(
            operatorRecipient,
            `[ACTION REQUIRED] New Booking Pending: ${data.customerName} - ${data.vehicleName}`,
            adminEmailHtml,
            supabase,
            data.tenantId
          );
          console.log('Operator booking email result:', results.adminEmail);
        } else {
          console.log('No operator recipient resolved, skipping operator booking email');
        }
      } else {
        console.log('Operator emails disabled for bookings, skipping operator booking email');
      }
    } else {
      console.log('No tenantId provided, skipping operator booking email');
    }

    // Send admin SMS (only if env configured - tenant SMS not yet supported)
    const adminPhone = Deno.env.get('ADMIN_PHONE');
    if (adminPhone) {
      results.adminSMS = await sendSMS(
        adminPhone,
        `${branding.companyName}: New booking pending from ${data.customerName} for ${data.vehicleName}. Amount: ${formatCurrency(data.amount, currencyCode)}. Review now.`,
        supabase,
        data.tenantId
      );
      console.log('Admin SMS result:', results.adminSMS);
    }

    // Create in-app notifications for admin users (with deduplication)
    let inAppNotificationResult = { success: false, count: 0, error: null as string | null };
    if (data.tenantId) {
      try {
        // Deduplication: Check if notifications already exist for this rental
        const { data: existingNotifications } = await supabase
          .from('notifications')
          .select('id')
          .eq('tenant_id', data.tenantId)
          .eq('type', 'booking_new')
          .contains('metadata', { rental_id: data.rentalId })
          .limit(1);

        if (existingNotifications && existingNotifications.length > 0) {
          console.log(`Skipping duplicate notifications for rental ${data.rentalId} - already exists`);
          inAppNotificationResult.success = true;
          inAppNotificationResult.count = 0;
        } else {
          // Get admin/head_admin users for this tenant
          const { data: adminUsers, error: adminUsersError } = await supabase
            .from('app_users')
            .select('id')
            .eq('tenant_id', data.tenantId)
            .eq('is_active', true)
            .in('role', ['admin', 'head_admin', 'manager', 'ops']);

          if (adminUsersError) {
            console.error('Error fetching admin users:', adminUsersError);
            inAppNotificationResult.error = adminUsersError.message;
          } else if (adminUsers && adminUsers.length > 0) {
            // Create notifications for each admin user
            const notifications = adminUsers.map(user => ({
              user_id: user.id,
              tenant_id: data.tenantId,
              title: 'New Booking Pending',
              message: `${data.customerName} booked ${data.vehicleName} for ${data.pickupDate} - ${data.returnDate}. Amount: ${formatCurrency(data.amount, currencyCode)}`,
              type: 'booking_new',
              is_read: false,
              link: `/rentals/${data.rentalId}`,
              metadata: {
                rental_id: data.rentalId,
                customer_name: data.customerName,
                customer_email: data.customerEmail,
                vehicle_name: data.vehicleName,
                vehicle_reg: data.vehicleReg,
                booking_ref: data.bookingRef,
                amount: data.amount,
              },
            }));

            const { error: insertError } = await supabase
              .from('notifications')
              .insert(notifications);

            if (insertError) {
              console.error('Error creating in-app notifications:', insertError);
              inAppNotificationResult.error = insertError.message;
            } else {
              inAppNotificationResult.success = true;
              inAppNotificationResult.count = notifications.length;
              console.log(`Created ${notifications.length} in-app notifications for admin users`);
            }
          } else {
            console.log('No admin users found for tenant:', data.tenantId);
          }
        }
      } catch (notifyError: any) {
        console.error('Error creating in-app notifications:', notifyError);
        inAppNotificationResult.error = notifyError.message;
      }
    } else {
      console.log('No tenantId provided, skipping in-app notifications');
    }

    return new Response(
      JSON.stringify({ success: true, results: { ...results, inAppNotifications: inAppNotificationResult } }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error sending notifications:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
