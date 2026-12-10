-- First-login onboarding tour (docs/learning/28-onboarding-pruvodce.md)
--
-- NULL = the user hasn't finished or skipped the tour yet → the app starts it after login.
-- Set by the user themself (profiles_self_update RLS already allows it). Replay from Help
-- doesn't touch it. Existing users are NOT backfilled: everyone sees the tour once.
-- Idempotent.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;
