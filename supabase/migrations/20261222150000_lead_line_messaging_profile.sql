-- The lead line's own Telnyx messaging profile (22 Dec 2026). Texts to UK
-- numbers go out under its sender name, "Drive247"; on Northwind's profile they
-- showed "Northwind". Replies reach lead-voice?step=sms.
alter table public.lead_outreach_settings add column if not exists lead_line_msg_profile_id text;
