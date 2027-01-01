# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Application Commands
- `npm ci` - Install dependencies (preferred over npm install)
- `npm run dev` - Start development server on port 3000
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint

### Database Commands (Production/Development)
- `npm run db:init` - Create the full schema from `scripts/init-database.sql` (auth, registration, feedback); then run `db:migrate:site-config` and the `db:migrate:tournament-votes` / `db:migrate:ranked-votes` scripts
- `npm run db:setup` - Legacy setup; runs `db:migrate`, which creates only `players`, `money`, `expenses`, `inventory`, `banned_users` and `admin_logs`
- `npm run db:migrate` - Manual database migration
- `npm run db:migrate:auth` - Run authentication system migration
- `npm run db:migrate:feedback` - Run feedback system migration
- `npm run db:backup` - Create database backup
- `npm run db:restore <backup-file>` - Restore from backup
- `npm run db:status` - Check database status

### Testing Commands
- `npm test` - Run all tests (uses TEST_DATABASE_URL from .env.test)
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage report
- `npm run test:ci` - Run tests in CI mode
- `npm run test:db:setup` - Initialize test database schema
- `npm run test:db:seed` - Seed test database with sample data
- `npm run test:db:teardown` - Clean up test database

### Admin & Service Commands
- `npm run admin:manage` - Interactive admin role management tool
- `npm run service:setup` - Create service account for automated tasks (cron jobs)

**IMPORTANT:** See [docs/DATABASE_SEPARATION.md](docs/DATABASE_SEPARATION.md) for critical information about test/production database separation and safety mechanisms.

## Project Architecture

This is a Next.js 16 football club registration website using **App Router** architecture with **React Query** for data management.

### App Router Structure
- `app/layout.tsx` - Root layout with QueryProvider, ErrorBoundary, ThemeProvider, and analytics
- `app/page.tsx` - Main registration page (renders `components/pages/home.tsx`)
- `app/admin/page.tsx` - Admin dashboard for user management and banning
- `app/teams/page.tsx` - Team selection interface (button-based player assignment, auto-balance)
- `app/admin-logs/page.tsx` - Admin action logging interface
- `app/banned-players/page.tsx` - View and manage banned users
- `app/feedback/page.tsx` - Public feedback submission and voting interface
- `app/admin/feedback/page.tsx` - Admin feedback management and approval

### API Routes (App Router)
All API routes use Next.js 13+ App Router format with NextRequest/NextResponse:
- `app/api/register/route.ts` - Handle user registration/deletion with ban checking
- `app/api/users/route.ts` - Fetch registered users
- `app/api/allowed/route.ts` - Check if registration is currently allowed
- `app/api/verify/route.ts` - Probes the 42 API with a fixed login; does not check the caller
- `app/api/moneyDb/route.ts` - Financial tracking data
- `app/api/banned-users/route.ts` - Public banned users list
- `app/api/admin-logs/route.ts` - Admin action logs
- `app/api/feedback/route.ts` - Public feedback submission and retrieval (approved only)
- `app/api/feedback/vote/route.ts` - Vote on feedback submissions (upvote/downvote)
- `app/api/admin/` - Protected admin endpoints:
  - `auth/route.ts` - Reports whether the current NextAuth session has the admin role
  - `ban/route.ts` - Ban/unban users with logging
  - `banned/route.ts` - Admin-only banned users management
  - `users/route.ts` - Admin delete users
  - `users/verify/route.ts` - Toggle user verification status
  - `feedback/route.ts` - Admin feedback management (all submissions with user details)
  - `feedback/approve/route.ts` - Approve/reject feedback submissions
  - `feedback/status/route.ts` - Update feedback status (in_progress, completed)

### React Query Data Management
- **Provider Setup**: `providers/QueryProvider.tsx` with optimized caching and retry logic
- **Custom Hooks**: `hooks/useQueries.ts` - Centralized data fetching and mutations
- **Key Features**:
  - Automatic background refetching and caching
  - Mutations invalidate related queries on success (no optimistic updates)
  - Consistent loading states and error handling across all components
  - React Query DevTools for debugging (development only)

