# Screen Analysis · 05 Manpower Planning

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 · 6 Dec 2026
**API:** `../api-spec/05-manpower-planning.md` (อ้างเลขหัวข้อเป็น "API §x") · ข้อตกลงร่วม `../api-spec/00-conventions-and-data-model.md`
**ต้นแบบ:** `documents/ref-2/Roster-Platform-Prototype.html` หน้า 21, 21a, 21b, 21c, 22, 22B, 23-1 … 23-6

ข้อความบนหน้าจอทุกอันเป็นภาษาอังกฤษ (i18n key) แม้ต้นแบบเป็นภาษาไทย · ตัวอย่างข้อความไทยในไฟล์นี้ใช้อธิบายเท่านั้น · ข้อที่ไม่มีในต้นแบบหรือข้อกำหนดเขียนกำกับว่า **สมมติฐาน**

---

## 0. โครงร่วมของโมดูล

### 0.1 Route และแท็บ
ต้นแบบใช้หน้าเดียวมีแท็บ 5 แท็บ: สรุป · สถานการณ์ (what-if) · แผนกำลังคน · สมมติฐานการคำนวณ · แนวโน้ม · และหน้าย่อยนำเข้า Production Plan

| แท็บ / หน้า | route (เสนอ · **สมมติฐาน**) | หน้าจอ |
|---|---|---|
| Summary | `/roster/manpower/planning?tab=summary` (ค่าเริ่มต้น) | 21 |
| Scenarios | `/roster/manpower/planning?tab=scenarios&scenarioId=7` | 21a |
| Workforce plan | `/roster/manpower/planning?tab=plan&view=all` · `&view=station&station=BKK&range=YEAR&year=2027` | 22B · 22 |
| Assumptions | `/roster/manpower/planning?tab=assumptions&group=ALLOWANCE` | 23-1 … 23-6 |
| Trend | `/roster/manpower/planning?tab=trend` | 21b |
| Production Plan import | `/roster/manpower/planning/production-plan` (หน้าแยก มีปุ่ม ‹ Trend) | 21c |

- เก็บ tab / station / year / group ใน query string (กด back ได้ · แชร์ลิงก์ได้) · หน้า import แยก route เพราะเป็น wizard หลายขั้น
- ทุกแท็บใช้ `PlanningHeader` ร่วม (ด้านล่าง) และ station / plan year เดียวกัน (state ร่วมผ่าน query string)

