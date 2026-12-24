# UI/UX Design System Specification

## 1. Visual Theme & Palette
- Theme: Clean, high-trust SaaS interface with Dark/Light adaptive styling.
- Primary Background: #090D16 (Deep Slate) for dark / #F8FAFC (Slate 50) for light.
- Card/Surface Background: #0F172A (Navy Slate) for dark / #FFFFFF (Pure White) for light.
- Brand / Primary Accent: #0284C7 (Sky 600 - Trust & Professionalism).
- Success / Booking State: #059669 (Emerald 600).
- Warning / Human Escalation: #DC2626 (Red 600).
- Text Primary: #0F172A (Light mode) / #F8FAFC (Dark mode).
- Text Muted: #64748B (Slate 500).
- Borders: #E2E8F0 (Light mode) / #1E293B (Dark mode).

## 2. Layout Structure
- Sidebar Navigation:
  - Width: 260px fixed.
  - Links: Dashboard Overview, Inventory (/dashboard/inventory), Leads (/dashboard/leads), Live Inbox (/dashboard/inbox), Integrations (/dashboard/settings).
- Topbar:
  - Broker Profile info, active WhatsApp status badge (Connected/Disconnected), quick action button.
- Main Canvas:
  - Max width constrained with 24px responsive padding.

## 3. Screen Specifications
1. Inventory Page (/dashboard/inventory):
   - Top Bar: "Add Property" button and "Download Excel Template" link.
   - Table Columns: Property Name, Location, Config, Carpet Area (sqft), Price (INR formatted, e.g., ₹1.45 Cr), PDF Brochure Status, Actions.
   - Upload Modal: Drag-and-drop zone supporting .pdf files with upload progress indicator.

2. Leads Pipeline (/dashboard/leads):
   - Filter bar: Source (99acres, MagicBricks, Meta), Status, Date range.
   - Lead Card/Row: Customer Name, Masked Phone, Property Name, Intent Badge, Last Active timestamp.

3. Live Inbox & Takeover (/dashboard/inbox):
   - Two-pane split view (35% threads list, 65% active chat message thread).
   - Sticky Header: Lead Name, Linked Property, Big Alert Button: [Take Over Chat].
   - When Take Over is active: System displays banner "AI Paused. Broker in control" with input box enabled for manual reply.

## 4. Component Rules
- Use only shadcn/ui components: Button, Input, Table, Badge, Dialog, DropdownMenu, Sheet, Card, Separator.
- Micro-interactions: Skeleton loaders on data fetch; toast notifications for success/error alerts.