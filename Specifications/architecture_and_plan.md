# PlaTo — Architecture & Implementation Plan

## 1. Consolidated Design Decisions

Summary of all answers from the discovery phase:

| # | Decision | Answer |
|---|----------|--------|
| Q1 | Tech stack | Claude to recommend (see Section 2) |
| Q2 | Deployment | Docker |
| Q3 | Repo structure | Monorepo |
| Q4 | Authentication | Custom auth system |
| Q5 | Real-time | Polling/email only (no WebSockets) |
| Q6 | SuperAdmin bootstrap | DB seed |
| Q7 | Business→Location | 1:1 (location belongs to exactly one business) |
| Q8 | User↔Business | Users can belong to multiple businesses |
| Q9 | Location Admin appointment | By Business Admin; Business Admin can also be Location Admin |
| Q10 | Employee↔Location | Multiple locations; assigned by Location Admin or Business Admin |
| Q11 | Employees without accounts | Supported — admin-managed, can be linked to user account later |
| Q12 | Interval splitting | Max deployment duration = max slot length; windows split accordingly |
| Q13 | Remainder intervals | Allowed (e.g., 3h window / 2h max → 2h + 1h) |
| Q14 | Max deployments/day | Per location (not global) |
| Q15 | Cross-location scheduling | Yes — engine considers all locations for hours & conflicts |
| Q16 | Auto-assign priority | 1. Critical intervals, 2. Fewest alternatives, 3. Even workload |
| Q17 | Released week editing | Admins can edit; stays Released with modification date; audit log |
| Q18 | Week start day | Configurable per location: Monday or Sunday |
| Q19 | Vacation granularity | Half-days and partial days supported |
| Q20 | Absence approval | Immediately effective (no approval workflow) |
| Q21 | Conflict resolution | Stays assigned with warning flag; manual resolution |
| Q22 | Absence types | Configurable per location by Location Admin |
| Q23 | Notifications | Email only (no in-app) |
| Q24 | Email service | SMTP |
| Q25 | PDF export | Functional layout; design TBD later |
| Q26 | Public visibility | Public URL, no names, staffed/unstaffed only |
| Q27 | Internal visibility | All employees at the location |
| Q28 | GDPR | Not for now |
| Q29 | Build approach | Logical feature blocks (screens/modules) |
| Q30 | i18n | German + English |
| Q31 | Mobile | Responsive/mobile-friendly |
| Q32 | Data migration | Fresh start |
| F1 | Unlinked employees | Admin-only visibility; can be linked to user later |
| F2 | Week start options | Monday or Sunday only |
| F3 | Schedule history | Audit log (who changed what, when) |
| F4 | Cross-business visibility | Configurable per business (Business Admin setting) |
| F5 | Absence type config | Per location, by Location Admin |
| F6 | Alert mechanism | Email only — no in-app badges/inbox |

---

## 2. Technology Stack Recommendation

### Why This Stack

The requirements call for: complex relational data (roles, locations, schedules), a responsive drag-and-drop UI, i18n, Docker deployment, custom auth, and SMTP email. Here is the recommended stack:

### Frontend
- **React 18** with **TypeScript** — Best ecosystem for drag-and-drop (dnd-kit), large community, excellent TypeScript support
- **Vite** — Fast build tooling
- **Tailwind CSS** + **shadcn/ui** — Rapid, consistent, responsive UI with built-in dark mode support
- **React Router v7** — Client-side routing
- **TanStack Query (React Query)** — Server state management with polling support
- **react-i18next** — Internationalization (DE/EN)
- **@dnd-kit** — Accessible drag-and-drop for scheduling
- **react-hook-form + zod** — Form management and validation

### Backend
- **Node.js** with **NestJS** + **TypeScript** — Structured, modular framework with built-in validation, guards (auth), and decorators; shares TypeScript with frontend
- **Prisma** — Type-safe ORM with excellent migration support and auto-generated types
- **PostgreSQL** — Robust relational DB for complex scheduling queries, interval operations, and audit logs
- **Passport.js** — Custom auth strategy (JWT-based)
- **Nodemailer** — SMTP email sending
- **PDFKit** or **@react-pdf/renderer** — PDF generation (server-side)