### Data Fetching Hooks
Located in `hooks/useQueries.ts`:
- `useUsers()` - Registered users with 30s stale time
- `useAllowedStatus()` - Registration status with 30s refetch interval
- `useBannedUsers()` - Public banned users list
- `useMoney()` - Financial tracking data with 5min cache
- `useAdminAuth()` - Admin authentication (no retry on failure)
- `useAdminLogs()` - Admin action logs with 30s cache
- `useAdminBanned()` - Admin banned users management
- `useFeedback(type?)` - Public approved feedback with optional type filter
- `useUserVotes()` - Current user's votes on feedback
- `useAdminFeedback(filters?)` - Admin view of all feedback with filters

### Mutation Hooks
All mutations automatically invalidate related queries:
- `useRegisterUser()` - User registration
- `useBanUser()` - Ban user with multi-cache invalidation
- `useUnbanUser()` - Unban user with logging
- `useAdminDeleteUser()` - Admin delete with logging
- `useVerifyUser()` - Toggle verification status
- `useSubmitFeedback()` - Submit new feedback (requires authentication)
- `useVoteFeedback()` - Vote on feedback (upvote/downvote)
- `useRemoveVote()` - Remove vote from feedback
- `useApproveFeedback()` - Admin approve/reject feedback
- `useUpdateFeedbackStatus()` - Admin update status (in_progress, completed)
- `useDeleteFeedback()` - Admin delete feedback submission

### Component Architecture
- `components/pages/` - Page components with React Query integration
- `components/` - Reusable components (ErrorBoundary, Skeleton, TeamExporter, ThemeToggle)
- `contexts/ThemeContext.tsx` - Light/dark theme management (client-side)
- `providers/QueryProvider.tsx` - React Query configuration and DevTools

### Styling & CSS Architecture

**Tailwind CSS v4** is used throughout the application with a mobile-first, utility-first approach.

#### CSS Files
- `styles/globals.css` - Tailwind v4 import, `@theme` colors, light/dark CSS variables, base styles, `.ds-field`, `.paper`, animations
- `components/home/home.module.css` - Home page styles (CSS module)

#### Theme Configuration
Theme lives in `styles/globals.css`: `@theme` defines the `ft-*` utilities and palette, and `:root` / `[data-theme="dark"]` define the theme-aware variables (`--bg-primary`, `--bg-card`, `--text-primary`, `--border-color`, ...). Read the values there. Tailwind v4 does not load `tailwind.config.js`, and its colors are out of date, so don't edit it or copy from it.

Identity: pitch green primary, training-bib orange accent, turf-green ink, on a crumpled-paper background.

#### Consistent Design Patterns

**Page Layout Structure** (use this for all pages):
```tsx
<div className="min-h-screen flex flex-col paper">
  <Navbar />
  <main className="flex-1 pt-24 pb-8 px-4 md:px-8">
    <div className="max-w-6xl mx-auto"> {/* or max-w-7xl for wider pages */}
      {/* Page content */}
    </div>
  </main>
  <Footer />
</div>
```

**Buttons**: use `Button` / `IconButton` from `components/ui/Button.tsx` with `variant` (`primary`, `accent`, `secondary`, `danger`, `ghost`, `success`, `outline`), `size` (`sm`, `md`, `lg`), `loading` and `icon`.

**Card Styles**:
```tsx
// Standard card
className="rounded-lg shadow-[0_1px_2px_var(--shadow)] p-6"
style={{ backgroundColor: 'var(--bg-card)' }}

// Card with header
<div className="rounded-lg shadow-[0_1px_2px_var(--shadow)] overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
  <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--border-color)' }}>
    <h3 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>Title</h3>
  </div>
  <div className="p-6">{/* Content */}</div>
</div>
```

