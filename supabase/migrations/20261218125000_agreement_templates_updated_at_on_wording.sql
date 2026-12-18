-- feat-031 (agreements QA, issue 2): making another template the default
-- changed the OLD default's "Last updated" date, because this trigger stamped
-- updated_at on every update, including the is_active flip. "Last updated"
-- should mean the wording or name changed. Status and default changes no
-- longer move it; an explicit updated_at in the update is still kept.
CREATE OR REPLACE FUNCTION public.update_agreement_templates_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.template_content IS DISTINCT FROM OLD.template_content
     OR NEW.template_name IS DISTINCT FROM OLD.template_name THEN
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$function$;
