# 42 Football Club Registration Website

## Overview
A full-stack football club registration and management system built for the 42 School network. Players can register for weekly games, and admins can manage the full event lifecycle.

## Tech Stack
- **Framework**: Next.js 15 (App Router) + React 19
- **Styling**: Tailwind CSS
- **Database**: PostgreSQL (Neon hosted)
- **Auth**: NextAuth.js v5 (Google, GitHub, 42 Intra OAuth)
- **State**: TanStack Query v5

## Key Features
- Player registration with time-windowed access (Sunday/Wednesday noon → Monday/Thursday close)
- Waitlist system beyond the main list size
- Automated team balancing with drag-and-drop assignment
- Admin dashboard with full player/ban/feedback/tournament management
- Configurable site settings (all previously hardcoded values are now dynamic)
- Announcement popup system for important updates
- Settings restore points for rollback protection

## Project Structure
```
app/                    # Next.js App Router pages and API routes
  api/
    admin/
      settings/         # Site settings CRUD + restore points
      ban/              # Ban management
      remove-player/    # Admin player removal
      ...
  rules/                # Game rules page (reads from settings)
  teams/                # Team management page
components/
  admin/
    AdminDashboard.tsx  # Main admin UI with tabs
    AdminSettings.tsx   # Settings editor (NEW)
    AdminRestorePoints.tsx # Restore point manager (NEW)
    BanDialog.tsx       # Ban dialog (now reads Tig durations from settings)
  pages/
    home.tsx            # Home/registration page (announcement + game info from settings)
    teams.tsx           # Teams page (reads default team config from settings)
  registration/
    BanRulesTable.tsx   # Tig ban table (reads values from settings)
  AnnouncementBanner.tsx # Dismissible announcement popup (NEW)
hooks/
  useSiteSettings.ts   # Hook to fetch live site settings (NEW)
  useQueries.ts        # All TanStack Query hooks
types/
  settings.ts          # SiteSettings and RestorePoint types (NEW)
  user.ts              # User/Player types and fallback constants
lib/utils/
  db.ts                # PostgreSQL connection pool
  adminLogger.ts       # Admin action logging utility
  allowed_times.tsx    # Time utilities (isGameDay etc.)
scripts/
  migrate-settings.sql # Migration to create site_settings and restore points tables (NEW)
```

## Database Tables
- `users` - OAuth users
- `accounts`, `sessions`, `verification_tokens` - NextAuth
- `players` - Active registrations
- `banned_users` - Ban records
- `admin_logs` - All admin action audit trail
- `feedback_submissions`, `feedback_votes` - Feedback system
- `tournament_award_votes` - Tournament voting
- `site_settings` - Single-row live configuration (NEW)
- `settings_restore_points` - Named config snapshots for rollback (NEW)

## Admin Settings (Configurable)
All these values are stored in `site_settings` and editable in the Admin Dashboard > Settings tab:
- **Game time** and **location**
- **Registration open/close hours** (UTC+4)
- **Main list size** (guaranteed spots) and **max players** (waitlist size derived)
- **Default number of teams** (2 or 3) and **default team size**
- **Game rules text** (shown on rules page)
- **Tig ban penalties** (cancel, cancel on game day, late short, late long, no-show)
- **Announcement** (text + active toggle) — shown as a dismissible popup on home page
- **Registration closed** toggle — overrides the time window to close sign-ups

## Restore Points
Admins can snapshot the current settings under a label. Any admin can restore from a saved snapshot. All creates, restores, and deletes are logged in `admin_logs`.

## Environment Variables Required
- `DATABASE_URL` - PostgreSQL connection string
- `NEXTAUTH_SECRET` - NextAuth secret
- `NEXTAUTH_URL` - Base URL
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- `GITHUB_ID` / `GITHUB_SECRET`
- `FT_CLIENT_ID` / `FT_CLIENT_SECRET` - 42 Intra OAuth