**Table Styles**:
```tsx
<div className="rounded-lg shadow-[0_1px_2px_var(--shadow)] overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
  <div className="overflow-x-auto">
    <table className="w-full">
      <thead style={{ backgroundColor: 'var(--bg-secondary)' }}>
        <tr>
          <th className="px-4 py-3 text-left font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Header
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-b" style={{ borderColor: 'var(--border-color)' }}>
          <td className="px-4 py-3" style={{ color: 'var(--text-primary)' }}>Content</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
```

**Form fields**: use `Input`, `Textarea` and `Select` from `components/ui/Input.tsx` (they handle label, error, helper text and the `.ds-field` style).

**Loading States with Skeleton Screens**:
```tsx
import { Skeleton, TableRowSkeleton, FeedbackCardSkeleton, TeamCardSkeleton, PlayerListSkeleton } from '../Skeleton';

// Use skeleton screens for table loading
{isLoading && (
  <div className="rounded-lg shadow-[0_1px_2px_var(--shadow)] overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
    <table className="w-full">
      <thead style={{ backgroundColor: 'var(--bg-secondary)' }}>
        <tr>
          <th className="px-4 py-3"><Skeleton width="60%" height={20} /></th>
          <th className="px-4 py-3"><Skeleton width="60%" height={20} /></th>
        </tr>
      </thead>
      <tbody>
        <TableRowSkeleton columns={5} rows={8} />
      </tbody>
    </table>
  </div>
)}

// Use specialized skeletons for different content types
{isLoading && <FeedbackCardSkeleton count={4} />}
{isLoading && <TeamCardSkeleton count={3} />}
{isLoading && <PlayerListSkeleton count={21} />}
```

**Mobile Navigation**:
- Fixed navbar at top with `fixed top-0 left-0 right-0 z-50`
- Hamburger menu on mobile (< 768px)
- Slide-out drawer with overlay
- All pages have `pt-24` on main content to account for fixed navbar

#### Responsive Breakpoints
- `sm:` - 640px (small tablets)
- `md:` - 768px (tablets)
- `lg:` - 1024px (laptops)
- `xl:` - 1280px (desktops)

#### Color Coding by Feature
- **Team 1**: blue (blue-500, blue-600)
- **Team 2**: green (green-500, green-600)
- **Team 3**: orange (orange-500, orange-600)
- **Verified/Success**: green-600
- **Error/Delete**: red-600
- **Warning/Accent**: ft-accent (orange)
- **Paid status**: var(--paid-bg) light green
- **Unpaid/Waitlist**: var(--unpaid-bg) light orange

#### Best Practices
1. **Always use theme-aware CSS variables** for backgrounds and text colors (not hardcoded colors)
2. **Use Tailwind utilities** for spacing, sizing, and layout
3. **Use inline styles with CSS variables** for theme-specific colors
4. **Use the `components/ui` Button and field components** for consistency across all pages
5. **Use Skeleton components** for loading states instead of spinners
6. **Keep the layout structure** (min-h-screen, flex, flex-col, pt-24)
7. **Make all tables responsive** with overflow-x-auto wrapper

### Utility Functions
Centralized in `lib/utils/`:
- `db.ts` - PostgreSQL connection pool
- `adminLogger.ts` - Admin action logging system
- `verify_login.tsx` - 42 API integration for user verification
- `allowed_times.tsx` - Time-based registration control logic; windows come from the site config
- `lib/config/defaults.ts` and `lib/config/server.ts` - Site config: game days, registration windows, player limits (default 21 guaranteed, 40 max), team sizes and ban durations, editable in admin settings. Read limits from here; `player_limit.tsx` and the constants in `types/user.ts` are deprecated

### Database Schema
PostgreSQL database with tables:

**Core Registration Tables:**
- `players` - User registrations (name, intra, verified, created_at, user_id)
- `money` - Payment tracking with status
- `expenses` - Expense management
- `inventory` - Inventory management
- `banned_users` - User ban system with reason, duration, timestamps, and user_id
- `admin_logs` - Admin action logging with full audit trail and performed_by_user_id

