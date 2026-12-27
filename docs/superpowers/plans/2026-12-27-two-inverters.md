# Two inverters: plan

**Spec:** [../specs/2026-12-27-two-inverters-design.md](../specs/2026-12-27-two-inverters-design.md)

Tests run on `hetzner-iddhi`, not the laptop. The repo is public: no serial numbers in code, tests or docs.

- [x] **1. Inverter list** — `backend/src/services/growatt.ts`, `services/inverters.ts`.
  `growatt.getInverters(): Inverter[]` from all plants; `listInverters()` adds paired GroBro
  inverters and sorts; `findInverter(sn?)` → 404 for an unknown one. A failed refresh keeps the list.
- [x] **2. GroBro pairing** — `parseGroBroDevices(value)`, one topic per dongle, one store per
  inverter (`liveStoreFor(sn)`).
- [x] **3. Routes** — `/inverters`, `sn` on every per-inverter route, `requireInverterForWrite(sn)`,
  `/live?sn=A,B` with `sn` in each event. Swagger, compose and env comments.
- [x] **4. Frontend data layer** — `InverterContext`, `sn` in query keys and requests, one stream for all.
- [x] **5. Dashboard** — `InverterPanel` (badge, diagram, totals strip, pop-ups), split on desktop,
  switch on phones. Analytics picker.
- [x] **6. Check it end to end** on the server against a fake Growatt portal with two inverters:
  desktop and phone screenshots, a settings change reaching only the chosen inverter.

## Most likely to go wrong

- One inverter offline or failing: the other must keep updating.
- Portal order changes, or an hourly refresh fails: the machines must not swap or disappear.
- A page cached from before this change saves a setting: refused, not sent to the wrong inverter.
- Growatt cloud down at the shop: the paired inverter still shows live.
