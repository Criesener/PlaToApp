# Requirements Specification: Site Scheduling Platform called PlaTo

## 1. General Overview

The proposed platform will enable planning, organizing, reporting, and viewing of staff deployments across various locations. The application must feature a **modern, intuitive, and innovative graphical user interface (GUI)** with a strong emphasis on usability and clarity.

## 2. User Roles and Responsibilities

### 2.1 SuperAdmin
- Creates and manages Business Admins.
- Has full visibility across all businesses, locations, and employees.
- Must comply with GDPR requirements.

### 2.2 Business Admin
- Manages businesses and users within their scope.
- Can view and manage all locations belonging to the assigned businesses.
- Can create users or assign users to specific businesses.

### 2.3 Location Admin (or Manager)
- Responsible for managing master data and performing site-level deployment planning.
- Can also act as an employee at another site.

### 2.4 Employee
- Can view their own deployment schedule.
- Can maintain personal vacation and absence data.
- Must be linked to a user account.

## 3. Multi-Role Support

Users may serve different roles across locations (e.g., Admin at one, Employee at another). The GUI must:
- Display a categorized view of the locations where the user is Admin and/or Employee.
- Allow access to editable personal profile data.
- Support profile pictures or avatars.

## 4. Data Management

### 4.1 Employee Master Data
- Name
- Email address (for notification)
- Availability intervals (e.g., 08:00-12:00), multiple per day
- Maximum deployable hours
- Can substitute others?
- Linked user

### 4.2 Employee Movable Data
- Vacation days
- Absence intervals (sick leave, training, events, doctor, meetings, etc.)

### 4.3 Location Master Data
- Name and address
- Weekly operating intervals (e.g., 08:00–10:00, 11:00–14:00)
- Required personnel per interval (standard: 1, exceptions allowed)
- Visibility setting:
  - Public (no login, no names)
  - Internal (logged-in staff see their and colleagues’ schedules)
  - Private (only Admins see full plan)
- Max deployment hours per employee per day
- Max deployments per employee per day (default: 1)
- "Critical" flag for priority-based scheduling of important intervals

### 4.4 Location Movable Data (Admin Main View)
- **Exception Days** (e.g., holidays, company closures, changed hours)
- **Weekly Planning GUI** showing:
  - Operating times derived from fixed and exception rules
  - “Released” status indicating approval by Admin
  - Option to publicly share planning (without names)

### 4.5 Daily Scheduling Intervals
- Derived from weekly and exception intervals
- Consider max daily deployment duration to create multiple intervals (e.g., 8:00–12:00 and 14:00–18:00 with 1-hour max = 8 intervals)
- Each interval holds:
  - Date
  - Start Time
  - End Time
  - Assigned employee
  - Suggested employees
  - Visual icons for:
    - Confirmed assignment
    - Automated suggestion
    - Self-suggestion (requires approval)

### 4.6 Weekly Overview Enhancements
- Sidebar showing available employees and used hour capacity

## 5. Additional Features

- Export weekly schedule as PDF
- Email distribution of weekly plans to:
  - Assigned employees
  - All employees of a location

- **Absence Conflict Warning**: 
  - Employees will be alerted if new absences conflict with existing schedules.
  - Option to send alert to Location Admin.
  - Conflict intervals in overview should be marked with previous assignment for transparency.

- **Admin Alerts**:
  - Admins should be notified if a released schedule week is impacted by new absences.

- **Employee Suggestions**:
  - Unassigned or unstaffed intervals will be visible.
  - Employees can volunteer for gaps, visible to Admin for approval.

## 6. GUI Requirements

- Weekly planning must support drag-and-drop assignment of employees into slots.
- Visual feedback for:
  - Availability violations
  - Conflicting absence
- User-centric navigation
- Icon-driven status indicators for all assignments