### Shared
- **TypeScript** end-to-end — Shared types between frontend and backend
- **zod** — Shared validation schemas

### Infrastructure
- **Docker Compose** — Multi-container setup (app + DB)
- **Nginx** — Reverse proxy (serves frontend, proxies API)

### Monorepo Structure
```
PlaTo/
├── Specifications/           # Requirements & planning docs
├── packages/
│   ├── shared/               # Shared types, validators, constants
│   │   ├── src/
│   │   │   ├── types/        # TypeScript interfaces & types
│   │   │   ├── validators/   # Zod schemas
│   │   │   └── constants/    # Shared constants (roles, etc.)
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── backend/              # NestJS API
│   │   ├── src/
│   │   │   ├── modules/      # Feature modules (auth, users, locations, scheduling, etc.)
│   │   │   ├── common/       # Guards, decorators, filters, pipes
│   │   │   ├── config/       # App configuration
│   │   │   └── main.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts       # SuperAdmin seed
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── frontend/             # React SPA
│       ├── src/
│       │   ├── components/   # Reusable UI components
│       │   ├── pages/        # Route-level page components
│       │   ├── hooks/        # Custom React hooks
│       │   ├── services/     # API client functions
│       │   ├── i18n/         # Translation files (de, en)
│       │   ├── stores/       # Client state (if needed)
│       │   └── main.tsx
│       ├── package.json
│       └── tsconfig.json
├── docker-compose.yml
├── Dockerfile.backend
├── Dockerfile.frontend
├── nginx.conf
├── package.json              # Root workspace config
├── tsconfig.base.json
└── CLAUDE.md
```

---

## 3. High-Level Architecture

```
┌─────────────────────────────────────────────────────┐
│                    BROWSER                           │
│  React SPA (Vite + TypeScript)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────────┐ │
│  │  Auth    │ │  Admin   │ │  Scheduling View     │ │
│  │  Pages   │ │  Pages   │ │  (Drag & Drop)       │ │
│  └──────────┘ └──────────┘ └──────────────────────┘ │
│                      │ REST API (JSON)               │
└──────────────────────┼───────────────────────────────┘
                       │
         ┌─────────────┼─────────────┐
         │         NGINX             │
         │   (Reverse Proxy)         │
         └─────────────┼─────────────┘
                       │
┌──────────────────────┼───────────────────────────────┐
│              NestJS Backend                           │
│  ┌──────────────────────────────────────────────┐    │
│  │  Auth Module (JWT + Passport)                │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Users Module                                │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Business Module                             │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Location Module                             │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Employee Module                             │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Scheduling Module (engine + CRUD)           │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Absence Module                              │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Email Module (Nodemailer/SMTP)              │    │
│  ├──────────────────────────────────────────────┤    │
│  │  PDF Module                                  │    │
│  ├──────────────────────────────────────────────┤    │
│  │  Audit Log Module                            │    │
│  └──────────────────────────────────────────────┘    │
│                      │ Prisma ORM                     │
└──────────────────────┼───────────────────────────────┘
                       │
         ┌─────────────┼─────────────┐
         │       PostgreSQL          │
         │    (Docker Container)     │
         └───────────────────────────┘
```

### Key Architecture Decisions

1. **REST API** — No GraphQL needed; REST is simpler and sufficient for this CRUD-heavy app with well-defined resources.
2. **JWT Authentication** — Stateless tokens with refresh token rotation. Access tokens short-lived (15min), refresh tokens in httpOnly cookies.
3. **Role-based access** — NestJS Guards with custom decorators. Role checks are context-aware (per location, not global).
4. **Polling for freshness** — TanStack Query's `refetchInterval` for schedule updates instead of WebSockets.
5. **Audit logging** — Prisma middleware intercepts writes to scheduling tables and creates audit records.

