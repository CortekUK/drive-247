-- feat-023: Texts and calls through Telnyx.
--
-- Decided 10 Dec 2026: every company sends texts and takes calls through its OWN
-- Telnyx account (bring-your-own, exactly like Twilio: Telnyx bills the company).
-- A company still on its old Twilio connection keeps Twilio until it connects
-- Telnyx (Ghulam: "aap ye change sab kay liye kro").
--
-- The provider-neutral switches keep their old names and mean the same thing on
-- both providers, so the booking site, SMS consent, legal pages, lockbox and
-- every notify-* sender keep working without a change:
--   integration_twilio_sms         texts are on
--   twilio_phone_number            the business number (Twilio OR Telnyx)
--   twilio_voice_enabled           calling is on
--   twilio_connection_verified_at  when the connection was last checked
-- Everything Telnyx-only lives in the new telnyx_* columns below. Secrets (the
-- company's API key and the per-company webhook token) live in Vault, reachable
-- only through the service_role RPCs at the bottom, like twilio_get_secrets().
--
-- Additive only. Rollback: 20261210120000_telnyx_v2.rollback.sql.txt

BEGIN;

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS telnyx_api_key_vault_id uuid,
  ADD COLUMN IF NOT EXISTS telnyx_webhook_token_vault_id uuid,
  ADD COLUMN IF NOT EXISTS telnyx_public_key text,
  ADD COLUMN IF NOT EXISTS telnyx_account_label text,
  ADD COLUMN IF NOT EXISTS telnyx_phone_number_id text,
  ADD COLUMN IF NOT EXISTS telnyx_messaging_profile_id text,
  ADD COLUMN IF NOT EXISTS telnyx_texml_app_id text,
  ADD COLUMN IF NOT EXISTS telnyx_credential_connection_id text,
  ADD COLUMN IF NOT EXISTS telnyx_outbound_voice_profile_id text,
  ADD COLUMN IF NOT EXISTS telnyx_sip_subdomain text;

COMMENT ON COLUMN public.tenants.telnyx_api_key_vault_id IS
  'feat-023: vault.secrets id of the company''s own Telnyx API key. Read via telnyx_get_secrets() (service_role only).';
COMMENT ON COLUMN public.tenants.telnyx_webhook_token_vault_id IS
  'feat-023: vault.secrets id of the random token carried in every Telnyx webhook URL for this company.';
COMMENT ON COLUMN public.tenants.telnyx_public_key IS
  'feat-023: optional Telnyx account public key (Ed25519, base64). When set, webhook signatures are checked too. Not a secret.';
COMMENT ON COLUMN public.tenants.telnyx_phone_number_id IS
  'feat-023: Telnyx id of the business number. The number itself is in twilio_phone_number (provider-neutral).';
COMMENT ON COLUMN public.tenants.telnyx_messaging_profile_id IS 'feat-023: Telnyx messaging profile Drive247 created for this company.';
COMMENT ON COLUMN public.tenants.telnyx_texml_app_id IS 'feat-023: Telnyx TeXML application that answers this company''s calls.';
COMMENT ON COLUMN public.tenants.telnyx_credential_connection_id IS 'feat-023: Telnyx credential connection the browser phones register on.';
COMMENT ON COLUMN public.tenants.telnyx_outbound_voice_profile_id IS 'feat-023: Telnyx outbound voice profile used for calls out.';
COMMENT ON COLUMN public.tenants.telnyx_sip_subdomain IS 'feat-023: SIP subdomain of the TeXML application; browser calls out are dialled to it.';

-- One browser-phone login per staff member per company.
CREATE TABLE IF NOT EXISTS public.telnyx_voice_credentials (
  app_user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  credential_id text NOT NULL,
  sip_username text NOT NULL,
  connection_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, app_user_id)
);
COMMENT ON TABLE public.telnyx_voice_credentials IS
  'feat-023: Telnyx telephony credential per staff member, used to ring their browser (<Sip>sip:{sip_username}@sip.telnyx.com</Sip>). service_role only.';
CREATE INDEX IF NOT EXISTS telnyx_voice_credentials_tenant_idx ON public.telnyx_voice_credentials (tenant_id);
ALTER TABLE public.telnyx_voice_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telnyx_voice_credentials FROM anon, authenticated;
GRANT ALL ON public.telnyx_voice_credentials TO service_role;

-- Which provider carried each text, for the delivery log.
ALTER TABLE public.sms_message_log ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'twilio';
-- Which provider carried each call.
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'twilio';

-- p_kind: 'api_key' | 'webhook_token'. A NULL or empty p_value deletes it.
CREATE OR REPLACE FUNCTION public.telnyx_set_secret(p_tenant_id uuid, p_kind text, p_value text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, extensions
AS $$
DECLARE
  v_existing uuid;
  v_new uuid;
BEGIN
  IF p_kind = 'api_key' THEN
    SELECT telnyx_api_key_vault_id INTO v_existing FROM public.tenants WHERE id = p_tenant_id;
  ELSIF p_kind = 'webhook_token' THEN
    SELECT telnyx_webhook_token_vault_id INTO v_existing FROM public.tenants WHERE id = p_tenant_id;
  ELSE
    RAISE EXCEPTION 'telnyx_set_secret: unknown kind %', p_kind;
  END IF;

  IF p_value IS NULL OR p_value = '' THEN
    v_new := NULL;
    IF v_existing IS NOT NULL THEN DELETE FROM vault.secrets WHERE id = v_existing; END IF;
  ELSIF v_existing IS NULL THEN
    SELECT vault.create_secret(p_value, 'telnyx_' || p_kind || '_' || p_tenant_id::text || '_' || gen_random_uuid()::text)
      INTO v_new;
  ELSE
    PERFORM vault.update_secret(v_existing, p_value);
    v_new := v_existing;
  END IF;

  IF p_kind = 'api_key' THEN
    UPDATE public.tenants SET telnyx_api_key_vault_id = v_new WHERE id = p_tenant_id;
  ELSE
    UPDATE public.tenants SET telnyx_webhook_token_vault_id = v_new WHERE id = p_tenant_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.telnyx_get_secrets(p_tenant_id uuid)
RETURNS TABLE(api_key text, webhook_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, extensions
AS $$
DECLARE
  v_key uuid;
  v_token uuid;
BEGIN
  SELECT telnyx_api_key_vault_id, telnyx_webhook_token_vault_id
    INTO v_key, v_token
    FROM public.tenants WHERE id = p_tenant_id;
  RETURN QUERY SELECT
    (SELECT s.decrypted_secret FROM vault.decrypted_secrets s WHERE s.id = v_key),
    (SELECT s.decrypted_secret FROM vault.decrypted_secrets s WHERE s.id = v_token);
END;
$$;

REVOKE ALL ON FUNCTION public.telnyx_set_secret(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telnyx_get_secrets(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telnyx_set_secret(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.telnyx_get_secrets(uuid) TO service_role;

COMMIT;
