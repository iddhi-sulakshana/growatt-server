# Two inverters on the dashboard

Approved 2026-12-27.

## Why

The shop now runs two battery inverters. The backend picks the first device of the first plant,
so the dashboard shows one of them, and which one depends on the order the Growatt portal lists
them in. With the local feed on, the live numbers can come from one inverter while the totals and
the settings go to the other.

## What

- **Desktop:** two diagrams side by side, one per inverter, each with its own solar, grid, battery,
  consumption, and a strip of four totals underneath.
- **Phone:** one inverter at a time with a `Machine 1 | Machine 2` switch. It opens on the second.
- **Settings:** each pop-up says which machine it changes and changes only that one.
- **Analytics:** a machine picker, opening on the second.

## Approaches

1. **Two diagrams (picked).** Same size as today's, and each half is a complete picture.
2. One diagram holding both machines: everything about half the size.
3. One diagram with a switch on every screen: doesn't show both at once.

## How

- The backend lists every battery inverter in every plant of the account, sorted by serial number,
  highest first (the newer one is Machine 1), so "Machine 1" and "Machine 2" don't swap. `GET /growatt/inverters` returns the list.
- Every per-inverter route takes `sn`. Without it, reads answer for the first inverter; a settings
  change is refused when there is more than one, so an old cached page can't change the wrong one.
- One live store per inverter. `GET /growatt/live?sn=A,B` carries both on one connection (browsers
  allow only six per host over HTTP/1.1), and each event says which inverter it's for.
- `GROBRO_DEVICE` pairs each dongle with its inverter: `dongle:inverter[,dongle:inverter]`. An
  unpaired dongle is used only if the account has one inverter; otherwise it's ignored with a
  warning, because showing it under the wrong machine is worse than using the cloud.
- A paired inverter is listed even when the cloud is down, so the shop keeps its live numbers.
- In the frontend an `InverterContext` around each panel tells the existing hooks which inverter
  they're for, so the diagram nodes and hover cards don't change.
- Settings are read when a pop-up opens, not on page load: the Growatt client sends one request at
  a time, and six reads at load would hold up both machines' live numbers.
- Against a backend without `/growatt/inverters` (the app and the shop server deploy separately)
  the app shows one machine, as before.

## Not included

Combined totals, naming the machines, the Solis inverter, moving the dashboard login out of the code.