---

## 4. Data Model (Prisma Schema Overview)

### Core Entities

```
User
  - id, email, passwordHash, firstName, lastName, avatarUrl
  - isActive, isSuperAdmin
  - createdAt, updatedAt

Business
  - id, name
  - crossBusinessVisibility (boolean, default false)
  - createdAt, updatedAt

Location
  - id, name, address
  - businessId → Business
  - visibility (PUBLIC | INTERNAL | PRIVATE)
  - maxDeploymentHoursPerDay (decimal)
  - maxDeploymentsPerDay (int, default 1)
  - isCritical (boolean)
  - weekStartDay (MONDAY | SUNDAY)
  - createdAt, updatedAt

UserBusinessRole (many-to-many: User ↔ Business with role)
  - userId → User
  - businessId → Business
  - role (BUSINESS_ADMIN)

UserLocationRole (many-to-many: User ↔ Location with role)
  - userId → User
  - locationId → Location
  - role (LOCATION_ADMIN | EMPLOYEE)

Employee (can exist without User)
  - id, firstName, lastName, email
  - userId → User (nullable)
  - maxDeployableHours (decimal)
  - canSubstitute (boolean)
  - createdAt, updatedAt

EmployeeLocationAssignment
  - employeeId → Employee
  - locationId → Location

EmployeeAvailability
  - id, employeeId → Employee
  - dayOfWeek (0-6)
  - startTime, endTime

AbsenceType
  - id, locationId → Location
  - name, color
  - isDefault (boolean)

Absence
  - id, employeeId → Employee
  - absenceTypeId → AbsenceType
  - startDate, startTime (nullable for full-day)
  - endDate, endTime (nullable for full-day)
  - isHalfDay (boolean)
  - note

Vacation
  - id, employeeId → Employee
  - startDate, endDate
  - isHalfDayStart, isHalfDayEnd
  - note

LocationOperatingInterval
  - id, locationId → Location
  - dayOfWeek (0-6)
  - startTime, endTime
  - requiredPersonnel (int, default 1)

LocationException
  - id, locationId → Location
  - date
  - isClosed (boolean)
  - intervals (JSON or related table for changed hours)

WeekPlan
  - id, locationId → Location
  - weekStartDate
  - isReleased (boolean)
  - releasedAt, releasedBy → User
  - lastModifiedAt, lastModifiedBy → User
  - isPubliclyShared (boolean)

ScheduleSlot
  - id, weekPlanId → WeekPlan
  - date
  - startTime, endTime
  - assignedEmployeeId → Employee (nullable)
  - status (UNASSIGNED | ASSIGNED | AUTO_SUGGESTED | SELF_SUGGESTED | CONFLICT)
  - createdAt, updatedAt

ScheduleSuggestion
  - id, scheduleSlotId → ScheduleSlot
  - employeeId → Employee
  - suggestedBy (SYSTEM | EMPLOYEE)
  - isApproved (boolean, nullable)
  - createdAt

AuditLog
  - id, tableName, recordId
  - action (CREATE | UPDATE | DELETE)
  - userId → User
  - previousData (JSON)
  - newData (JSON)
  - createdAt
```

---

## 5. Phased Implementation Plan

