A day in the History month grid. Its fill rises from the bottom with that day's completion (`tint`), and a small indicator sits bottom-right.

- Complete: solid lime disc. Partial: lime arc proportional to the day. Quiet (nothing recorded): a small `fg3` dot. Rest or unscheduled: a dashed dash, transparent cell. Future: dashed outline, no indicator.
- Today's number is `lime-text`. The selected day has a lime outline and a soft halo.
- Days outside the month are 28% opacity. Arrow keys move the selection; double-click opens the day on Today.
- Each cell has an `aria-label` such as "Tuesday, 15 December: Partly done, 3 of 8".
