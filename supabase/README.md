# Supabase Database Migrations

## Clean Up an Existing Database
If your database already has migrations `0001`–`0016` applied, run:
- `migrations/0017_clean_obsolete_objects.sql`

This updates `get_admin_event_stats(UUID)` and safely drops the obsolete legacy 5-day challenge tables (`challenges`, `challenge_submissions`), triggers, functions, and `event_participants.total_points` without touching active user, event, assignment, dare, gift, or notification records.

## Fresh Database Setup Order
Run the migrations in numeric order inside the Supabase SQL Editor:
1. `0001_initial_schema.sql` through `0014_secret_santa_redesign_workflow.sql`
2. `0016_registration_pair_allocation_workflow.sql`
3. `0017_clean_obsolete_objects.sql`
4. Optional organizer bootstrap: `0003_admin_bootstrap.sql`