### Phase 0: Project Scaffolding
> Foundation — monorepo setup, tooling, Docker, database

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **0.1** Initialize monorepo with workspaces | Set up root package.json with npm/pnpm workspaces, tsconfig.base.json, .gitignore | `package.json`, `tsconfig.base.json`, `.gitignore` | None | `npm install` succeeds |
| **0.2** Scaffold shared package | Create `packages/shared` with types and validators directories, tsconfig | `packages/shared/*` | 0.1 | Package builds (`tsc --noEmit`) |
| **0.3** Scaffold NestJS backend | `nest new` in packages/backend, configure tsconfig to extend base, add Prisma | `packages/backend/*` | 0.1 | `npm run build` in backend succeeds |
| **0.4** Scaffold React frontend | Vite + React + TS in packages/frontend, configure tsconfig, add Tailwind + shadcn/ui | `packages/frontend/*` | 0.1 | `npm run dev` starts, shows placeholder page |
| **0.5** Prisma schema + initial migration | Create full Prisma schema (all entities from Section 4), run first migration | `packages/backend/prisma/schema.prisma`, migration files | 0.3 | `prisma migrate dev` succeeds, DB tables created |
| **0.6** Docker Compose setup | docker-compose.yml with PostgreSQL, backend, frontend, nginx | `docker-compose.yml`, `Dockerfile.backend`, `Dockerfile.frontend`, `nginx.conf` | 0.3, 0.4 | `docker compose up` starts all services |
| **0.7** SuperAdmin seed script | Prisma seed that creates the initial SuperAdmin user | `packages/backend/prisma/seed.ts` | 0.5 | `prisma db seed` creates SuperAdmin, verified by DB query |

### Phase 1: Authentication & User Management
> Custom auth system, user CRUD, role management

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **1.1** Shared types: User, Auth, Roles | Define TypeScript interfaces and Zod schemas for User, login/register DTOs, role enums | `packages/shared/src/types/user.ts`, `packages/shared/src/validators/auth.ts` | 0.2 | Types compile, validators pass test cases |
| **1.2** Auth module (backend) | JWT strategy, login/register endpoints, refresh token rotation, password hashing | `packages/backend/src/modules/auth/*` | 0.3, 0.5, 1.1 | Login returns tokens; protected route rejects without token |
| **1.3** Auth guards & decorators | `@Roles()` decorator, RolesGuard (context-aware per location), CurrentUser decorator | `packages/backend/src/common/guards/*`, `packages/backend/src/common/decorators/*` | 1.2 | Guard blocks unauthorized access; allows authorized access |
| **1.4** Users module (backend) | CRUD for users (SuperAdmin manages all; Business Admin manages within scope) | `packages/backend/src/modules/users/*` | 1.2, 1.3 | API tests: create, read, update user; role-based filtering works |
| **1.5** Frontend: Auth pages | Login page, basic layout shell with navigation | `packages/frontend/src/pages/Login.tsx`, `packages/frontend/src/components/Layout.tsx` | 0.4 | Login form submits, receives token, redirects to dashboard |
| **1.6** Frontend: Auth state & API client | Token storage, axios/fetch interceptor, auth context, protected routes | `packages/frontend/src/services/api.ts`, `packages/frontend/src/hooks/useAuth.ts` | 1.5 | Authenticated requests include token; expired token triggers refresh |
| **1.7** i18n setup | Configure react-i18next with DE/EN, translation files, language switcher | `packages/frontend/src/i18n/*`, `packages/frontend/src/components/LanguageSwitcher.tsx` | 0.4 | Switching language changes all visible text |

### Phase 2: Business & Location Management
> Admin screens for managing businesses and locations

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **2.1** Shared types: Business, Location | TypeScript interfaces and Zod schemas | `packages/shared/src/types/business.ts`, `packages/shared/src/types/location.ts` | 0.2 | Types compile |
| **2.2** Business module (backend) | CRUD for businesses; SuperAdmin and Business Admin access | `packages/backend/src/modules/business/*` | 1.3, 1.4 | API: create, list, update, delete business with role checks |
| **2.3** Location module (backend) | CRUD for locations; operating intervals, exception days, visibility settings, week start config | `packages/backend/src/modules/location/*` | 2.2 | API: create location with intervals; update visibility; add exceptions |
| **2.4** User-Business role assignment (backend) | Endpoints to assign/remove Business Admin role | `packages/backend/src/modules/business/business-roles.*` | 2.2, 1.4 | Assign user as Business Admin; verify role in subsequent requests |
| **2.5** User-Location role assignment (backend) | Endpoints to assign/remove Location Admin and Employee roles | `packages/backend/src/modules/location/location-roles.*` | 2.3, 1.4 | Assign user as Location Admin; assign as Employee; verify multi-role |
| **2.6** Frontend: Business management screen | List businesses, create/edit business, manage Business Admins | `packages/frontend/src/pages/Businesses.tsx`, related components | 1.5, 1.6, 2.2, 2.4 | SuperAdmin can create business, assign admin; Business Admin sees only their businesses |
| **2.7** Frontend: Location management screen | List locations, create/edit location, configure operating intervals, exceptions, visibility | `packages/frontend/src/pages/Locations.tsx`, related components | 2.6, 2.3 | Create location with intervals; toggle visibility; add exception day |
| **2.8** Cross-business visibility setting | Business Admin toggle in business settings; API enforcement | `packages/backend/src/modules/business/business.controller.ts` (update), frontend settings component | 2.2, 2.6 | Toggle setting; verify cross-business schedule visibility respects flag |

