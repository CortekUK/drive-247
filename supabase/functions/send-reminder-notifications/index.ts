import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { corsHeaders } from "../_shared/aws-config.ts";
import {
  sendEmail,
  getTenantBranding,
  TenantBranding,
  wrapWithBrandedTemplate
} from "../_shared/resend-service.ts";

interface Reminder {
  id: string;
  rule_code: string;
  object_type: string;
  object_id: string;
  title: string;
  message: string;
  due_on: string;
  remind_on: string;
  severity: string;
  status: string;
  context: Record<string, any>;
}

// sendEmail is now imported from resend-service.ts

function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'critical': return '#dc2626';
    case 'warning': return '#f59e0b';
    default: return '#3b82f6';
  }
}

function getSeverityBadge(severity: string): string {
  const color = getSeverityColor(severity);
  return `<span style="display: inline-block; background: ${color}; color: white; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; text-transform: uppercase;">${severity}</span>`;
}

function generateReminderEmailContent(reminders: Reminder[], recipientName: string, branding: TenantBranding): string {
  const criticalReminders = reminders.filter(r => r.severity === 'critical');
  const warningReminders = reminders.filter(r => r.severity === 'warning');
  const infoReminders = reminders.filter(r => r.severity === 'info');

  const renderReminder = (reminder: Reminder) => `
    <tr>
      <td style="padding: 12px; border-bottom: 1px solid #eee;">
        ${getSeverityBadge(reminder.severity)}
      </td>
      <td style="padding: 12px; border-bottom: 1px solid #eee;">
        <strong>${reminder.title}</strong><br>
        <span style="color: #666; font-size: 13px;">${reminder.message}</span>
      </td>
      <td style="padding: 12px; border-bottom: 1px solid #eee; white-space: nowrap;">
        ${new Date(reminder.due_on).toLocaleDateString('en-US')}
      </td>
    </tr>
  `;

  const renderSection = (title: string, items: Reminder[], color: string) => {
    if (items.length === 0) return '';
    return `
      <div style="margin: 20px 0;">
        <h3 style="color: ${color}; margin-bottom: 10px; border-bottom: 2px solid ${color}; padding-bottom: 5px;">
          ${title} (${items.length})
        </h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f8f9fa;">
              <th style="padding: 10px; text-align: left; width: 100px;">Severity</th>
              <th style="padding: 10px; text-align: left;">Details</th>
              <th style="padding: 10px; text-align: left; width: 100px;">Due Date</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(renderReminder).join('')}
          </tbody>
        </table>
      </div>
    `;
  };

  return `
                    <tr>
                        <td style="padding: 30px;">
                            <p style="font-size: 16px; margin: 0 0 15px;">Hello ${recipientName},</p>
                            <p style="margin: 0 0 20px; color: #444;">You have <strong>${reminders.length}</strong> pending reminder${reminders.length !== 1 ? 's' : ''} that require your attention:</p>

                            <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                                <tr>
                                    ${criticalReminders.length > 0 ? `
                                    <td style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; border-radius: 0 8px 8px 0; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #dc2626;">${criticalReminders.length}</div>
                                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Critical</div>
                                    </td>
                                    ` : ''}
                                    ${warningReminders.length > 0 ? `
                                    <td style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 15px; border-radius: 0 8px 8px 0; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #f59e0b;">${warningReminders.length}</div>
                                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Warning</div>
                                    </td>
                                    ` : ''}
                                    ${infoReminders.length > 0 ? `
                                    <td style="background: #eff6ff; border-left: 4px solid #3b82f6; padding: 15px; border-radius: 0 8px 8px 0; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #3b82f6;">${infoReminders.length}</div>
                                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Info</div>
                                    </td>
                                    ` : ''}
                                </tr>
                            </table>

                            ${renderSection('Critical Reminders', criticalReminders, '#dc2626')}
                            ${renderSection('Warning Reminders', warningReminders, '#f59e0b')}
                            ${renderSection('Info Reminders', infoReminders, '#3b82f6')}

                            <div style="margin-top: 30px; text-align: center;">
                                <a href="https://${branding.slug}.portal.drive-247.com/reminders" style="display: inline-block; background: ${branding.accentColor}; color: white; padding: 12px 30px; border-radius: 6px; text-decoration: none; font-weight: 600;">
                                    View All Reminders
                                </a>
                            </div>
                        </td>
                    </tr>`;
}

function getNotificationType(severity: string): string {
  switch (severity) {
    case 'critical': return 'reminder_critical';
    case 'warning': return 'reminder_warning';
    default: return 'reminder_info';
  }
}

