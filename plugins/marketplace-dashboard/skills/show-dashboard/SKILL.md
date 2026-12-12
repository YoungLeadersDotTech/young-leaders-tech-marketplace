---
name: show-dashboard
description: Use when the Dashboard pane is closed or did not open. Opens the marketplace Dashboard pane beside the chat, where every installed plugin's panel appears, checked against the mod panel contract, and shows which panels passed and which are greyed out with a reason.
---

# Show dashboard

The `marketplace-dashboard` mod watches for this skill and opens the **Dashboard** pane beside the chat, then checks every installed plugin for a `panel.json`. You cannot see the pane, so do not describe its contents. Tell the person to look at it. If no pane appeared, the status line carries a `Dashboard: ...` summary and a toast gives the reason it could not be placed.
