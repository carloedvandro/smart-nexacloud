-- Vincula yrwentechnology@gmail.com como administrador da empresa APSP.
DO $$
DECLARE _uid uuid; _company uuid;
BEGIN
  SELECT id INTO _company FROM public.companies WHERE name ILIKE 'APSP%' ORDER BY created_at LIMIT 1;
  SELECT id INTO _uid FROM public.profiles WHERE lower(email) = 'yrwentechnology@gmail.com' LIMIT 1;
  IF _company IS NULL OR _uid IS NULL THEN
    RAISE NOTICE 'empresa ou usuário não encontrado';
    RETURN;
  END IF;
  UPDATE public.profiles SET company_id = _company, is_active = true WHERE id = _uid;
  INSERT INTO public.user_roles (user_id, company_id, role)
  VALUES (_uid, _company, 'ADMIN')
  ON CONFLICT (user_id, role) DO UPDATE SET company_id = EXCLUDED.company_id;
  UPDATE public.company_invites SET status = 'ACCEPTED', accepted_by = _uid, accepted_at = now(), updated_at = now()
   WHERE company_id = _company AND lower(email) = 'yrwentechnology@gmail.com' AND status = 'PENDING';
  INSERT INTO public.audit_logs (company_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (_company, _uid, 'LINK_COMPANY_MEMBER', 'profile', _uid, '{"role":"ADMIN","source":"manual_fix"}'::jsonb);
END $$;