### Phase 3: Employee Management
> Employee CRUD, availability, absence types

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **3.1** Shared types: Employee, Availability, Absence | TypeScript interfaces and Zod schemas | `packages/shared/src/types/employee.ts`, `packages/shared/src/types/absence.ts` | 0.2 | Types compile |
| **3.2** Employee module (backend) | CRUD for employees; link/unlink user account; assign to locations | `packages/backend/src/modules/employee/*` | 1.3, 2.5, 3.1 | Create employee without user; link user later; assign to multiple locations |
| **3.3** Availability module (backend) | CRUD for employee availability intervals (per day-of-week) | `packages/backend/src/modules/employee/availability.*` | 3.2 | Set multiple availability windows per day; retrieve for scheduling |
| **3.4** Absence type module (backend) | CRUD for per-location configurable absence types | `packages/backend/src/modules/absence/absence-type.*` | 2.3, 3.1 | Location Admin creates custom absence type; default types seeded |
| **3.5** Absence & vacation module (backend) | CRUD for absences and vacations; half-day/partial support; conflict detection trigger | `packages/backend/src/modules/absence/*` | 3.2, 3.4 | Create absence; verify half-day works; conflict email triggered when overlap exists |
| **3.6** Frontend: Employee management screen | List employees at location, create/edit, manage availability intervals | `packages/frontend/src/pages/Employees.tsx`, related components | 1.6, 3.2, 3.3 | Create employee, set availability windows, assign to location |
| **3.7** Frontend: Absence & vacation screen | Employee self-service absence entry; admin view of all absences | `packages/frontend/src/pages/Absences.tsx`, related components | 3.5, 3.6 | Employee creates vacation; admin sees all absences at location |
| **3.8** Frontend: Absence type configuration | Location Admin configures absence types (name, color) | `packages/frontend/src/pages/AbsenceTypes.tsx` | 3.4, 2.7 | Add/edit/delete custom absence types per location |