**NextAuth.js Authentication Tables:**
- `users` - Authenticated users with role-based access (id, name, email, role, createdAt, updatedAt)
- `accounts` - OAuth provider accounts linked to users (supports 42 Intra OAuth)
- `sessions` - Active user sessions with expiration tracking
- `verification_tokens` - Email verification tokens

**Feedback System Tables:**
- `feedback_submissions` - Feature requests, bug reports, and user feedback (type, title, description, status, is_approved, user_id, approved_by_user_id, timestamps)
- `feedback_votes` - User votes on approved feedback (feedback_id, user_id, vote_type)

**Database Relationships:**
- `players.user_id` → `users.id` (links football registrations to authenticated accounts)
- `banned_users.user_id` → `users.id` (links bans to user accounts)
- `admin_logs.performed_by_user_id` → `users.id` (tracks which admin performed actions)
- `feedback_submissions.user_id` → `users.id` (links feedback to submitters)
- `feedback_submissions.approved_by_user_id` → `users.id` (tracks which admin approved)
- `feedback_votes.user_id` → `users.id` (tracks who voted)
- `feedback_votes.feedback_id` → `feedback_submissions.id` (links votes to feedback)

### Key Features
- **Time-based Registration**: Configurable windows; default opens Sunday/Wednesday 12 PM and closes 10 PM the next day (game day)
- **Player Limit**: 21 guaranteed spots with waitlist system
- **42 Intra Integration**: OAuth2 validation against 42 API
- **Admin Panel**: User management with ban/unban for users with `role = 'admin'`
- **Team Management**: 2 or 3 teams (default 3 of 7) with star ratings and auto-balance
- **Real-time Updates**: React Query auto-syncing with background refetch
- **Toast Notifications**: Consistent user feedback across all operations
- **PDF Export**: Generate team sheets and player lists
- **Responsive Design**: Mobile-first approach with light/dark themes
- **Feedback System**: User feedback submission with admin approval workflow and voting

### Feedback System

The feedback system allows authenticated users to submit feature requests, bug reports, and general feedback. All submissions require admin approval before becoming publicly visible, and approved submissions can be voted on by other users.

**Key Features:**
- **Three Submission Types**: Feature requests, bug reports, and general feedback
- **Admin Approval Workflow**: All submissions start in "pending" status and require admin approval
- **Privacy Controls**: Submitter name and email are only visible to admins
- **Voting System**: Users can upvote or downvote approved submissions (one vote per user)
- **Status Tracking**: Admins can mark submissions as pending, approved, rejected, in_progress, or completed
- **Vote Scoring**: Submissions are ranked by vote score (upvotes - downvotes)

**User Workflow:**
1. Navigate to `/feedback` page
2. Click "Submit Feedback" (requires authentication)
3. Select type (feature/bug/feedback), enter title and description
4. Submit for admin review
5. Vote on approved submissions (upvote/downvote)
6. View submissions filtered by type

**Admin Workflow:**
1. Navigate to `/admin/feedback` page (admin only)
2. Review pending submissions with full user details
3. Approve or reject submissions
4. Update status for approved items (in_progress, completed)
5. Delete inappropriate submissions
6. All actions are logged to `admin_logs` table

**Database Migration:**
```bash
npm run db:migrate:feedback
```

This creates the `feedback_submissions` and `feedback_votes` tables with proper foreign key relationships to the `users` table.

### Authentication & Authorization
- **NextAuth.js Integration**: Full OAuth2 authentication system with 42 Intra, Google and GitHub providers
- **Role-Based Access Control**: `users.role` is `user`, `admin` or `service`; `session.user.isAdmin` is derived from it
- **Admin Management**: Interactive CLI tool (`npm run admin:manage`) to promote/demote admins
- **Session Management**: Secure session tracking with automatic expiration
- **User Verification**: 42 intra API OAuth2 flow with automatic name resolution
- **Ban System**: Time-based banning with predefined durations and custom reasons
- **Admin Logging**: All admin actions automatically logged with user tracking via `performed_by_user_id`
- **Database Migration**: Automated migration scripts to link legacy data with auth system

