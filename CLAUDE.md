# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**PlaTo** is a site scheduling platform for planning, organizing, reporting, and viewing staff deployments across various locations. The application emphasizes a modern, intuitive, and innovative GUI with strong usability and clarity.

## Core Domain Model

### User Roles Hierarchy
1. **SuperAdmin**: Manages Business Admins, full visibility across all businesses/locations/employees (GDPR compliant)
2. **Business Admin**: Manages businesses and users, views/manages all locations in assigned businesses
3. **Location Admin/Manager**: Manages master data and site-level deployment planning (can also be an employee at other sites)
4. **Employee**: Views own schedule, maintains vacation/absence data

**Multi-Role Support**: Users can have different roles at different locations (e.g., Admin at one location, Employee at another).

### Key Data Entities

#### Employee Master Data
- Name, email, availability intervals (multiple per day)
- Maximum deployable hours, substitution capability
- Linked user account

#### Employee Movable Data
- Vacation days
- Absence intervals (sick leave, training, events, doctor visits, meetings)

#### Location Master Data
- Name, address, weekly operating intervals
- Required personnel per interval (default: 1, exceptions allowed)
- Visibility: Public (no login/names), Internal (logged-in staff), Private (Admin only)
- Max deployment hours/day per employee
- Max deployments/day per employee (default: 1)
- "Critical" flag for priority scheduling

#### Location Movable Data
- Exception days (holidays, closures, changed hours)
- Weekly planning with operating times, "Released" status, public sharing option

#### Daily Scheduling Intervals
- Derived from weekly patterns and exceptions
- Split based on max deployment duration
- Contains: date, start/end times, assigned employee, suggested employees
- Visual status indicators: confirmed assignment, automated suggestion, self-suggestion (needs approval)

## Core Features to Implement

### Scheduling Engine
- Automated employee assignment considering availability, max hours, absence conflicts
- Priority-based scheduling for "critical" intervals
- Support for substitutions

### Conflict Detection
- Warn employees when new absences conflict with existing schedules
- Alert Location Admins when released schedules are impacted by new absences
- Mark conflict intervals with previous assignment for transparency

### Weekly Planning View
- Drag-and-drop employee assignment
- Sidebar showing available employees and used hour capacity
- Visual feedback for availability violations and conflicts
- Icon-driven status indicators

### Employee Suggestions
- Employees can volunteer for unassigned/understaffed intervals
- Admin approval required for self-suggestions

### Export & Communication
- Export weekly schedule as PDF
- Email distribution to assigned employees or all location employees

## GUI Requirements

- Categorized view of locations by user role (Admin locations vs Employee locations)
- Editable personal profile with avatar support
- Drag-and-drop scheduling interface
- Real-time visual feedback for constraint violations
- Icon-driven status system throughout