### Phase 4: Scheduling Engine & Weekly Planning
> Core scheduling logic, slot generation, auto-assignment, weekly view

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **4.1** Shared types: Schedule, WeekPlan, Slot | TypeScript interfaces and Zod schemas | `packages/shared/src/types/schedule.ts` | 0.2 | Types compile |
| **4.2** Slot generation service | Generate ScheduleSlots from operating intervals + exceptions + max deployment duration splitting | `packages/backend/src/modules/scheduling/slot-generator.service.ts` | 2.3, 4.1 | Unit test: 8:00-12:00 with 1h max → 4 slots; exceptions override correctly |
| **4.3** WeekPlan CRUD (backend) | Create/retrieve week plans; released status; modification tracking | `packages/backend/src/modules/scheduling/week-plan.*` | 4.2 | Create week plan; generate slots; mark as released; edit updates modifiedAt |
| **4.4** Auto-assignment engine | Automated employee assignment: critical first, fewest alternatives, even workload; cross-location awareness | `packages/backend/src/modules/scheduling/auto-assign.service.ts` | 4.3, 3.2, 3.3, 3.5 | Unit test: assigns critical slots first; respects availability; avoids conflicts; distributes evenly |
| **4.5** Conflict detection service | Detect and flag conflicts when absences overlap with assigned slots; trigger email alerts | `packages/backend/src/modules/scheduling/conflict.service.ts` | 4.3, 3.5 | Create absence overlapping assignment → slot marked CONFLICT; email sent to admin |
| **4.6** Employee suggestion endpoints | Employees volunteer for unassigned slots; admin approval | `packages/backend/src/modules/scheduling/suggestion.*` | 4.3, 3.2 | Employee suggests self; admin approves; slot updated |
| **4.7** Audit log middleware | Prisma middleware logging changes to WeekPlan and ScheduleSlot tables | `packages/backend/src/modules/audit/*` | 0.5, 4.3 | Edit a released week → audit record created with who/what/when |
| **4.8** Frontend: Weekly planning view (read-only) | Calendar grid showing week's slots with status icons; sidebar with employee list and capacity | `packages/frontend/src/pages/WeekPlan.tsx`, related components | 1.6, 4.3 | Displays generated slots; shows status icons; sidebar shows capacity |
| **4.9** Frontend: Drag-and-drop assignment | Drag employees from sidebar onto slots; visual validation feedback | `packages/frontend/src/components/scheduling/DragDropScheduler.tsx` | 4.8 | Drag employee to slot → assignment saved; constraint violation shows warning |
| **4.10** Frontend: Auto-assign trigger | Button to run auto-assignment; displays results for review | `packages/frontend/src/components/scheduling/AutoAssignButton.tsx` | 4.4, 4.8 | Click auto-assign → slots filled; admin can review and adjust |
| **4.11** Frontend: Conflict indicators | Visual warning on conflicted slots; tooltip with conflict details | `packages/frontend/src/components/scheduling/ConflictBadge.tsx` | 4.5, 4.8 | Absence created → conflicted slot shows warning icon with details |
| **4.12** Frontend: Employee self-suggestion | Employee view of unassigned slots; volunteer button; pending approval status | `packages/frontend/src/pages/EmployeeSchedule.tsx` | 4.6 | Employee volunteers for slot; shows as pending; admin approves |

### Phase 5: User Profile & Dashboard
> Personal profile, dashboard with role-based views

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **5.1** Profile module (backend) | Update profile, avatar upload (file storage), password change | `packages/backend/src/modules/profile/*` | 1.2 | Update name; upload avatar; change password |
| **5.2** Frontend: Profile page | Edit personal data, avatar upload, password change | `packages/frontend/src/pages/Profile.tsx` | 5.1, 1.6 | Edit profile; upload avatar; change password |
| **5.3** Frontend: Dashboard | Role-categorized location list (Admin locations / Employee locations); quick status overview | `packages/frontend/src/pages/Dashboard.tsx` | 1.6, 2.3, 2.5 | Admin sees admin locations separately from employee locations; links to correct views |

### Phase 6: Public Schedule View & Visibility
> Public/internal/private schedule access

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **6.1** Public schedule endpoint (backend) | Unauthenticated endpoint returning schedule without employee names | `packages/backend/src/modules/scheduling/public-schedule.*` | 4.3 | Public GET returns staffed/unstaffed status; no names; respects visibility setting |
| **6.2** Internal schedule endpoint (backend) | Authenticated endpoint showing colleagues' schedules at same location | `packages/backend/src/modules/scheduling/internal-schedule.*` | 4.3, 1.3 | Logged-in employee sees all colleagues at their location |
| **6.3** Frontend: Public schedule page | Publicly accessible page (no login) showing staffed/unstaffed schedule | `packages/frontend/src/pages/PublicSchedule.tsx` | 6.1 | Access URL without login; see schedule without names |
| **6.4** Frontend: Internal schedule view | Colleagues' schedules visible to logged-in employees | Enhancement to `pages/EmployeeSchedule.tsx` | 6.2, 4.12 | Employee sees own + colleagues' schedules |

