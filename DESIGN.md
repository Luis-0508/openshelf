---
name: OpenShelf
description: A quiet two-pane Windows utility. A plain list on the left, the selected game and its Steam artwork on the right. The games supply all the colour.
colors:
  light: { list: "#f5f5f5", pane: "#ffffff", text: "#1a1a1a", soft: "#5f5f5f", line: "#e3e3e3", hover: "#ebebeb", selected: "#e0e0e0", control: "#ededed", control-hover: "#e2e2e2", control-line: "#858585", strong: "#1a1a1a", strong-hover: "#383838", on-strong: "#ffffff", error: "#b3261e" }
  dark: { list: "#1c1c1c", pane: "#242424", text: "#f3f3f3", soft: "#ababab", line: "#363636", hover: "#282828", selected: "#353535", control: "#343434", control-hover: "#3f3f3f", control-line: "#8a8a8a", strong: "#f3f3f3", strong-hover: "#d6d6d6", on-strong: "#1a1a1a", error: "#ffb4ab" }
typography:
  family: Segoe UI Variable (Windows system font)
  scale: 12 / 14 / 20 / 28 px, weights 400 and 600
---

# Direction
Mode: Operate. The user asked for clean, without a decorative concept. The app follows the Windows light or dark theme and looks like part of the system.

# Structure
- Left, 340px: state of the sync, its one action, then the games grouped as "Neu", "In Steam" and "Nicht übernommen". Group headings replace badges, chips and status colours.
- Right: the selected game. Hero across the full pane, then title, one sentence of status, cover and banner as Steam shows them, and plain facts.
- Settings and the launcher overview open in the right pane; the list stays in place. The overview is reached from the foot of the list and groups launchers as "Verknüpft", "Nicht verknüpft" and "Nicht installiert", with the same rows and buttons as settings.
- Below 760px one pane is shown at a time, with a back button.

# Rules
- No accent colour. The primary action is solid text colour; there is at most one on screen.
- Hierarchy comes from size, weight and space. Lines only separate settings rows and the two panes.
- Corners: 4px on images, 6px on controls. No shadows, gradients, tinted panels or decorative icons.
- Motion only as feedback: hover, and the spinning refresh icon while working.
- Icons: authored SVG, 1.5 stroke.
