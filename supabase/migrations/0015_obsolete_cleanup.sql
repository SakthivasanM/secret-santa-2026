-- ============================================================================
-- Secret Santa 2026 - Separate Obsolete Objects Cleanup Script (REVIEW ONLY)
-- ============================================================================
-- IMPORTANT:
--   DO NOT EXECUTE automatically! Run only AFTER verifying 0014 works end-to-end
--   and only if you no longer need legacy multi-day challenge history or old RPCs.
--
-- Pre-cleanup dependency checks (run these SELECTs first):
--   1. Check existing rows in legacy tables before deciding whether to archive/drop:
--      SELECT COUNT(*) FROM public.challenges;
--      SELECT COUNT(*) FROM public.challenge_submissions;
--   2. Check no active views/triggers still depend on objects below:
--      SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace
--        AND proname IN ('admin_get_challenge_submissions', 'get_my_participant_points');
--
-- Rollback plan:
--   - Before dropping `challenges` or `challenge_submissions`, export via pg_dump
--     or `CREATE TABLE archive_challenges AS TABLE public.challenges;`
--   - Old RPC definitions can be restored verbatim from 0006_security_remediation_and_rpcs.sql.
-- ============================================================================

BEGIN;

-- 1. Drop obsolete RPCs replaced by 0014 sequential workflow RPCs
DROP FUNCTION IF EXISTS public.admin_get_challenge_submissions(UUID);
DROP FUNCTION IF EXISTS public.get_my_participant_points(UUID);
DROP FUNCTION IF EXISTS public.seed_default_challenges();

-- 2. OPTIONAL (Uncomment ONLY after exporting/archiving any legacy challenge data):
-- DROP TABLE IF EXISTS public.challenge_submissions;
-- DROP TABLE IF EXISTS public.challenges;

COMMIT;