function getObjectLink(reminder: Reminder): string {
  switch (reminder.object_type) {
    case 'Vehicle': return `/vehicles/${reminder.object_id}`;
    case 'Rental': return `/rentals/${reminder.object_id}`;
    case 'Customer': return `/customers/${reminder.object_id}`;
    case 'Fine': return `/fines/${reminder.object_id}`;
    case 'Integration': return '/settings?tab=integrations';
    default: return '/reminders';
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Starting reminder notifications...');

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const today = new Date().toISOString().split('T')[0];
    let notificationsCreated = 0;
    let emailsSent = 0;

    // Get pending reminders that need to be sent today (remind_on <= today)
    const { data: pendingReminders, error: remindersError } = await supabase
      .from('reminders')
      .select('*, tenant_id')
      .eq('status', 'pending')
      .lte('remind_on', today)
      .order('severity', { ascending: true }) // critical first
      .order('due_on', { ascending: true });

    if (remindersError) {
      throw remindersError;
    }

    if (!pendingReminders || pendingReminders.length === 0) {
      console.log('No pending reminders to process');
      return new Response(JSON.stringify({
        success: true,
        message: 'No pending reminders',
        notificationsCreated: 0,
        emailsSent: 0
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Found ${pendingReminders.length} pending reminders`);

    // Get admin users for in-app notifications, WITH their tenant.
    //
    // This query and the reminders query above both ran unscoped, and the loop
    // below crossed them — every reminder against every admin on the platform.
    // A tenant's admins were told which of ANOTHER tenant's vehicles had an
    // inspection due, by registration, and the digest below branded all of it
    // with whichever tenant happened to own pendingReminders[0].
    //
    // Scoped strictly by tenant. Users with a NULL tenant_id (super admins) are
    // deliberately excluded from this path: they have the admin dashboard, and
    // a NULL tenant cannot be matched to a reminder without re-opening the leak.
    const { data: adminUsers } = await supabase
      .from('app_users')
      .select('id, email, name, tenant_id')
      .in('role', ['admin', 'head_admin'])
      .eq('is_active', true)
      .not('tenant_id', 'is', null);

    type AdminUser = { id: string; email: string | null; name: string | null; tenant_id: string };
    const adminsByTenant = new Map<string, AdminUser[]>();
    for (const admin of (adminUsers || []) as AdminUser[]) {
      if (!admin.tenant_id) continue;
      const list = adminsByTenant.get(admin.tenant_id) ?? [];
      list.push(admin);
      adminsByTenant.set(admin.tenant_id, list);
    }

    // Create in-app notifications for each reminder
    for (const reminder of pendingReminders) {
      for (const admin of (adminsByTenant.get(reminder.tenant_id) || [])) {
        // Check if notification already exists for this reminder
        const { data: existingNotification } = await supabase
          .from('notifications')
          .select('id')
          .eq('user_id', admin.id)
          .contains('metadata', { reminder_id: reminder.id })
          .single();

        if (!existingNotification) {
          const { error: notificationError } = await supabase
            .from('notifications')
            .insert({
              user_id: admin.id,
              title: reminder.title,
              message: reminder.message,
              type: getNotificationType(reminder.severity),
              link: getObjectLink(reminder),
              metadata: {
                reminder_id: reminder.id,
                rule_code: reminder.rule_code,
                object_type: reminder.object_type,
                object_id: reminder.object_id,
                severity: reminder.severity,
                due_on: reminder.due_on
              },
              tenant_id: reminder.tenant_id
            });

          if (!notificationError) {
            notificationsCreated++;
          } else {
            console.error('Error creating notification:', notificationError);
          }
        }
      }

      // Update reminder status to 'sent' and set last_sent_at
      await supabase
        .from('reminders')
        .update({
          status: 'sent',
          last_sent_at: new Date().toISOString()
        })
        .eq('id', reminder.id);

      // Log the action
      await supabase
        .from('reminder_actions')
        .insert({
          reminder_id: reminder.id,
          action: 'sent',
          note: 'Notification sent via send-reminder-notifications function',
          tenant_id: reminder.tenant_id
        });
    }

    // Send one digest per tenant, to that tenant's own admins.
    //
    // Previously: one branding lookup from pendingReminders[0], then every
    // admin on the platform received a digest listing every tenant's reminders
    // under that one tenant's company name and logo.
    const remindersByTenant = new Map<string, typeof pendingReminders[number][]>();
    for (const reminder of pendingReminders) {
      if (!reminder.tenant_id) continue;
      const list = remindersByTenant.get(reminder.tenant_id) || [];
      list.push(reminder);
      remindersByTenant.set(reminder.tenant_id, list);
    }

    for (const [tenantId, tenantReminders] of remindersByTenant) {
      const admins = adminsByTenant.get(tenantId) || [];
      if (admins.length === 0 || tenantReminders.length === 0) continue;

      const branding = await getTenantBranding(tenantId, supabase);
      const criticalCount = tenantReminders.filter(r => r.severity === 'critical').length;
      const subject = `[${branding.companyName}] ${tenantReminders.length} Reminder${tenantReminders.length !== 1 ? 's' : ''} - ${
        criticalCount > 0 ? `${criticalCount} Critical` : 'Action Required'
      }`;

      for (const admin of admins) {
        if (!admin.email) continue;

        const emailContent = generateReminderEmailContent(tenantReminders, admin.name || 'Admin', branding);
        const html = wrapWithBrandedTemplate(emailContent, branding);
        const emailResult = await sendEmail(admin.email, subject, html, supabase, tenantId);

        if (emailResult?.success) {
          emailsSent++;
        }
      }
    }

    console.log(`Created ${notificationsCreated} in-app notifications, sent ${emailsSent} emails`);

    return new Response(JSON.stringify({
      success: true,
      remindersProcessed: pendingReminders.length,
      notificationsCreated,
      emailsSent
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in send-reminder-notifications:', error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