### Environment Variables Required
- `DATABASE_URL` - PostgreSQL connection string
- `SERVICE_ACCOUNT_USER_ID` - Service account user ID for automated tasks (generated by `npm run service:setup`)
- `SERVICE_API_KEY` - Secure API key for cron jobs and automated operations (generated by `npm run service:setup`)
- `UID` and `APP_SEC` - 42 API credentials for intra validation
- `NEXTAUTH_URL` and `NEXTAUTH_SECRET` - NextAuth configuration
- `FT_CLIENT_ID`/`FT_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `GITHUB_ID`/`GITHUB_SECRET` - OAuth sign-in providers
- `CRON_SECRET` - Authorizes `/api/cron/reset-players`
- `RESEND_API_KEY` and `NOTIFICATION_FROM_EMAIL` - Waitlist notification emails (optional)

### Service Account System

The application uses a dedicated service account for automated tasks (cron jobs, scheduled resets). This provides:
- **Full audit trail**: All automated actions logged to `admin_logs` table
- **Secure authentication**: API key-based authentication instead of shared secrets
- **Easy key rotation**: Change keys without modifying cron jobs
- **Proper authorization**: Uses database user accounts with `role='service'`

**Setup:**
1. Run `npm run service:setup` to create the service account and generate API key
2. Add `SERVICE_ACCOUNT_USER_ID` and `SERVICE_API_KEY` to your `.env` file
3. Configure your cron job to use the API key (see `docs/SERVICE_ACCOUNT_SETUP.md`)

**API Endpoint:**
- `DELETE /api/register` - Reset player list (requires `x-api-key` header)
  - Empty body: Resets entire player list
  - With `{intra: "username"}`: Deletes specific user
  - All actions are logged to `admin_logs` with service account attribution

**Documentation:** See `docs/SERVICE_ACCOUNT_SETUP.md` for complete setup guide including:
- Initial configuration
- Cron job examples (curl, GitHub Actions, Vercel Cron)
- API key rotation
- Troubleshooting

### Development Notes
- **Data Fetching**: All components use React Query hooks from `hooks/useQueries.ts`
- **Client Components**: Use 'use client' directive for any component using hooks or browser APIs
- **Error Handling**: React Query provides consistent error states; components handle UI feedback
- **Loading States**: All mutations show loading indicators to prevent double-submission
- **Cache Strategy**:
  - Users: 30s stale time with immediate invalidation on mutations
  - Admin data: 30s-1min cache with automatic invalidation
  - Static data: 5min cache (money, verification status)
- **Registration Logic**: Time windows controlled by `lib/utils/allowed_times.tsx` from the site config
- **Ban Management**: Predefined reasons with auto-calculated durations in admin interface
- **Toast System**: Centralized user feedback with auto-dismiss and manual close options

## Database Management

Use the scripts in the `scripts/` directory for database operations. The automated setup script handles table creation and initial configuration. All admin actions are automatically logged to the `admin_logs` table for audit purposes.

### Admin Role Management

The `scripts/manage_admins.ts` tool provides an interactive CLI for managing admin roles:

```bash
npm run admin:manage
```

**Features:**
1. **List all users** - View all registered users with their admin status
2. **Promote to admin** - Grant admin privileges to any user
3. **Remove admin** - Revoke admin privileges from a user

The tool directly modifies the `users.role` field in the database. Use this to manage who has access to protected admin endpoints.

### Authentication Migration

If upgrading from a pre-auth version of the system, run the migration:

```bash
npm run db:migrate:auth
```

This creates the NextAuth.js tables (`users`, `accounts`, `sessions`, `verification_tokens`) and adds foreign key columns to existing tables (`players.user_id`, `banned_users.user_id`, `admin_logs.performed_by_user_id`).