### 0.2 `PlanningHeader` (ทุกแท็บ)
- ซ้าย: ชื่อ "Manpower Planning" + คำอธิบายสั้นของแท็บ + `PlanVersionBadge` (`Draft v2 · Pending approval` / `Approved v1`) จาก `GET /roster/manpower-plans/{planId}` (API §4.1)
- ขวา: `StationSelect` (สถานีที่ผู้ใช้เห็นได้ · SM ล็อกที่สถานีตัวเอง · มี "All stations" เฉพาะแท็บแผน) · `PlanYearSelect` (แท็บแผน / สมมติฐาน) · `FreshnessChips` (AOG / Human OS sync time · Production Plan version — ส้มเมื่อ > 24 ชม. หรือ Production Plan stale > 7 วัน, API §7.7)
- แถบ `CalcStatusBanner`: แสดงเมื่อ `calcStatus = STALE | CALCULATING | FAILED` ("Numbers are being recalculated…" + progress จาก `GET /roster/manpower-jobs/{jobId}`) · PL มีปุ่ม "Recalculate" (API #6)
- ปุ่มระดับหน้า (ตามแท็บ): `+ New scenario` (21a, PL) · `Export plan (Excel)` (22/22B) · `Import new version ›` (21b, PL)

### 0.3 สิทธิ์ (ใช้ทุกหน้า)
- ดึง `GET /roster/me` (บทบาท × สถานี) + permission flags ของ menuCode (เสนอ `MANPOWER_PLANNING`, `MANPOWER_SCENARIO`, `MANPOWER_ASSUMPTION`, `PRODUCTION_PLAN_IMPORT`, `STAFF_TRANSFER` — **สมมติฐาน** · ต้องเพิ่มใน `MENU`, `MENUS_DB`, sidebar, `route-permissions.ts` และ `PERMISSION_CHECKLIST.md`)
- ปุ่มที่ไม่มีสิทธิ์ **ไม่แสดง** (ข้อกำหนด §2) · server ตรวจซ้ำเสมอ · 403 → toast "You don't have permission for this action" แล้วรีเฟรชสิทธิ์
- SM เห็นเฉพาะสถานีตัวเอง: `StationSelect` ล็อก · ไม่มีตัวเลือก All stations

### 0.4 Shared components (ใหม่ · ใช้ร่วมหลายหน้า)
| Component | ใช้ที่ | หมายเหตุ |
|---|---|---|
| `PlanningHeader`, `PlanVersionBadge`, `CalcStatusBanner`, `FreshnessChips` | ทุกแท็บ | |
| `GapCell` | 21, 22, 22B | ตัวเลข + `−n` สีแดง + สี OK/TIGHT/SHORT/SEVERE + จุดมุมเมื่อมีหมายเหตุระบุชื่อ + ขอบเส้นประเมื่อแก้ได้ |
| `MonthGrid` | 22, 22B | ตาราง sticky หัวคอลัมน์เดือน + คอลัมน์แรก sticky · scroll แนวนอนในกรอบ (ไม่ใช่ทั้งหน้า) |
| `PlanLineEditor` (popover) | 22, 22B | แก้ช่องรายการแผน · เรียก dryRun ก่อนบันทึก · แสดง `CheckResultList` |
| `CellDetailPanel` (side panel) | 22, 22B | รายละเอียดช่องที่เลือก: รายการ · ระบุชื่อ · หมายเหตุ (API #37) |
| `CheckResultList` | 22, 22B, transfer, scenario | ใช้ร่วมกับโมดูล `01` / `02` (render CheckResult ตามข้อตกลง §4) |
| `ReasonPicker` | 21a, transfer reject, override | รหัสเหตุผลจาก `/roster/lookups/reason-codes?context=…` + ข้อความ |
| `OwnerBadge` | 23-x, gap-actions | บทบาทเจ้าของค่า (HR / Training / QA / Planning / Commercial) |
| `ValueStateLegend` | 23-x, 22 | 4 สถานะ: Editable · Calculated · Edited – awaiting owner · Actual differs |
| `InfoTip` (ⓘ) | ตัวเลขหลักทุกตัว | ลิงก์ไปนิยามกลาง (หน้า 37 · ข้อกำหนด §12) |
| `JobProgress` | import, recalc, evaluate, export | poll `GET /roster/manpower-jobs/{jobId}` |
| `InsightList` | 21b, 21a | แปล `insights[].code + params` เป็นข้อความ (i18n · ไม่รับข้อความจาก server) |

ใช้ของเดิมจาก `app/[locale]/(protected)/roster/components/RosterUi.tsx`: `RosterHeader` (ฐานของ `PlanningHeader`), `StationSelect`, `StatTile`, `Pill`, `LoadingBlock`, `EmptyBlock`, `th` / `td`

### 0.5 กราฟ
ใช้ **recharts** (มีใน `package.json` และใช้อยู่แล้ว) — **สมมติฐาน** (repo มี chart.js / apexcharts ด้วย · เลือกตัวเดียวสำหรับโมดูลนี้) · สีตาม token ของธีม รองรับ dark mode · ทุกกราฟมีตารางสำรอง (ปุ่ม "View as table") สำหรับการเข้าถึง

### 0.6 สถานะทั่วไปของทุกหน้า
- **Loading:** skeleton ของการ์ด / ตาราง (ไม่ใช้ spinner เต็มหน้า)
- **Empty:** ไม่มีแผนของปีนั้น → `EmptyBlock` + ปุ่ม "Create plan for 2027" (PL · API #3) · ไม่มี Production Plan → ลิงก์ไปหน้า import
- **Error:** `UPSTREAM_UNAVAILABLE` → แสดงข้อมูลล่าสุดที่มี + แถบส้ม "AOG / Human OS unavailable – showing data as of …" · อื่น ๆ → `EmptyBlock` + Retry
- **Stale / calculating:** `CalcStatusBanner` (0.2) · ตัวเลขยังแสดง (จางลงเล็กน้อย)
- **Read-only:** แผน `APPROVED` / `SUPERSEDED` → ช่องแก้ไม่มีขอบเส้นประ · แถบ "This version is approved and read-only. Changes create a new draft." (PL มีปุ่ม "Create new draft")
- **Conflict:** 409 `VERSION_CONFLICT` → dialog "Someone else updated this. Reload to see the latest." แล้วโหลดข้อมูลใหม่

---

## 1. Summary (หน้า 21)

**ผู้ใช้:** Planner (หลัก) · Station Manager (สถานีตัวเอง) · ผู้บริหาร / HR / LM Manager (ดู)
**จุดประสงค์:** ตอบ "ต้องมีกี่คน มีพอไหม" ของสถานีที่เลือก ในช่วงตารางบินปัจจุบัน (เช่น IATA Winter ธ.ค. 2026 – มี.ค. 2027) และเห็นภาพทุกสถานี

### 1.1 Layout
1. **การ์ดตำแหน่ง 2 ใบ (CS · Mechanic)** — grid 2 คอลัมน์ (มือถือ 1)
   - หัว: ชื่อตำแหน่ง + `Pill` สถานะ ("Short 3")
   - 3 ตัวเลข: Required 36 · Available (home station) 33 · Gap −3
   - กล่อง "Where does 'required' come from?" (ขยาย / ยุบได้) = ขั้นตอนแนวนอน 4 ขั้น: Positions per day **13** (D 6 + N 7) → Roster staff **26** (× 7 days ÷ 3.5 shifts/person/week) → Allowance **+38%** (ลา อบรม ป่วย) → Required **36** (26 × 1.38) · แต่ละขั้นมี ⓘ และลิงก์ไปกลุ่มสมมติฐานที่เกี่ยวข้อง (`derivation.assumptionRefs`)
2. **กราฟ "Concurrent CS demand vs shift capacity"** (แท็บสลับ CS / Mech)
   - **ComposedChart:** แท่ง (Bar) 24 แท่งต่อชั่วโมง LT = `requiredPeak` · แท่งที่ `exceeds` เป็นสีแดง อื่นสีหลัก · เส้นขั้นบันได (Line `type="stepAfter"`) = `shiftCapacity` · แกน X 00–23 · ReferenceArea แรเงาช่วง `exceedWindows`
   - ใต้กราฟ: ข้อความจาก `exceedWindows` ("20:00–23:00 needs 7, N shift has 6") + legend
   - บรรทัด CS-as-Mech: "CS worked 42 h as Mech last month (~0.3 FTE) · supports Mech headcount request" (`csAsMech`)
3. **Gap-closing options** — รายการการ์ดเล็ก (icon + ชื่อการกระทำ + ผล `+2 CS` / `+4 Mech` + รายละเอียด + `OwnerBadge` ผู้ที่รอ เช่น "Pending QA") · ลิงก์ "Try in Scenarios →" (เปิดแท็บสถานการณ์พร้อม prefill จาก `scenarioTemplate`)
4. **Gap next 12 months** — **grouped bar chart** (BarChart ค่าลบ แกนศูนย์ตรงกลาง) CS gap / Mech gap ต่อเดือน "ก่อนดำเนินการ" · `ReferenceLine` แนวตั้ง + label สำหรับ `events` (New customer มี.ค. · Peak ต.ค.–พ.ย.) · ลิงก์ "Workforce plan →"
5. **CS shortage by type rating** — ตารางเล็ก 3 คอลัมน์ (Type · engine / category · gap) + `Pill` ("Short 1", "None", "Exact") · ลิงก์ "See all types in Certifying Staff →" (หน้า `04`)
6. **All stations (CS + Mech)** — ตารางเรียงสถานี: Required · Available · Gap · สถานะ · แถวรวมองค์กรพร้อมป้าย `shortageType` ("Org-wide shortage – hiring needed" / "Station-only shortage – rotation possible") · หมายเหตุ "Counted by home station · rotations visible when a station is selected" · คลิกแถว → เปลี่ยนสถานี

### 1.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| การ์ด · 12 เดือน · type rating · ทุกสถานี · CS-as-Mech | `GET /roster/manpower-plans/current/summary?stationCode=&month=` (API §5.1) |
| กราฟรายชั่วโมง | `GET /roster/manpower-plans/{planId}/hourly-demand?stationCode=&position=&month=` (API §5.2) · โหลดแยก (lazy) |
| แนวทางปิดช่องว่าง | `GET /roster/manpower-plans/{planId}/gap-actions` (API §5.3) |

### 1.3 Actions
| การกระทำ | ผล |
|---|---|
| เปลี่ยนสถานี / เดือนอ้างอิง | โหลด summary ใหม่ |
| สลับ CS / Mech ในกราฟ | เรียก hourly-demand ใหม่ |
| "Try in Scenarios →" | ไปแท็บ 21a + เปิด dialog สร้างสถานการณ์ prefill (POST ยังไม่เกิดจนกด Save) |
| คลิกแถวสถานี | เปลี่ยน `station` ใน query string |

### 1.4 สิทธิ์และสถานะ
- ทุกบทบาทที่ดูได้เห็นเหมือนกัน · SM: ตาราง All stations แสดงเฉพาะสถานีตัวเอง + แถวรวมองค์กร (**สมมติฐาน** · API Q3)
- ไม่มีปุ่มเขียนในหน้านี้ (ยกเว้น Recalculate ใน header สำหรับ PL)
- ถ้า `capabilityShortages` ว่างเพราะ QA ยังไม่มีข้อมูล B1/B2 ต่อแบบ → `EmptyBlock` "Type-level data from QA not available yet"

### 1.5 เทียบกับโค้ดปัจจุบัน
- `SummaryTab.tsx` (mock: KPI tiles, ตาราง License/Mechanic รายวัน, simulation กะเสริม) → **แทนที่** ด้วยโครงใหม่ · `KpiTile` ใช้ `StatTile` ของ RosterUi แทน
- การคำนวณใน `lib/roster/manpower.ts` (`computeRequirement`, `reliefFactor`, `peakConcurrency`) → **ย้ายไป server** · frontend แสดงผล `derivation` อย่างเดียว · สูตรเดิม (หาร) ต่างจากต้นแบบ (คูณ) ดู API §12.1 / Q11 · เก็บไฟล์ไว้จนกว่า API พร้อม แล้วลบพร้อม `manpower.test.ts`
- `SimulationCard` (กะเสริม) → ย้ายแนวคิดไปเป็นทางเลือกในแท็บสถานการณ์

---

## 2. Scenarios / what-if (หน้า 21a)

**ผู้ใช้:** Planner (สร้าง ประเมิน ตัดสินใจ) · LM Manager (อนุมัติ) · ผู้บริหาร (ดู / ส่งออก) · SM (ดูสถานีตัวเอง)
**จุดประสงค์:** ทดลองทางเลือกได้ถึง 4 แบบ (รวมกะสองช่วง) ก่อนตัดสินใจ · ไม่กระทบแผนจนกว่าจะ Apply · บันทึกเหตุผลเมื่อไม่ตามคำแนะนำ และเงื่อนไขทบทวน

### 2.1 Layout (2 คอลัมน์ · มือถือซ้อน)
**ซ้าย (≈ 280px): Saved scenarios**
- รายการการ์ด: ชื่อ · สถานี · ช่วง · สรุป trigger ("+8 flights/day · Mar 2027") · `Pill` สถานะ (Draft · Saved · Pending approval · Approved · Applied → Plan v2 · Review due) · บรรทัดการตัดสินใจ ("Chose A · not recommended · review Oct 2027")
- ปุ่ม `+ New scenario` (PL) · filter สถานะ (**สมมติฐาน**)

**ขวา: รายละเอียดสถานการณ์**
1. หัว: ชื่อ · trigger ("From Jul 2027 · +6 flights/week after 20:00 · Source: Commercial forecast") · ปุ่ม Edit (PL, สถานะแก้ได้)
2. **Timeline 24 ชม.** — custom component (ไม่ใช่ chart lib): แถวบน = histogram แท่งเล็กต่อชั่วโมงของ "aircraft on ground" (แท่งเข้ม = เที่ยวใหม่) · ใต้ลงมา 1 แถวต่อทางเลือก (A–D) = แถบช่วงกะแบบ Gantt (`bands`: SHIFT สีหลัก, OT/call-out ลายทแยง, กะสองช่วงแสดงสองแถบ segment 1 / 2) · แกน 00–21 · legend
   - ทำเป็น CSS grid 24 คอลัมน์ (ง่ายและ responsive) — **สมมติฐาน** · มือถือ scroll แนวนอนในกรอบ
3. **Option cards (≤ 4)** — grid 4 คอลัมน์ (≥ 1280px) / 2 / 1
   - หัว: ตัวอักษร + ชื่อ · `Pill` "Recommended" (`recommendedOptionId`) · "Selected"
   - คำอธิบาย (กะ เวลา · กะสองช่วงแสดง net hours และช่วงว่าง)
   - Metric list 7 แถว: CS / Mech required · Change vs current · Flights outside shift/week · Forecast OT h/month · Fatigue rules (Pass / Near miss n/month — `fatigueCheck` เปิดดู `CheckResultList`) · Flight coverage % · Earliest start
   - ข้อสรุป (`insightCodes` → `InsightList`)
   - ปุ่ม "Choose this option" (PL) / "✓ Selected"
   - เมนู ⋯ : Edit option · Delete option (PL)
   - การ์ดสุดท้าย (ถ้ามี < 4): `+ Combined / custom option` (เช่น A แล้วค่อย B)
   - ค่าที่ดีที่สุดในแต่ละแถว metric ไฮไลต์ (**สมมติฐาน** · ช่วยเปรียบเทียบ)
4. **Decision panel** (แสดงหลังเลือกทางเลือก)
   - "Decision: Option A" · ถ้าไม่ตาม recommended → ข้อความ "Not following recommendation (B) requires a reason and approver" + `ReasonPicker` (บังคับ: Budget · Awaiting schedule confirmation · 13 h shift constraint · Management policy · Other) + textarea หมายเหตุ
   - Proposer (ผู้ใช้ปัจจุบัน) · Approver: LM Manager
   - **Review conditions:** รายการแถวแก้ได้ — metric (select) · station · operator · threshold (number) · consecutive months (optional) · ปุ่ม + Add condition · และ "or review on" (month picker)
   - **Effect on approval** (อ่านอย่างเดียว · จาก `effectsOnApproval`)
   - ปุ่ม: Cancel · Export for management · **Send to LM Manager for approval**
5. **Approval bar** (LM Manager เมื่อ `PENDING_APPROVAL`): Approve · Reject (ต้องมี comment)
6. **Apply bar** (PL เมื่อ `APPROVED`): "Apply to workforce plan" → ยืนยัน dialog บอกว่าจะสร้าง Plan v3 (draft)

### 2.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| รายการ | `POST /roster/manpower-scenarios/search` |
| รายละเอียด + ผลประเมิน + decision | `GET /roster/manpower-scenarios/{id}` |
| Timeline | `GET /roster/manpower-scenarios/{id}/timeline?day=TYPICAL` |

### 2.3 Actions → endpoint
| Action | Endpoint | หมายเหตุ |
|---|---|---|
| + New scenario (dialog: ชื่อ สถานี ช่วง trigger · checkbox "Generate starter options") | `POST /roster/manpower-scenarios` | แล้วเรียก evaluate อัตโนมัติ |
| Edit scenario | `PUT /roster/manpower-scenarios/{id}` | ส่ง `rowVersion` · ผลประเมินเดิมถูกล้าง → ปุ่ม "Re-evaluate" |
| เพิ่ม / แก้ / ลบทางเลือก (dialog `OptionEditor`: kind, กะ + segments time picker, rotation, extra headcount, phases) | `POST/PUT/DELETE .../options` | ครบ 4 → ปุ่ม + ซ่อน · 422 `SCENARIO_OPTION_LIMIT` → toast |
| Evaluate / Re-evaluate | `POST .../evaluate` → `JobProgress` → `GET /{id}` | การ์ดแสดง skeleton ระหว่างประเมิน |
| Choose option + ส่งอนุมัติ | `POST .../decide` | 422 `DECISION_REASON_REQUIRED` → ไฮไลต์ ReasonPicker · 409 `SCENARIO_NOT_EVALUATED` → แจ้งให้ประเมินใหม่ |
| Approve / Reject | `POST .../approve` · `/reject` | ซ่อนสำหรับผู้เสนอ (`SELF_APPROVAL_NOT_ALLOWED`) |
| Apply | `POST .../apply` | ไปแท็บแผนเวอร์ชันใหม่หลัง job เสร็จ |
| Export for management | `GET .../export?format=XLSX` | ดาวน์โหลด |
| Delete / Archive | `DELETE /{id}` · `POST /{id}/archive` | confirm dialog |

### 2.4 สิทธิ์และสถานะ
- PL: ทุกปุ่มยกเว้น Approve · LMM: Approve / Reject / Export · EX: Export / ดู · SM: ดู (ไม่มีปุ่ม)
- สถานะ `PENDING_APPROVAL` / `APPROVED` / `APPLIED`: การ์ดและ decision panel อ่านอย่างเดียว
- `REVIEW_DUE`: แถบส้มด้านบน "Review condition met: OT at HDY 38 h > 35 h (Nov 2027)" + ปุ่ม "Reopen decision" (PL)
- Empty: ไม่มีสถานการณ์ → `EmptyBlock` + "+ New scenario" · ยังไม่ประเมิน → การ์ดแสดง "Not evaluated" + ปุ่ม Evaluate

### 2.5 เทียบกับโค้ดปัจจุบัน
ไม่มีหน้าเดิม → **สร้างใหม่** · `SimulationCard` ใน `SummaryTab.tsx` (กะเสริม 8:00–20:00) เป็นแนวคิดตั้งต้นของทางเลือก "เพิ่มกะ" แต่ไม่ reuse โค้ด

---

## 3. Workforce plan · All stations (หน้า 22B · หน้าหลักของแท็บแผน)

**ผู้ใช้:** Planner (แก้) · HR (ระบุชื่อคนรับใหม่, อนุมัติ / ออกคำสั่งย้าย) · LM Manager (อนุมัติย้าย) · SM (ดูสถานีตัวเอง) · ผู้บริหาร (ดู)
**จุดประสงค์:** เห็นจำนวน CS / Mech ที่มี "หลังดำเนินการตามแผน" ทุกสถานีรายเดือน เทียบกับที่ต้องมี · กรอกรายการแผน · จดหมายเหตุระบุชื่อ · ทำแผนย้ายถาวร

### 3.1 Layout
1. **Toolbar:** `StationSelect` = "All stations (5)" · `PlanYearSelect` · segmented control **CS + Mech / CS / Mech** · ปุ่ม `Export plan (Excel)` · ลิงก์สลับไปมุมมองสถานีเดียว · `PlanVersionBadge` + ปุ่ม Submit for approval (PL, DRAFT) / Approve – Reject (ผู้อนุมัติแผน · API Q2)
2. **`MonthGrid` (ซ้าย ~70%)** — คอลัมน์: Station | Jan … Dec
   - แถวสถานี (กาง/ยุบ ▾ ▸): "BKK · CS + Mech total · home 57" → `GapCell` ต่อเดือน (ตัวเลข available + `−n` แดงเมื่อ < required · tooltip "Required 66")
   - เมื่อกาง: แถว CS → แถวรายการแผนของ CS (Hire CS · Type course · Rotate in · Rotate out · Permanent transfer in/out) → แถว Mech → แถวรายการแผนของ Mech · แถวรายการแผนมีขอบเส้นประ = แก้ได้ (PL) · ค่า rotate แสดง "+1 HKT" · transfer แสดง "−1 → HKT" + `Pill` สถานะ (Pending approval / HR order 🔒)
   - แถวสุดท้าย "Organisation total (rotations netted)" กางเป็น CS / Mech
   - ช่องที่มีหมายเหตุระบุชื่อ: จุดสีมุมขวาบน · ช่องที่เลือก: กรอบหนา
   - Legend ใต้ตาราง: Meets requirement · Below requirement (−n) · Has named note · Dashed = editable · Selected cell
3. **`CellDetailPanel` (ขวา ~30% · มือถือเป็น bottom sheet)** — หัว "BKK · CS · April 2027" + "Have 40 · need 40 · OK"
   - การ์ดต่อรายการแผนในช่องนั้น (และรายการที่เกี่ยวข้องของเดือนก่อน): ชนิด + ผล ("Permanent transfer −1 → HKT · Pending approval") · รายชื่อ (ชื่อ · รหัส · รายละเอียด) · หมายเหตุ (ผู้เขียน · วันที่) · dependencies ("Needs company authorization from QA before counting as CS") · ผลกระทบ ("Makes BKK short 1 more CS in Mar")
   - การ์ดรายการ HIRE ที่ยังไม่ระบุชื่อ: "Vacancy 2 · not named yet" + ข้อความ "HR adds name and start date → status becomes Named"
   - ปุ่มท้าย: `Add note` · `+ Name a person` · `Save` · สำหรับ TRANSFER: ปุ่มตามสถานะ (Submit · Approve as LM Manager · Approve as HR · Record HR order · Cancel)

### 3.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| ตาราง | `GET /roster/manpower-plans/{planId}/overview?stationCodes=ALL&position=TOTAL&from=&to=&includeLines=true` (API §9.1) · โหลดครั้งเดียวต่อปี/ตำแหน่ง |
| ช่องที่เลือก | `GET /roster/manpower-plans/{planId}/cells?stationCode=&position=&month=` (API §9.3) |
| แผนย้าย | `GET /roster/staff-transfers/{id}` + `/readiness` (API §10) |

### 3.3 Actions → endpoint
| Action | Endpoint | พฤติกรรม |
|---|---|---|
| คลิกช่องตัวเลข | `GET .../cells` | เปิด panel |
| คลิกช่องรายการแผน (เส้นประ) | เปิด `PlanLineEditor` popover: จำนวน · (rotate) สถานีต้นทาง/ปลายทาง + วันที่ + คน · (hire) B1/B2 + type · (type course) รอบหลักสูตร | กด Check → `POST .../lines` `dryRun: true` → แสดง `CheckResultList` · WARN ต้องกรอกเหตุผล (`OVERRIDE_REASON_REQUIRED`) · Save → `POST` / `PUT .../lines` · ช่องที่เปลี่ยนอัปเดตจาก `figuresAffected` (ไม่ต้องโหลดทั้งตาราง) |
| ลบรายการ | `DELETE .../lines/{lineId}` | confirm |
| Name a person | `POST .../lines/{lineId}/assignees` | ค้นหาคนจาก `/roster/search?q=` หรือกรอกชื่อผู้สมัคร (HR, HIRE) |
| Add note | `POST .../lines/{lineId}/notes` | |
| Plan permanent transfer (จาก panel ของช่อง หรือแถว Permanent transfer) | dialog: คน · สถานีปลายทาง · วันที่มีผล · เหตุผล → `POST /roster/staff-transfers` `dryRun` (แสดง impact + readiness) → Save | สร้างรายการ TRANSFER คู่ใน grid |
| Submit / Approve / Reject / HR order / Revoke / Cancel | `POST /roster/staff-transfers/{id}/…` | ดู 3.4 |
| Export | `GET .../export?scope=ALL_STATIONS&position=&from=&to=&lang=` | ถ้าได้ 202 → `JobProgress` แล้วดาวน์โหลด |
| Submit plan for approval | `POST /roster/manpower-plans/{planId}/submit` | |

### 3.4 ขั้นตอนย้ายถาวรบนหน้าจอ
`TransferStepper` ใน panel: **Plan (Planner) → Pending approval (LM Manager + HR) → HR order (locked) → Effective**
- แต่ละขั้นแสดงผู้ทำ วันที่ และ comment · ขั้นอนุมัติแสดงสองช่อง (LM Manager ✓ / HR ⏳) — คู่ขนาน (**สมมติฐาน** · API Q5)
- `Record HR order` (HR, สถานะ APPROVED): dialog เลขคำสั่ง · วันที่คำสั่ง · วันที่มีผล · แนบไฟล์ (**สมมติฐาน**: ใช้ upload เดิมของ SAMS) → ช่องในตารางแสดง 🔒 และปุ่มแก้หายทั้งหมด · tooltip "Locked by HR order HR-2027-014"
- Readiness (`CheckResultList`): station authorization · customer auth · airport pass (ถ้ามีข้อมูล) — ไม่บล็อก แต่แสดงเตือนก่อนอนุมัติ
- `humanOsSync.matchesOrder = false` หลังวันที่มีผล → `Pill` ส้ม "Human OS not updated" (API §10.1)

### 3.5 สิทธิ์
| องค์ประกอบ | PL | HR | LMM | SM | EX |
|---|---|---|---|---|---|
| ขอบเส้นประ / PlanLineEditor | ✓ (DRAFT) | — | — | — | — |
| + Name a person (HIRE) | ✓ | ✓ | — | — | — |
| Add note | ✓ | ✓ | — | — (**สมมติฐาน**) | — |
| Plan transfer · Submit · Cancel | ✓ | — | — | — | — |
| Approve transfer | — | ✓ (as HR) | ✓ | — | — |
| Record / revoke HR order | — | ✓ | — | — | — |
| Export | ✓ | ✓ | ✓ | ✓ (สถานีตัวเอง) | ✓ |
| ชื่อเต็มใน panel | ✓ | ✓ | ✓ | ✓ ◐ | ชื่อย่อ (PDPA) |

### 3.6 สถานะ
- แผน `APPROVED`: ไม่มีขอบเส้นประ · แถบ read-only (0.6) · transfer ยังทำงานตามสถานะของมันเอง (**สมมติฐาน** · การย้ายไม่ต้องรอแผนเวอร์ชันใหม่)
- 409 `PLAN_LINE_LOCKED` / `TRANSFER_LOCKED` → toast + รีเฟรชช่อง
- ตารางใหญ่ (5–8 สถานี × 12 เดือน × ~14 แถว) render ได้โดยไม่ต้อง virtualize · ถ้าเกิน 20 สถานีพิจารณา virtualize (**สมมติฐาน**)

### 3.7 เทียบกับโค้ดปัจจุบัน
ไม่มีหน้าเดิม → **สร้างใหม่** · แท็บ "ช่าง (Staff)" และ "เที่ยวบิน (Flights)" ใน `planning/page.tsx` **ไม่ย้ายมา** (ซ้ำกับ Certifying Staff / Mech Staff `04` และ Flight Roster `01`) · `RosterTransfer` / `movementStatus()` ใน `lib/roster/manpower.ts` ใช้อ้างอิงชื่อสถานะ Rotate / Transfer ได้ แต่ข้อมูลจริงมาจาก API

---

## 4. Workforce plan · Single station (หน้า 22)

**ผู้ใช้:** Planner · SM (สถานีตัวเอง) · HR / LM Manager / ผู้บริหาร (ดู)
**จุดประสงค์:** แผนละเอียดของสถานีเดียว: ความต้องการ → กำลังคนที่มี → แผนดำเนินการ → ส่วนต่างหลังดำเนินการ · เลือก 12 เดือนข้างหน้า / ปีแผน / หลายปี (2027–2029) · บอกว่าต้องเริ่มดำเนินการเมื่อไร

### 4.1 Layout
1. **Toolbar:** `StationSelect` (BKK) · segmented **Next 12 months / Plan year [2027 ▾] / Multi-year (3 yrs)** · segmented **CS / Mech / Total** · `Export plan (Excel)`
2. **KPI row (4 × `StatTile`):** Peak required in year **42** (Dec 2027) · Gap if no action **−9** (worst Dec) · After plan **4 months still short** (Jan–Mar, Dec) · Planned CS additions **+8** (hire 4 · type course 4)
3. **ตารางแผนรายเดือน (`MonthGrid`)** หน่วย: คน · คอลัมน์ 12 เดือน + "Full year"
   - กลุ่ม **Demand:** Required (calculated) — เดือน `isForecast` มีป้าย "Forecast" / ตัวเอียง
   - กลุ่ม **Current workforce & known changes:** Known changes from source systems (+2 / −1 · tooltip รายการ) · Available if no action (calculated) · Gap before action (calculated, แดง)
   - กลุ่ม **Action plan** (เส้นประ แก้ได้): Hire (start) · Type course · Rotate in (from) · Rotate out (to)
   - แถว **Gap after action** (calculated · `GapCell`) · คอลัมน์ Full year: "max 42", "end 33", "worst −9", "+4", "4 person-months", "4 months short"
   - ข้อความใต้ตาราง: "Dashed = editable by planner · other rows calculated from schedule, manning, HR and Training · In 'All stations' rotations in and out net to zero"
   - **Multi-year:** 36 คอลัมน์ scroll แนวนอน + หัวกลุ่มปี · หรือย่อเป็นรายไตรมาส (toggle "Quarterly" — **สมมติฐาน**) · ปีหลังปีแผนมีพื้นหลังลายจาง = คาดการณ์ (API Q4)
4. **"When must we start?" (lead time)** — ตาราง: Action · Duration (owner `OwnerBadge`) · Ready by · **Start by** · แถวที่ `alert = DUE_SOON` ส้ม, `OVERDUE` แดง
5. **Rotation suggestions from other stations** — รายการการ์ด: ช่วงเดือน · จากสถานี · เหตุผล (`reasonCodes`) · สถานะ (In plan / New / Not possible) · ปุ่ม **Add to plan** · **Dismiss** (PL)
6. **Action summary (ปี)** — การ์ดสรุป 4 ช่อง: Hire 4 (Mar 2 · Oct 2) · Type course 4 (A320neo 2 ready Apr · B737 MAX 2 ready Nov) · Rotate in 4 person-months · Months still short 4 + ข้อความแนะนำ (ORG_WIDE → "Use OT/call-out and bring next year's hiring forward") · หมายเหตุ "Export this plan for HR and Finance to calculate budget in their own systems"

### 4.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| KPI · ตาราง · สรุป | `GET /roster/manpower-plans/{planId}/stations/{code}?position=&range=&year=` (API §9.2) |
| Lead time | `GET .../stations/{code}/lead-times` (API §9.6) |
| ข้อเสนอ rotate | `GET .../stations/{code}/rotate-suggestions?position=&from=&to=` (API §9.7) |
| ช่องที่เลือก | `GET .../cells` (ใช้ `CellDetailPanel` เดียวกับ 22B) |

### 4.3 Actions → endpoint
| Action | Endpoint |
|---|---|
| แก้ช่อง Action plan | `PlanLineEditor` → `POST/PUT/DELETE .../lines` (เหมือน 3.3) · หลังบันทึกเรียก `/stations/{code}` และ `/lead-times` ใหม่ |
| Add to plan (rotate suggestion) | `POST .../lines` `kind: ROTATE` + `suggestionId` (เปิด editor prefill ให้เลือกคนก่อน — **สมมติฐาน**) |
| Dismiss | `POST .../rotate-suggestions/{id}/dismiss` |
| Export | `GET .../export?scope=STATION&stationCode=&position=&range=` |
| สลับ range / ปี / ตำแหน่ง | โหลด `/stations/{code}` ใหม่ (cache ต่อ key) |

### 4.4 สิทธิ์และสถานะ
- PL แก้ได้เฉพาะแผน DRAFT · SM ดู (ไม่มีเส้นประ / ปุ่ม Add to plan) · ผู้ใช้อื่นดู
- เลือกสถานีที่ไม่มีแผน (เช่น FUK ก่อน go-live) → `EmptyBlock` "Station not in this plan" (**สมมติฐาน**)
- Multi-year ที่ปีถัดไปไม่มี demand → แถว Required แสดง "–" + ⓘ "No demand source for 2029"

### 4.5 เทียบกับโค้ดปัจจุบัน
ไม่มีหน้าเดิม → **สร้างใหม่** · ใช้ `MonthGrid`, `GapCell`, `PlanLineEditor`, `CellDetailPanel` ร่วมกับ 22B

---

## 5. Trend (หน้า 21b)

**ผู้ใช้:** Planner · Commercial · ผู้บริหาร · SM (สถานีตัวเอง) · HR
**จุดประสงค์:** เที่ยวบินเทียบ CS / Mech รายเดือน และการเปลี่ยนแปลงเทียบเดือนก่อน / ปีก่อน / เฉลี่ย 3 เดือน · เห็นว่าลูกค้าใดทำให้ตัวเลขเปลี่ยน

### 5.1 Layout
1. **หัว:** "Flights vs workforce · Production Plan 26 Oct 2026 (Commercial) · Current flights checked with AOG" + ป้าย "Flights from file · some Mech months estimated" + ปุ่ม `Import new version ›` (PL)
2. **Filter bar:** `StationSelect` · Range (month-range picker · ค่าเริ่มต้น ปีแผน) · **Compare with:** segmented Prev month / Prev year / 3-month avg · **Count:** segmented Including Discussing / Current only · ข้อความ "On hold · Suspended · Cancel not counted"
3. **KPI row (4 × `StatTile` + ⓘ):** Flights (เดือนที่เลือก) 2,139 **+22%** · Current 1,658 · Discussing 481 | CS (home) 49 +4% | Mech (home) 40 +11% (ป้าย "estimated") | Flights per person CS 43.7 +17% · Mech 53.5 +10%
   - เดือนของ KPI = เดือนที่คลิกในกราฟ/ตาราง (ค่าเริ่มต้น: เดือนที่เปลี่ยนมากสุด — **สมมติฐาน** ต้นแบบแสดง ต.ค. 2027)
4. **กราฟ "Flights per month vs CS / Mech"** — **ComposedChart**: stacked Bar (Current สีเข้ม + Discussing สีอ่อน/ลาย) แกนซ้าย = เที่ยวบิน · 2 Line (CS, Mech) แกนขวา = คน · จุดที่ `isEstimated` เป็นจุดกลวง + เส้นประ · คลิกแท่ง = เลือกเดือน · ถ้า Count = Current only ซ่อนชั้น Discussing
5. **Auto summary** (`InsightList`) — bullet 3–5 ข้อ · แต่ละข้อมีลิงก์ไปเดือนที่เกี่ยวข้อง · ลิงก์ "See workforce plan for high-load months ›"
6. **ตารางรายเดือน** — คอลัมน์: Metric | Dec 26 (ฐาน) | Jan … Dec | Full year · แถว: Flights (Current / Discussing / Total) · Flights per day · CS · Mech · Flights per CS · Flights per Mech · Required (incl. Discussing / Current only) · Gap-closing plan (hire / type course / rotate) · ค่าแต่ละช่องแสดงตัวเลข + % ตามฐานเทียบที่เลือก · ช่อง `highlight` ส้ม (|Δ| > 10%) · คลิกหัวคอลัมน์เดือน → panel รายลูกค้า
   - หมายเหตุใต้ตาราง: "Orange = change over ±10% · flights per day removes the effect of month length · click a month to see customers · full year vs 2026 (15,862 flights)"
7. **Customers driving the change** — ตาราง: Airline · status `Pill` (Current / Discussing / Suspended) · type · คำอธิบาย (start month, volume change) · flights in range · แถวที่ไม่นับ (Suspended) ตัวจาง "not counted"

### 5.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| KPI · กราฟ · ตาราง · insights | `GET /roster/manpower-trend?stationCode=&from=&to=&countMode=&compare=` (API §6.1) · response มี % ทุกฐาน → สลับ "Compare with" ไม่ต้องเรียกใหม่ |
| ลูกค้า (ทั้งช่วง / เดือนเดียว) | `GET /roster/manpower-trend/customers?…&month=` (API §6.2) |
| สถานะ Production Plan | `GET /roster/production-plans/status` (แถบเตือน > 7 วัน) |

### 5.3 Actions
| Action | ผล |
|---|---|
| สลับ Count | เรียก trend ใหม่ (ตัวหาร / required เปลี่ยน) |
| สลับ Compare with | client-side (เลือก field `prevMonthPct` / `prevYearPct` / `avg3mPct`) |
| คลิกเดือน | อัปเดต KPI + เรียก customers ของเดือนนั้น |
| Import new version › | ไป `/roster/manpower/planning/production-plan` (PL เท่านั้น) |

### 5.4 สิทธิ์และสถานะ
- ไม่มีการเขียนในหน้านี้ · ปุ่ม Import แสดงเฉพาะ PL
- Production Plan stale → แถบส้ม "No new Production Plan for 33 days (threshold 7)" + ปุ่ม Import (PL)
- ไม่มี Production Plan เลย → `EmptyBlock` "Import the first Production Plan"

### 5.5 เทียบกับโค้ดปัจจุบัน
ไม่มีหน้าเดิม → **สร้างใหม่**

---

## 6. Production Plan import (หน้า 21c)

**ผู้ใช้:** Planner (นำเข้า) · Commercial / ผู้บริหาร (ดูประวัติ — **สมมติฐาน**)
**จุดประสงค์:** นำเข้าไฟล์ Production Plan ของ Commercial ทุกสัปดาห์ · ตรวจรูปแบบ · ดูสิ่งที่เปลี่ยนจากฉบับก่อน · เทียบเที่ยว Current กับระบบ AOG · ยืนยัน → คำนวณแผนใหม่ · แก้ตัวเลขในระบบไม่ได้

### 6.1 Layout
1. **หัว:** "Import Production Plan" · คำอธิบาย "Content owned by Commercial (weekly). Planner imports. Numbers can't be edited here – fix the file and re-import." · ลิงก์ `‹ Trend` · ลิงก์ "Download template" (API #13)
2. **Stepper 4 ขั้น:** 1 Choose file · 2 Validate format · 3 Review changes · 4 Confirm import (สถานะ Done / Current / Pending)
3. **ขั้น 1:** dropzone (.xlsx) + ช่อง "Version date" (ค่าเริ่มต้นอ่านจากชื่อไฟล์) → อัปโหลด → `JobProgress` (กำลังตรวจ)
4. **ขั้น 2–3 (หน้าเดียว · 2 คอลัมน์):**
   - **ซ้าย: "What changed · 2 Nov vs 26 Oct 2026"** (ชื่อไฟล์ · จำนวนแถว · สถานี) — รายการการ์ดต่อ diff: `Pill` ชนิด (New customer · Status change · Volume change · On hold) · ลูกค้า · รายละเอียด (ก่อน → หลัง, ช่วงเดือน) · ตัวเลข ± ชิดขวา · diff ที่ `aogMismatch` มีไอคอนเตือน
   - กล่อง **Impact on workforce plan** (จาก `impact`): "BKK needs +1 B1 A320 from Jun 2027"
   - ตาราง **Compare Current flights with AOG**: Airline · month · Plan · AOG · diff % · สถานะ (แดง "Check with Commercial" เมื่อ > 10% · เขียว "Match") · หมายเหตุ "Discussing isn't in AOG so not compared"
   - **ขวา: Format checks** — รายการ ✓ / ! / ✕ จาก `validation` (sheet layout · airline codes 47/47 · statuses · auto-fixed type "A321Neo → A321neo" · remarks outside column 6 rows) · ✕ = ERROR (ยืนยันไม่ได้)
   - ปุ่ม "View rows" → drawer ตารางแถวในไฟล์ (อ่านอย่างเดียว · paging · filter airline/station/month) (API #16)
5. **ขั้น 4 (ใต้ด้านขวา):** textarea "Import note" · checkbox "I've reviewed the warnings" (แสดงเมื่อมี WARN) · ปุ่ม **Confirm import · 2 Nov 2026** · ข้อความ "Importer, time and changes are recorded in the audit log · workforce plan is recalculated immediately" · ปุ่มรอง Cancel import
6. **Version history** (ด้านขวาล่าง หรือแท็บ): รายการ: วันที่ฉบับ · ผู้นำเข้า · สรุปการเปลี่ยน · `Pill` "In use" · เมนู: View diff · Download file · ท้ายรายการ: "Alert when no new version for more than 7 days"

### 6.2 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| อัปโหลด | `POST /roster/production-plans/imports` (multipart) → `jobId` |
| ผลตรวจ + diff + AOG + impact | `GET /roster/production-plans/imports/{importId}` (poll ระหว่าง `VALIDATING`) |
| แถวในไฟล์ | `POST .../imports/{importId}/rows/search` |
| ยืนยัน | `POST .../imports/{importId}/confirm` → `recalculation.jobId` |
| ยกเลิก | `DELETE .../imports/{importId}` |
| ประวัติ · ฉบับ · ไฟล์ | `POST /roster/production-plans/search` · `GET /{versionId}` · `GET /{versionId}/file` |
| เทมเพลต | `GET /roster/production-plans/template` |

### 6.3 Error / states
| กรณี | หน้าจอ |
|---|---|
| `INVALID` (มี ERROR) | ขั้น 2 ค้าง · ปุ่ม Confirm ปิด · ปุ่ม "Upload corrected file" |
| 422 `IMPORT_INVALID_FORMAT` | toast + ค้างที่ขั้น 1 |
| 409 `IMPORT_DUPLICATE_FILE` | "This file is the same as the version in use" |
| 409 `IMPORT_BASE_CHANGED` | dialog "Another version was imported meanwhile – review changes again" → โหลดใหม่ |
| 422 `IMPORT_WARNINGS_NOT_ACKNOWLEDGED` | ไฮไลต์ checkbox |
| `EXPIRED` | "This preview expired – upload again" |
| ยืนยันสำเร็จ | toast "Imported. Recalculating workforce plan…" + `JobProgress` · เมื่อเสร็จ ลิงก์ "View trend" / "View plan" |
| ออกจากหน้าระหว่างขั้น 3 | การนำเข้าค้างเป็น VALIDATED (กลับมาเปิดต่อได้จากแถบ "Unfinished import from …" — **สมมติฐาน**) |

### 6.4 สิทธิ์
- ทั้งหน้า (อัปโหลด / ยืนยัน): PL เท่านั้น (`PRODUCTION_PLAN_IMPORT` canCreate) · ผู้มีสิทธิ์ดูอย่างเดียวเห็นเฉพาะ Version history + ดาวน์โหลด (**สมมติฐาน**)
- ไม่มี UI แก้ตัวเลขในทุกกรณี

### 6.5 เทียบกับโค้ดปัจจุบัน
ไม่มีหน้าเดิม → **สร้างใหม่** · ตรวจไฟล์ทำฝั่ง server (ไม่ใช้ `xlsx` / `exceljs` ฝั่ง client เพื่อให้กติกาตรวจอยู่ที่เดียว — **สมมติฐาน**)

---

## 7. Assumptions (หน้า 23 · 23-1 … 23-6)

**ผู้ใช้:** Planner (แก้ค่าของ Planning · เสนอแก้ค่าของคนอื่น) · HR / Training / QA / Commercial (ยืนยันค่าที่ตนเป็นเจ้าของ · ทบทวน) · ผู้บริหาร / SM (ดู)
**จุดประสงค์:** "ที่มาของตัวเลขทั้งหมดในแผนกำลังคน" · ทุกค่ามีเจ้าของ · แก้แล้วเห็นผลกระทบก่อน · เจ้าของยืนยันก่อนมีผล · มีประวัติ

### 7.1 Layout ร่วม (ทุกกลุ่ม)
- หัว: "Applies to plan 2027 · Draft v2" + `PlanYearSelect`
- **ซ้าย: รายการ 6 กลุ่ม** (nav แนวตั้ง · มือถือเป็น select): ชื่อ + จำนวนรายการ · `OwnerBadge` เจ้าของ · ป้ายสถานะ (`badges`: "HDY · KBV · CEI single shift", "Jul–Dec forecast", "2 pending · 1 actual differs", "2 steps take longer", "Not reviewed for 14 months")
- **ขวา: เนื้อหากลุ่ม** = หัว + คำอธิบาย + "Owner: …" · ตาราง/ฟอร์มของกลุ่ม · `ValueStateLegend` · กล่อง **Where it's used** (`usage`) · กล่อง **Change history** (5 รายการล่าสุด + "View all")
- ช่องค่า: กรอกได้ = input ขอบเส้นประ · คำนวณ = ข้อความเทา · แก้แล้วรอยืนยัน = พื้นเหลือง + ค่าเดิมขีดฆ่า ("26 was 20") · ค่าจริงต่างมาก = ไอคอนเตือน + tooltip ค่าจริง
- **Unsaved changes bar** (sticky ล่าง เมื่อมีการแก้): สรุปการแก้ ("Recurrent training CS 20 → 26 days") · ผลต่อค่า derived ("Total allowance CS 69 → 75 days (38% → 41%)") · ตาราง impact (Station · Before · After · Δ) · ข้อความ "Owned by Training – must be confirmed before taking effect · plan becomes v3" · ปุ่ม **Send to Training for confirmation** (หรือ **Save** ถ้าผู้ใช้เป็นเจ้าของ) · Cancel

### 7.2 รายละเอียดต่อกลุ่ม
| กลุ่ม (หน้า) | เนื้อหา | ค่าที่แก้ได้ | หมายเหตุ |
|---|---|---|---|
| 1 Shift pattern (23-1) | ตาราง: Station · Shifts · Times · h/shift · Rotation · shifts/person/week · shifts/person/year (+ ป้าย "changed Oct 2026", "single shift") · กล่อง Handover overlap 30 min · กล่อง single-shift stations (ลิงก์ "Settings → Shifts & patterns") · กล่อง start time per station | Rotation · effective date · handover overlap (Planning) | เวลา/รหัสกะอ่านจาก Human OS (ไม่แก้ที่นี่ · ลิงก์ไปหน้าตั้งค่ากะ `06`) — **สมมติฐาน** ว่ารูปแบบกะของแผนอ้างจาก settings |
| 2 Demand drivers (23-2) | ตารางแหล่งความต้องการ: Item · Period · Value · Owner (ตารางบินยืนยัน · คาดการณ์ +5% · manning standard 38 กฎ · สัญญาใหม่ XE · สัญญาสิ้นสุด XB) · **Seasonality heatmap** station × month (ช่องกดวนค่า High → Normal → Low · สีแดง/เทา/ฟ้า) · กล่อง "Jul–Dec still forecast" | Forecast growth % (Commercial) · contract events (Commercial) · seasonality (Planning) | manning standard ลิงก์ไปหน้า `06` · ตารางบินยืนยันอ่านอย่างเดียว · ★ ความสัมพันธ์กับ Production Plan (API Q7) |
| 3 Allowances (23-3) | บรรทัดฐาน "Base: 182 shifts/person/year (group 1) · Applies to: All stations ▾" · ตาราง: Item · CS days · CS % · CS actual · Mech days · Mech % · Mech actual · Owner (vacation 6 · sick 10/16 · business 3 · public holidays [Awaiting HR] · recurrent training 26/14 · other 11 · **Total** ใช้คูณ) · ตาราง long absences (maternity · ordination / military · type course → หักรายคน) · callout ค่าจริงต่าง ("Recurrent CS actual 27.7 vs 20 set · Training proposes 26") | days ต่อรายการต่อตำแหน่ง | % = days ÷ 182 คำนวณที่ client เพื่อ preview ทันที แต่ค่าที่บันทึกมาจาก server dryRun · ★ ตัวเลขรวมในต้นแบบไม่ตรงกัน (API Q12) |
| 4 Lead times (23-4) | ตาราง: Step · Set · Actual avg · Owner (8 ขั้น) · ตารางรอบ type course (Course · rounds · seats) อ่านอย่างเดียวจาก Training · callout "New CS takes ~3.7 months (4.3 using actuals) – start ~3 weeks earlier" | Set (ระยะเวลา + หน่วย เดือน/สัปดาห์) ต่อขั้น | ขั้นที่ทำคู่ขนาน (บัตรผ่าน) แสดงป้าย "parallel" |
| 5 Counting rules (23-5) | ตาราง: Case · Option (select) · Effect (dual role · rotate · long leave > 30 d · probation · AMEL without auth · resigned) · กล่อง "Changing rules doesn't change past numbers – approved plans keep their rule set; new rules apply to the next version" | Option (HR · Planning) | การแก้ใด ๆ แสดง impact เป็น "applies to next version" |
| 6 Alert thresholds (23-6) | ตาราง: Threshold · Value · Notify (recipients chips) (10 เกณฑ์ + เพิ่ม 3 ของไฟล์นี้: Production Plan stale 7 d · AOG mismatch 10% · trend change 10% — **สมมติฐาน**) · แถบ "Not reviewed for 14 months" + ปุ่ม **Confirm still valid** | Value · recipients (Planning) | Type rating / ETOPS / RVSM / RNP = "per certificate" อ่านอย่างเดียว |

### 7.3 Data และ endpoint
| ส่วน | Endpoint |
|---|---|
| รายการกลุ่ม + ป้าย | `GET /roster/manpower-assumptions?planYear=` (API §11.3) |
| เนื้อหากลุ่ม | `GET /roster/manpower-assumptions/groups/{group}?planYear=&stationCode=` (API §11.4) |
| Preview ผลกระทบ (debounce 500 ms หลังแก้) | `POST /roster/manpower-assumptions/changes` `dryRun: true` |
| บันทึก / ส่งให้เจ้าของ | `POST /roster/manpower-assumptions/changes` `dryRun: false` |
| คำขอที่รอฉันยืนยัน | `POST /roster/manpower-assumption-changes/search` `{ ownerRole: <ของฉัน>, status: ["PENDING_OWNER_CONFIRMATION"] }` |
| ยืนยัน / ปฏิเสธ | `POST /roster/manpower-assumption-changes/{id}/confirm` · `/reject` |
| ทบทวน | `POST /roster/manpower-assumptions/groups/{group}/review` |
| ประวัติทั้งหมด | `POST /roster/manpower-assumption-changes/search` `{ group }` |
| ชุดปีใหม่ | `POST /roster/manpower-assumption-sets` (PL · ปุ่มใน `PlanYearSelect` "Create 2028 assumptions") |

### 7.4 สิทธิ์และพฤติกรรม
- ช่องแก้ได้เมื่อ: ชุดสมมติฐานเป็น ACTIVE/DRAFT **และ** ผู้ใช้เป็น PL หรือบทบาทเจ้าของค่านั้น · อื่น ๆ อ่านอย่างเดียว
- ผู้แก้เป็นเจ้าของค่า → ปุ่ม "Save" (มีผลทันที → แผนคำนวณใหม่) · ไม่ใช่เจ้าของ → "Send to {Owner} for confirmation"
- เจ้าของค่าเห็นแถบ "1 change awaiting your confirmation" บนกลุ่ม + ปุ่ม Confirm / Reject (เหตุผลบังคับเมื่อ reject) · ซ่อนสำหรับผู้เสนอ
- ค่าที่ `pendingChangeId` → ล็อกการแก้ซ้ำ (tooltip "Awaiting Training confirmation")
- `AWAITING_OWNER_INPUT` (เช่น วันหยุดนักขัตฤกษ์ [Awaiting HR]) → แสดงป้าย และเจ้าของกรอกได้
- "Confirm still valid" แสดงเฉพาะเจ้าของกลุ่ม
- 409 `ASSUMPTION_CHANGE_PENDING` / 403 `NOT_ASSUMPTION_OWNER` → toast + รีเฟรช

### 7.5 เทียบกับโค้ดปัจจุบัน
- `SettingsTab.tsx` (ฟอร์มพารามิเตอร์ local state: รับ/ปล่อยเครื่อง, buffer, จอดนอน, กะ, ทำ/หยุด, ลา, เทรนนิ่ง, includePlanning, สวิตช์กติกา, ตารางประเภทงาน, กะเสริม, กติกาพัก) → **แทนที่** ด้วยหน้า Assumptions
  - ทำ/หยุด → กลุ่ม 1 · ลาพักร้อน / ป่วย / เทรนนิ่ง → กลุ่ม 3 · includePlanning → ไม่ใช้ (นับ Current + Discussing ตาม §5.1 · สลับได้เฉพาะหน้าแนวโน้ม)
  - รับ/ปล่อยเครื่อง, buffer, เกณฑ์จอดนอน, ตารางประเภทงาน → เป็นของ **Manning standard** (`01` / `06`) ไม่ใช่สมมติฐานแผน
  - เวลาพักขั้นต่ำ, ห้ามกะดึกต่อกะเช้า, งานสูงสุดต่อวัน → เป็น **กฎ** (rule engine · `06`)
  - กะเสริม → ทางเลือกในแท็บสถานการณ์
- `Section`, `NumberField`, `Toggle` ใน `SettingsTab.tsx` reuse เป็น primitive ของฟอร์มได้ (ย้ายไป `components/` ของโมดูล)

---

## 8. สรุปการ map กับโค้ดปัจจุบัน

| ไฟล์ / ส่วนเดิม | การตัดสินใจ | ไปที่ |
|---|---|---|
| `roster/manpower/page.tsx` (redirect → planning) | **เก็บ** | |
| `roster/manpower-analysis/page.tsx` (redirect legacy) | **เก็บ** (ลิงก์เก่า) | |
| `roster/manpower/planning/page.tsx` (4 แท็บ: summary / settings / staff / flights · WeekNav) | **เขียนใหม่** เป็น 5 แท็บ (§0.1) · เอา WeekNav ออก (แผนเป็นรายเดือน) | |
| `planning/SummaryTab.tsx` (mock) | **แทนที่** | §1 |
| `planning/SettingsTab.tsx` | **แทนที่** (แยกค่าไป Assumptions / Manning / Rules) | §7.5 |
| แท็บ Staff / Flights ใน `page.tsx` | **ลบ** · ลิงก์ไป Certifying Staff / Mech Staff (`04`) และ Flight Roster (`01`) | |
| `roster/manpower/scheduling/page.tsx` | ไม่อยู่ในขอบเขตไฟล์นี้ (จัดตาราง · `02`) | |
| `lib/roster/manpower.ts` (+ test) | คำนวณย้ายไป server · ลบเมื่อ API พร้อม · ระหว่างนี้ใช้เป็น mock | API §12 |
| `lib/roster/useRosterData.ts` | ไม่ใช้ในโมดูลนี้ (สร้าง hook ใหม่ `useManpowerPlan`, `useManpowerTrend`, … เรียก API) — **สมมติฐาน** | |
| `components/RosterUi.tsx` | **Reuse** (`RosterHeader`, `StationSelect`, `StatTile`, `Pill`, `LoadingBlock`, `EmptyBlock`, `th`/`td`) | §0.4 |
| เมนู `MENU.MANPOWER_ANALYSIS` ใน `lib/menus.ts`, `route-permissions.ts` | **เปลี่ยน / เพิ่ม** menuCode ตาม §0.3 · อัปเดต sidebar children (Planning · Production Plan import) และ `PERMISSION_CHECKLIST.md` | |

---

## 9. คำถามจากมุม frontend (เพิ่มจาก API §16)

| # | คำถาม |
|---|---|
| F1 | แท็บแรกที่เปิดคืออะไร: ต้นแบบ 22B เรียก "แผนทุกสถานี" ว่าเป็นหน้าหลักของแท็บแผน แต่หน้า 21 (สรุป) เป็นแท็บแรก — **สมมติฐาน**: เปิด Summary ก่อน |
| F2 | หน้าแนวโน้มอยู่เป็นแท็บที่ 5 (ต้นแบบ 21b) หรืออยู่ในเมนูรายงาน |
| F3 | มือถือ: ตาราง 12 เดือน × หลายสถานีใช้งานจริงบนมือถือหรือไม่ (ข้อกำหนด §16 "ใช้ได้บนมือถือผ่านเบราว์เซอร์") — **สมมติฐาน**: แสดงได้แบบ scroll ในกรอบ แต่แก้ไขเฉพาะ desktop |
| F4 | ส่งออก Excel ทำฝั่ง server (API #45) หรือ client (`exceljs` แบบหน้าอื่นของ SAMS) — **สมมติฐาน**: server เพื่อให้ตัวเลขตรงกับระบบและบันทึก audit |
| F5 | ต้องมี real-time update (WebSocket) เมื่อการคำนวณเสร็จ หรือ poll พอ |
