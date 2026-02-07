# PlaTo — Follow-up Questions

These follow-up questions arose from your answers to the initial clarifying questions. Please answer each one inline below.

---

**F1. Employees without user accounts (from Q11):** You confirmed employees can exist without a user login. How should their schedule be managed — only visible to admins? And can they later be "upgraded" to having a user account?

> Answer: Yes only admins can schedule them - they could be later get an real user assigned. So it will be possible to plan new employees before they start their new job.

**F2. Week start day configurability (from Q18):** Configurable per location means the DB and scheduling engine need to support arbitrary week start days. Should the options be any day of the week, or just a choice between Monday and Sunday?

> Answer: Only between Monday and Sunday

**F3. Schedule history (from Q17):** You mentioned "a viewable history might be needed" for released weeks. Should this be a full audit log (who changed what, when) or just version snapshots (v1, v2, v3 of the week)?

> Answer: Who changed what - it might be to difficult to search the difference between versions

**F4. Cross-business employee visibility (from Q7/Q8):** A user can be a Business Admin for Business A and an Employee at a location in Business B. Should the Business Admin of Business A be able to see that user's schedule at Business B (for conflict awareness), or should businesses be completely isolated from each other?

> Answer: We should make this configurable - A business Admin can activate in the settings if other businesses can see the schedules of their employees when they share the same employee

**F5. Configurable absence types (from Q22):** Configurable per business or per location? And who can configure them — Business Admin, Location Admin, or both?

> Answer: Per Location and the Location Admin can configure it

**F6. Email-only notifications (from Q23):** You said no in-app notifications. When you say "alert Location Admin" about conflicts, or "warn employees" about absence conflicts — this is email-only? There won't be any notification badge or inbox within the app?

> Answer: yes - correct