### Phase 7: Email & PDF Export
> SMTP email notifications, PDF generation

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **7.1** Email module (backend) | Nodemailer SMTP setup; email templates (conflict alerts, schedule distribution) | `packages/backend/src/modules/email/*` | 0.3 | Send test email via SMTP; template renders correctly |
| **7.2** Conflict email triggers | Wire conflict detection to email sending (absence→conflict→email to admin) | Enhancement to `conflict.service.ts` + `email/*` | 4.5, 7.1 | Create conflicting absence → admin receives email with details |
| **7.3** Schedule email distribution | Endpoint to send weekly schedule to assigned employees or all location employees | `packages/backend/src/modules/scheduling/schedule-email.*` | 4.3, 7.1 | Trigger email distribution → employees receive schedule email |
| **7.4** PDF generation service | Generate weekly schedule PDF (functional layout) | `packages/backend/src/modules/pdf/*` | 4.3 | Generate PDF for a week plan; PDF contains all slots, assignments, dates |
| **7.5** Frontend: Export & email controls | Buttons for PDF download and email distribution on weekly plan view | Enhancement to `pages/WeekPlan.tsx` | 7.3, 7.4, 4.8 | Click PDF → downloads file; click email → sends to employees |

### Phase 8: Polish & Finalization
> Responsive design refinement, Docker production config, final testing

| Task | Description | Files | Dependencies | Verification |
|------|-------------|-------|-------------|--------------|
| **8.1** Responsive design pass | Ensure all screens work on mobile; test with various breakpoints | All frontend pages | All frontend tasks | Manual test on mobile viewport; no overflow/broken layouts |
| **8.2** Error handling & loading states | Consistent error boundaries, loading spinners, empty states | Frontend components | All frontend tasks | Trigger error → shows friendly message; loading → shows spinner |
| **8.3** Docker production config | Multi-stage Dockerfiles; production docker-compose; env var configuration | Docker files, nginx.conf | 0.6, all backend tasks | `docker compose -f docker-compose.prod.yml up` runs full stack |
| **8.4** End-to-end smoke test | Manual test of full user flow: login → create business → location → employee → schedule → export | None (testing) | All tasks | All flows work without errors |

---

## 6. Parallel Execution Opportunities

Within each phase, these tasks can run in parallel:

- **Phase 0**: 0.2, 0.3, 0.4 (after 0.1)
- **Phase 1**: 1.1 alone first; then 1.2+1.5 in parallel; then 1.3+1.6+1.7 in parallel
- **Phase 2**: 2.1 first; then 2.2+2.3 in parallel; then 2.4+2.5 in parallel; then 2.6+2.7 in parallel
- **Phase 3**: 3.1 first; then 3.2+3.4 in parallel; then 3.3+3.5 in parallel; then 3.6+3.7+3.8 in parallel
- **Phase 4**: 4.1 first; then 4.2; then 4.3; then 4.4+4.5+4.6+4.7 in parallel; then 4.8; then 4.9+4.10+4.11+4.12 in parallel
- **Phase 5**: 5.1 first; then 5.2+5.3 in parallel
- **Phase 6**: 6.1+6.2 in parallel; then 6.3+6.4 in parallel
- **Phase 7**: 7.1 first; then 7.2+7.3+7.4 in parallel; then 7.5
- **Phase 8**: 8.1+8.2 in parallel; then 8.3; then 8.4

---

## 7. Estimated Task Count

| Phase | Tasks | Description |
|-------|-------|-------------|
| 0 | 7 | Project scaffolding |
| 1 | 7 | Auth & user management |
| 2 | 8 | Business & location management |
| 3 | 8 | Employee management |
| 4 | 12 | Scheduling engine & weekly planning |
| 5 | 3 | Profile & dashboard |
| 6 | 4 | Public/internal schedule views |
| 7 | 5 | Email & PDF |
| 8 | 4 | Polish & finalization |
| **Total** | **58** | |

---

**Please review this architecture and plan. Once you approve (or request changes), I will begin execution starting with Phase 0.**
