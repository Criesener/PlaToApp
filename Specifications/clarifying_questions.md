# PlaTo — Clarifying Questions

Please answer each question inline below the question text. Once all questions are answered, save the file and let me know.

---

## A. Technology Stack & Infrastructure

**Q1. Tech stack preference**: Do you have a preferred technology stack?
- **Frontend**: React, Vue, Angular, Svelte, or something else?
- **Backend**: Node.js (Express/NestJS/Fastify), Python (Django/FastAPI), Java (Spring Boot), Go, or something else?
- **Database**: PostgreSQL, MySQL, MongoDB, SQLite (for dev), or something else?
- **ORM/Data layer**: Prisma, TypeORM, Drizzle, SQLAlchemy, etc.?

> Answer: Nothing - sugest what fits best the rest of requirements

**Q2. Deployment target**: Where will this be hosted? (Cloud provider, self-hosted, Docker/Kubernetes, serverless, etc.)

> Answer: Docker

**Q3. Monorepo vs separate repos**: Should frontend and backend live in this one repo or separate ones?

> Answer: in one repo

**Q4. Authentication**: Do you want a custom auth system, or integration with an auth provider (Auth0, Clerk, Supabase Auth, Firebase Auth, Keycloak, etc.)?

> Answer: I want an custom auth system

**Q5. Real-time features**: The spec mentions notifications/alerts. Should these be real-time (WebSockets/SSE) or is polling/email-only acceptable?

> Answer: polling/email-only is accecptable.

---

## B. User & Role Model

**Q6. SuperAdmin creation**: How is the first SuperAdmin created? Seeded in the database? A setup wizard?

> Answer: Seeded in the database

**Q7. Business → Location relationship**: Is it strictly hierarchical (a location belongs to exactly one business)? Can a location belong to multiple businesses?

> Answer: A Location can only belong to one business - but there can be user that are admin of a business and user-employee of a location of another business.

**Q8. User ↔ Business assignment**: Can a user (non-SuperAdmin) belong to multiple businesses, or only one?

> Answer: multiple

**Q9. Location Admin appointment**: Who appoints Location Admins — the Business Admin? Can a Business Admin also be a Location Admin?

> Answer: The Buissness Admin and yes - the Business Admin can also be a Loction Admin.

**Q10. Employee ↔ Location assignment**: Is an employee explicitly assigned to one or more locations? Who assigns them — the Location Admin, Business Admin, or both?

> Answer: more location and both can assign them.

**Q11. "Linked user account" for employees**: Does every employee have a login (user account), or can there be employees without user accounts (managed entirely by an Admin)?

> Answer: that is a good idea. a specific case but possible and should be considered

---

## C. Scheduling & Interval Logic

**Q12. Interval splitting**: The spec says "8:00–12:00 and 14:00–18:00 with 1-hour max = 8 intervals." Does "max deployment duration" mean the maximum length of a single shift slot? So a 4-hour operating window with a 1-hour max becomes four 1-hour slots?

> Answer: Yes exactly!

**Q13. Interval granularity**: Are intervals always split to exactly the max duration, or can they be shorter (e.g., remainder)? Example: 3-hour window with 2-hour max → one 2-hour slot + one 1-hour slot?

> Answer: they can also be shorter

**Q14. Multiple deployments per day**: The "max deployments per day" (default 1) — does this mean an employee can only work one slot per day at a given location, or across ALL locations?

> Answer: at a given location

**Q15. Cross-location scheduling**: If an employee works at multiple locations, should the scheduling engine consider their total hours and conflicts across all locations?

> Answer: that would be wonderful

**Q16. Scheduling algorithm priority**: For automated assignment, what is the priority order? (e.g., 1. Critical intervals first, 2. Fewest available alternatives, 3. Most even workload distribution?)

> Answer: yes take this order

**Q17. "Released" status**: Once a week is "Released," what restrictions apply? Can the admin still edit it? Does editing un-release it?

> Answer: yes the Business and Location Admin should able to change released weeks - it's still Released with a modification date. A viewable history might be needed

**Q18. Week boundaries**: What defines a "week"? Monday–Sunday? Configurable per location?

> Answer: Configurable per location

---

## D. Absence & Conflict Management

**Q19. Vacation tracking**: Are vacation days whole days or can they be half-days/partial?

> Answer: They can be half-days/partial

**Q20. Absence approval workflow**: Do absences (vacation, etc.) require admin approval, or are they self-reported and immediately effective?

> Answer: They are immediately effective

**Q21. Conflict resolution**: When a conflict is detected (absence overlaps with existing schedule), what happens? Is the schedule automatically cleared, or does it stay assigned with a warning flag until manually resolved?

> Answer: it stays assigned with a warning

**Q22. Absence types**: The spec lists "sick leave, training, events, doctor, meetings." Is this a fixed list, or should it be configurable per business/location?

> Answer: it should be configurable

---

## E. Notifications & Communication

**Q23. Notification channels**: Beyond email, should there be in-app notifications? Push notifications?

> Answer: No

**Q24. Email service**: Do you have an existing email service preference (SendGrid, SES, SMTP, etc.)?

> Answer: SMTP

**Q25. PDF export**: Any specific design/branding requirements for the PDF? Or is a clean, functional layout sufficient?

> Answer: Functional we willm define later an design

---

## F. Visibility & Privacy

**Q26. Public visibility**: "Public (no login, no names)" — does this mean there's a publicly accessible URL showing the schedule without employee names (just "staffed/unstaffed" status)?

> Answer: yes

**Q27. Internal visibility**: "Logged-in staff see their and colleagues' schedules" — does "colleagues" mean everyone at that location, or only people working the same intervals?

> Answer: everyone at the location

**Q28. GDPR compliance**: Beyond SuperAdmin access controls, are there specific GDPR features needed? (Data export, right to deletion, consent tracking, audit logs, data retention policies?)

> Answer: not now

---

## G. Scope & Prioritization

**Q29. MVP scope**: Should we build everything described in the spec at once, or would you like to define an MVP with core features first (e.g., scheduling before PDF export and email)?

> Answer: we should build the feature in blocks that are logical - like Create User Screen, Location Setting Screen, User Setting Screen and Scheduling Screen and so on.

**Q30. Internationalization (i18n)**: Should the UI support multiple languages? If so, which ones initially? (The spec and project name suggest German context.)

> Answer: German and English

**Q31. Mobile support**: Should the UI be responsive/mobile-friendly, or is desktop-only acceptable for v1?

> Answer: Mobile support would be appreciated

**Q32. Existing data**: Is there any existing data to migrate from another system, or is this a fresh start?

> Answer: fresh start
