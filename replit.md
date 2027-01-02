# 42 Football Club Registration Website

## Overview
A full-stack football club registration and management system built for the 42 School network. Players can register for weekly games, and admins can manage the full event lifecycle.

## Tech Stack
- **Framework**: Next.js 16 (App Router) + React 19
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
- Config snapshots for rollback protection

## Project Structure
```
app/                    # Next.js App Router pages and API routes
  api/
    admin/
      config/           # Site config + snapshots
      ban/              # Ban management
      remove-player/    # Admin player removal
      ...
  rules/                # Game rules page (reads from site config)
  teams/                # Team management page
components/
  admin/
    AdminDashboard.tsx  # Main admin UI with tabs
    AdminSettings.tsx   # Site config editor and snapshots
    BanDialog.tsx       # Ban dialog (reads TIG durations from site config)
  pages/
    home.tsx            # Home/registration page (game info from site config)
    teams.tsx           # Teams page (reads default team config from site config)
  registration/
    BanRulesTable.tsx   # Tig ban table (reads values from site config)
  AnnouncementPopup.tsx # Announcement popup
contexts/
  SiteConfigContext.tsx # useConfig() hook for client components
hooks/
  useQueries.ts        # All TanStack Query hooks
types/
  user.ts              # User/Player types and fallback constants
lib/config/
  defaults.ts          # SiteConfig type and defaults
  server.ts            # getSiteConfig() for server code
lib/utils/
  db.ts                # PostgreSQL connection pool
  adminLogger.ts       # Admin action logging utility
  allowed_times.tsx    # Time utilities (isGameDay etc.)
scripts/
  migrate_site_config.ts # Creates site_config and site_config_snapshots
```

## Database Tables
- `users` - OAuth users
- `accounts`, `sessions`, `verification_tokens` - NextAuth
- `players` - Active registrations
- `banned_users` - Ban records
- `admin_logs` - All admin action audit trail
- `feedback_submissions`, `feedback_votes` - Feedback system
- `tournament_award_votes` - Tournament voting
- `site_config` - Single-row live configuration (JSON)
- `site_config_snapshots` - Config snapshots for rollback

## Admin Settings (Configurable)
All these values are stored in `site_config` and editable in the Admin Dashboard > Settings tab:
- **Game days and times**, **location** and **timezone offset**
- **Registration windows** (open/close hour per day)
- **Guaranteed spots**, **max players** and **grace period**
- **Default number of teams** (2 or 3) and **players per team** for each mode
- **Game rules text** (shown on rules page)
- **TIG ban durations** and thresholds (cancel, cancel on game day, not ready, late, no-show)
- **Announcement** popup shown on the home page
- **Registration force-closed** toggle, which overrides the registration windows

## Config Snapshots
A snapshot is saved automatically before every config change, and admins can create named ones. Any admin can restore a snapshot from the Settings tab. Config updates, restores and named snapshots are logged in `admin_logs`.

## Environment Variables Required
- `DATABASE_URL` - PostgreSQL connection string
- `NEXTAUTH_SECRET` - NextAuth secret
- `NEXTAUTH_URL` - Base URL
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- `GITHUB_ID` / `GITHUB_SECRET`
- `FT_CLIENT_ID` / `FT_CLIENT_SECRET` - 42 Intra OAuth
