# วิเคราะห์หน้าจอ · 04 บุคลากรและคุณสมบัติ (Certifying Staff · Mech Staff · ติดตามคุณสมบัติ)

**ฉบับ:** v0.1 · 6 Dec 2026 · สำหรับทีม frontend
**API:** `../api-spec/04-staff-and-qualifications.md` (อ้าง endpoint ด้วยเลข `#n` ตามตาราง §3 ของไฟล์นั้น)
**ต้นแบบ:** 13B, 14, 14a, 14b, 15, 4, 17B, 18, 35, 35a, 35b, 35c (+ MechQuestions: ตัดสินใช้แบบ B) · ไม่ใช้ CSOverview (แบบเก่า)
**ภาษา UI:** ข้อความบนหน้าจอเป็นภาษาอังกฤษตามข้อตกลงของ repo (ป้ายภาษาไทยในเอกสารนี้คือความหมาย ไม่ใช่ข้อความที่ต้องแสดง) · รองรับ TH/EN ผ่าน i18n ที่มีอยู่

---

## 1. โครงหน้าและเส้นทาง (route)

```
บุคลากร & คุณสมบัติ (sidebar group)
├─ Certifying Staff        /roster/certifying-staff            MENU.CERTIFYING_STAFF (มีอยู่)
│   ├─ ?tab=overview   13B ภาพรวม type rating   (ค่าเริ่มต้น · ใหม่)
│   ├─ ?tab=amel       14  AMEL matrix + drawer สรุปรายคน   (มีอยู่ → ขยาย)
│   ├─ ?tab=list       14a รายชื่อ + เลือกคอลัมน์ (ใหม่)
│   ├─ ?tab=customer   15  สิทธิ์ลูกค้า (Aircraft Licence) (มีอยู่ → ขยาย)
│   └─ ลิงก์ "Data issues ↗" → หน้า สถานะเชื่อมต่อข้อมูล (06) กรอง source=QA/HUMAN_OS
├─ Mech Staff              /roster/mech-staff                  MENU.MECH_STAFF (มีอยู่)
│   ├─ ?tab=skills     17B ทักษะพื้นฐาน + อบรมบังคับ (ค่าเริ่มต้น · ใหม่)
│   ├─ ?tab=amel       18  Mech ที่มี AMEL (มีอยู่ → ขยาย)
│   └─ ลิงก์ "Data issues ↗"
├─ ติดตามคุณสมบัติ           /roster/qualification-tracking      MENU.QUALIFICATION_TRACKING (ใหม่ · สมมติฐานชื่อ)
│   ├─ ?tab=expiring   35   ├─ ?tab=recency 35a   ├─ ?tab=training 35b   └─ ?tab=pending 35c
└─ (ไม่อยู่ใน sidebar) โปรไฟล์รายคน  /roster/staff/[staffId]     สิทธิ์ = CERTIFYING_STAFF หรือ MECH_STAFF (canView)
    ├─ ?tab=overview 14b  ├─ ?tab=qualifications (= 4 Registry)  ├─ ?tab=schedule  ├─ ?tab=hours  └─ ?tab=history

Aircraft Type Summary      /roster/aircraft-type-summary       MENU.AIRCRAFT_TYPE_SUMMARY (มีอยู่ · คงไว้ · ใช้ endpoint #2 เดียวกับ 13B)
```

**การตัดสินใจด้านโครงหน้า**
1. **หน้า 4 (Qualification Registry) รวมเป็นแท็บ "Qualifications" ของโปรไฟล์ 14b** เพราะต้นแบบหน้า 4 เป็นมุมมองรายคน (breadcrumb "Qualification Registry / ธนากร ส.") และใช้ข้อมูลชุดเดียวกับ 14b · ไม่สร้างเมนูแยก
2. **โปรไฟล์ใช้ route เดียวทั้ง CS และ Mech** (`/roster/staff/[staffId]`) · route guard ผ่านถ้ามี `canView` ของ `CERTIFYING_STAFF` **หรือ** `MECH_STAFF` · server ตรวจบทบาท × สถานีอีกชั้น (403 → หน้า "No access")
3. **แท็บเก็บใน query string** (`?tab=`) เพื่อแชร์ลิงก์และให้ ⓘ / การ์ดในหน้าอื่นลิงก์ตรงแท็บได้ · filter หลัก (station, basis) เก็บใน query string ด้วย
4. สมมติฐาน: เมนูใหม่ `QUALIFICATION_TRACKING` (UPPER_SNAKE, sortOrder ในกลุ่มร้อยเดียวกับ Certifying/Mech Staff) ต้องเพิ่มใน `lib/permission-codes.ts`, `lib/menus.ts`, `lib/route-permissions.ts`, แถว DB และ `documents/Technical/PERMISSION_CHECKLIST.md` · route `/roster/staff/[staffId]` เพิ่มใน `route-permissions.ts` แบบ `menuCodes: [CERTIFYING_STAFF, MECH_STAFF]` · รายการรวมอยู่ใน `../02-roster-changes.md`

---

## 2. Component ที่ใช้ร่วม

| Component | ใหม่/มีอยู่ | ใช้ที่ | หน้าที่ |
|---|---|---|---|
| `RosterHeader`, `StatTile`, `StationSelect`, `Pill`, `LoadingBlock`, `EmptyBlock` (`roster/components/RosterUi.tsx`) | มีอยู่ | ทุกหน้า | หัวหน้า การ์ด ตัวเลือกสถานี สถานะ |
| `SourceStamp` | ใหม่ | ทุกหน้า | "Data from QA · HR · Training · synced 17 Nov 06:00" · ส้มเมื่อ `isStale` (> 24 ชม.) · tooltip ต่อแหล่ง |
| `StationBasisToggle` | ใหม่ | 13B, 15, 17B | segmented: Home station / Actual today + date picker (ค่าเริ่มต้นวันนี้ LT) |
| `QualStatusCell` | ใหม่ (แทนสีใน `authMatrix.ts` `CRS_STATUS_META`) | 14, 15, 18, 17B | แสดง `QualCellStatus`: VALID (เขียว), EXPIRING (เหลือง + วันที่สั้น), EXPIRED (แดง "Exp"), PENDING (เทา "Pending"), NO_TYPE_RATING (ส้ม "!"), NONE (ว่าง) · มี legend ใช้ร่วม `QualLegend` |
| `CategoryBadge` | ใหม่ | 14, 18, 14b | B1 / B2 / B1+B2 / Cat A |
| `ComparisonBar` | ใหม่ | 13B, 15, 18 | แถบ actual เทียบเส้นดำขั้นต่ำ + ป้าย ENOUGH/TIGHT/SHORT (เขียว/เหลือง/แดง) + ข้อความ "8/4" |
| `LayeredAuthTable` | ใหม่ | 14 drawer, 14b, 4 | ตาราง ① องค์กร ② ลูกค้า ③ บุคคล (จาก `layers[]`) คอลัมน์: Layer, Item, Valid to, Status, Source |
| `StaffSummaryDrawer` | ใหม่ | 14, 15, 18, 17B, 35* | `Sheet` ขวา · เรียก #11 `view=SUMMARY` · ปุ่ม "Open full profile" |
| `ColumnPicker` | ใหม่ | 14a, 17B | popover checkbox + 🔒 สำหรับคอลัมน์ล็อก (`permitted:false` → disabled พร้อม tooltip) + "Save as my default" (#8) + "Reset" (#9) |
| `MaskedValue` | ใหม่ | ทุกที่ที่มี `maskedFields` | แสดง 🔒 + tooltip "Not available for your role" (แยกจาก "—" = ไม่มีข้อมูล) |
| `NotifyOwnerButton` + `NotifyOwnerDialog` | ใหม่ | 35*, 14b, 15, 18, 13B | dialog: ผู้รับ (owner role), topic, รายการ, ข้อความ, แนบผลกระทบ · เรียก #29 `dryRun` ก่อนแสดงตัวอย่าง แล้วส่งจริง · ถ้า `ALREADY_NOTIFIED` แสดง "Notified on …" + ปุ่ม "Notify again" (`force:true`) |
| `NoticeStateTag` | ใหม่ | 35* | "Notified 1 Dec" / ไม่มี |
| `CheckResultList` | ใหม่ (ใช้ร่วมกับ `01` assign) | 4, 14b | แสดง `CheckResult.items` กลุ่มตาม gate · ข้อความสร้างจาก `ruleCode + params` ผ่าน i18n |
| `InfoLink (ⓘ)` | ใหม่ (ร่วมทั้งระบบ) | ตัวเลขหลักทุกตัว | ลิงก์ไปหน้า คำศัพท์และวิธีนับ (37) |
| `AircraftEngineFilter` | มีอยู่ใน `CertifyingStaffView` (combination / manual) | 14, 15 | แยกออกเป็น component และเพิ่ม "Family group" multi-select |

**Hook / API layer (สมมติฐานโครงไฟล์):** ขยาย `lib/api/roster/certifyingStaff.ts`, `engineSummary.ts` (เพิ่ม field optional · ไม่ลบของเดิม) · เพิ่ม `lib/api/roster/staffProfile.ts`, `qualificationTracking.ts`, `qualificationNotices.ts`, `columnSets.ts`, `mechStaff.ts` · React Query key ขึ้นต้น `['roster', ...]` เหมือนเดิม · invalidate `['roster','qualification-notices']` และแถวที่เกี่ยวข้องหลังส่ง #29

---

## 3. หน้าจอรายหน้า

### 3.1 13B · Certifying Staff → Overview (ภาพรวม type rating)

**วัตถุประสงค์ / ผู้ใช้:** Planner, หัวหน้าสถานี, ผู้บริหาร ดูว่าสถานีมีคนทำแต่ละแบบเครื่องพอหรือไม่ แยก headcount (การ์ด) กับ capability (ตาราง) · QA/Training ดูจุดที่ต้องออกสิทธิ์/อบรม

**Layout**
1. `RosterHeader` "Certifying Staff" + `SourceStamp` (QA · HR · Training)
2. แถบเครื่องมือ: `StationSelect` (มี "All stations") · `StationBasisToggle` (Home / Actual today) · ปุ่ม "Export Excel" (ขวา)
3. แถบแท็บ: **Overview** · AMEL (45) · Customer authorization (71) · List · "Data issues ↗ (5)" (ตัวเลขจาก `tabCounts` ของ #1)
4. การ์ด headcount 4 ใบ (`StatTile`) — หัวข้อเล็ก "Headcount · BKK (each person counted once)":
   - CS home BKK = `headcount.home` · คำอธิบาย "includes rotated out"
   - At BKK today = `headcount.actual` · "rotated out {rotatedOut} · leave {onLeave}"
   - Fully qualified = `fullyQualified` · "of {fullyQualifiedOf} present"
   - Expiring ≤ 90 days = `expiring` · คลิก → `/roster/qualification-tracking?tab=expiring&stationCode=BKK`
5. ตาราง capability "People able to work this type · BKK · actual today" + หมายเหตุ "one person may count in several rows and in both B1 and B2 · Unique = B1 + B2 − Both · cards above count headcount" + ⓘ
   - กลุ่มแถวตาม `familyGroups` (A320 family / Boeing 737 / Widebody) · แถว = `family × engine` ("A319 · CFM56")
   - คอลัมน์: Type · Engine | B1 | B2 | Both | Unique ⓘ | Customer auth | Mech with AMEL | Expiring | Minimum (BKK) = `ComparisonBar` 3 ชุด (B1, B2, Unique)
   - คลิกตัวเลข B1/B2/Unique → แท็บ AMEL กรอง type×engine นั้น · คลิก Customer auth → แท็บ Customer กรอง · คลิก Mech with AMEL → `/roster/mech-staff?tab=amel`
   - หมายเหตุท้ายตาราง: "Numbers are for the selected station · black line = minimum from BKK customer manning standards"
6. แผงขวา (≥ lg) / ด้านล่าง (มือถือ):
   - **Action needed · BKK** — การ์ดจาก `actionItems[]` · ข้อความสร้างจาก `code + params` · `relatedStaff` เป็นลิงก์เปิด `StaffSummaryDrawer` · ถ้ามี `suggestedNotice` แสดงปุ่ม "Propose to QA" (`NotifyOwnerButton` topic `PROPOSE_COMPANY_AUTH`)
   - **BKK CS currently rotated** — รายการ `rotatedOut[]` (shortName · employeeNo → toStation · types · until / "no end date") + ลิงก์ "All rotations → Manpower › Deployment" (`05`)

**ข้อมูล / endpoint:** #1 (`stationCode`, `stationBasis`, `date`) + #2 (`includeComparison: true`, `position: "CS"`) เรียกขนานกัน · Export = #3
**Actions:** Export → #3 (ดาวน์โหลด blob ชื่อไฟล์จาก `Content-Disposition`) · Propose to QA → #29 · เปลี่ยน station/basis → refetch #1, #2
**สิทธิ์:** หน้าเห็นเมื่อมี `canView CERTIFYING_STAFF` · ปุ่ม Export เห็นเมื่อ `canExport` · ปุ่ม Propose เห็นเมื่อบทบาท PLN/SM/SL (`GET /roster/me`) · SM/SL: `StationSelect` ล็อกสถานีของตัวเอง ไม่มี "All stations" · EXE: ไม่มีชื่อคนในแผงขวา (ส่ง shortName แล้วตาม API) และไม่มีปุ่ม Propose
**States:** loading = skeleton การ์ด 4 ใบ + 6 แถว · empty (สถานีไม่มี CS) = `EmptyBlock` "No certifying staff at this station" · `minimum = null` → ช่อง Minimum แสดง "No minimum set" (เทา) · `isStale` → `SourceStamp` ส้ม + banner "QA data is older than 24h" · error 503 = banner + ปุ่ม Retry · 403 = หน้า no-access
**สมมติฐาน:** Overview เป็นแท็บแรก (ต้นแบบระบุ "หน้าหลัก") · ตัวเลข Data issues ไม่ใช่แท็บจริงแต่เป็นลิงก์ออก

### 3.2 14 · Certifying Staff → AMEL matrix + drawer สรุปรายคน

**วัตถุประสงค์ / ผู้ใช้:** Planner/QA/หัวหน้ากะ ดูว่าใครถือ type rating แบบไหน category อะไร หมดเมื่อไร
**Layout**
1. filter bar: Search (ชื่อ/รหัส/เลขใบอนุญาต) · Station (All) · Category (B1 + B2 / B1 / B2) · Family group (multi: A320, B737 …) · switch "Only staff with type rating" · `SourceStamp` "QA synced 06:00"
2. `QualLegend`: B1 valid · B1 ≤ 90 days · B1 expired · empty = none
3. ตาราง sticky 2 ชั้น (ของเดิม): หัวชั้น 1 = family group, ชั้น 2 = type + engine (2 บรรทัด) · **แถวสรุปใต้หัว** "Count (all)" = `B1 {b1Count} · B2 {b2Count}` ต่อคอลัมน์
4. คอลัมน์ตรึงซ้าย: Name · ID · Station (ใต้ชื่อแสดง `alerts[]` เป็นป้ายเล็ก เช่น "HF exp 28 Nov", "Duplicate source rows ×2" ลิงก์ไป Data issues) · Category (`CategoryBadge`)
5. cell = `QualStatusCell` แสดง `category` (B1 / B2 / B1+B2) + วันหมดเมื่อ EXPIRING/EXPIRED
6. Pagination ของเดิม (page / pageSize)
7. **คลิกแถว → `StaffSummaryDrawer`** (#11 `view=SUMMARY`): หัว (initials, ชื่อ, ID · position/jobTitle · home station · employment type) · สถานะรวม ("CS fully qualified" / "Restricted") + ป้ายใกล้หมด · Licence (QA): number, category, valid to · Type rating & engines (ชิปเครื่องยนต์, since, differences) · Authorization: company CRS, engine run-up, customer ต่อสาย (มี/ไม่มี) · Mandatory training & recency (recency "19 / 24 months ✓" + ป้าย "estimated") · ท้าย: "QA confirmed 12 Nov · HR confirmed station 1 Nov · read-only in roster" · ปุ่ม "Open full profile" → `/roster/staff/{id}`

**ข้อมูล / endpoint:** ตาราง #4 · drawer #11 `view=SUMMARY` · คอลัมน์แบบเครื่องมาจาก response (`columns.groups`) ไม่ hardcode
**Actions:** คลิกแถว → drawer · Open full profile → route · เปลี่ยน filter → #4 (debounce 400ms ของเดิม)
**สิทธิ์:** เลขใบอนุญาตใน drawer ถ้า `maskedFields` มี → `MaskedValue` · EXE ไม่เห็นแท็บนี้ (★ API §9 Q8)
**States:** loading/empty/error ของเดิม · ไม่มี type rating ตาม filter → "No staff match these filters" · drawer 403 → ข้อความ "You can only view staff in your station"
**Mapping ของเดิม:** ใช้ตาราง AMEL ใน `CertifyingStaffView.tsx` ต่อ · **ลบ** `amelMatrix.ts` (`AMEL_GROUPS` hardcode) และ `mockData.ts` ออกจาก path จริง · ไม่ใช้ `useRosterStaff()` ในหน้านี้อีก (ดู §4)

### 3.3 14a · Certifying Staff → List (เลือกคอลัมน์)

**วัตถุประสงค์ / ผู้ใช้:** ค้นหาเลขใบอนุญาตเร็ว ๆ / ทำรายชื่อส่งต่อ · Planner, QA, HR
**Layout:** filter bar: Station · search "Filter in table" (placeholder "ID, name or licence no. — dashes and dots optional") · `ColumnPicker` ("Columns ▾") · ข้อความผล "Filter "66B1" · 5 of 71 staff" (`total` / `totalAll`) · ตาราง: คอลัมน์ตาม `responseData.columns` เรียงตามที่เลือก · ไฮไลต์ส่วนที่ตรง (`matchedOn`) · ชื่อคลิกได้ → drawer · คอลัมน์ `samsAuthNo` ค่า PENDING แสดง "Awaiting QA"
**ColumnPicker:** รายการจาก #7 `available` แบ่ง 2 กลุ่ม (HR · QA) · ป้ายแหล่งข้อมูลต่อคอลัมน์ · 🔒 สำหรับ `restricted` · ปุ่ม "Save as my default" (#8 พร้อม `rowVersion`) · "Reset" (#9) · เปลี่ยนคอลัมน์ = refetch #6 ทันที (ไม่ต้องบันทึก)
**ข้อมูล / endpoint:** #7 (ตอนเปิดหน้า) → #6 (`columns` = selected)
**สิทธิ์:** คอลัมน์ล็อกที่ไม่มีสิทธิ์ disabled ใน picker · ถ้า API คืน `maskedColumns` (สิทธิ์เปลี่ยน) หัวคอลัมน์แสดง 🔒 และ cell ว่าง
**States:** 409 `VERSION_CONFLICT` ตอนบันทึก → toast "Your column set changed in another tab — reloaded" แล้ว refetch #7 · ไม่มีผล → "No staff match "{q}""
**สมมติฐาน:** ไม่มี export ในต้นแบบ 14a · ใช้ `canExport` ได้ภายหลังโดยเพิ่ม endpoint export ของ #6

### 3.4 14b · โปรไฟล์รายคน `/roster/staff/[staffId]`

**วัตถุประสงค์ / ผู้ใช้:** ดูทุกอย่างของคนเดียว: สิทธิ์ 3 ชั้นพร้อมที่มา, ตาราง, ชั่วโมงรวม/สุทธิ, ประวัติ · Planner, หัวหน้าสถานี/กะ, QA, HR · ช่างดูของตัวเอง (ผ่านหน้าเว็บงานของฉัน `03`)
**Layout**
1. ลิงก์กลับ "‹ Back to Certifying Staff list" (หรือ Mech Staff ตาม `position` / referrer)
2. **Header:** avatar initials · ชื่อ (`displayName`) · `employeeNo · Certifying Staff · B1 · Home BKK · Team A · Since Mar 2019` · ป้าย `alerts[]`: แดง "No CRS from 18 Dec · HF expired" · ฟ้า "Transfer to HKT · 1 Mar 2027 · pending approval" · ปุ่มขวา: "Audit history" (ถ้า `allowedActions` มี `VIEW_AUDIT` → หน้า Audit `06` กรอง entity) · "Notify Training to enrol in HF" (`NotifyOwnerButton` ที่ prefill จาก alert ที่มี `qualificationId`)
3. **Tabs:** Overview · Qualifications · Schedule · Hours & fairness · History
4. **Overview** (2 คอลัมน์บน desktop, 1 คอลัมน์บนมือถือ):
   - Licences & approval numbers (🔒) — AMEL, EASA, FAA, SAMS + valid to · `SourceStamp` QA
   - Authorizations used for rostering — `LayeredAuthTable` (① Org, ② Customer, ③ Person; สถานะ VALID/EXPIRING/EXPIRED/NONE; recency แสดง "7 / 24 months" + ป้าย estimated)
   - Awaiting owner confirmation (n) — จาก `pendingConfirmations` · แต่ละรายการมี owner, origin, waiting days, ผลระหว่างรอ + `NotifyOwnerButton` เล็ก
   - Transfer plan BKK → HKT — สถานะ + checklist `readiness[]` (✓ / รอ / ต้องทำ) + ข้อความผลเมื่อ HR ออกคำสั่ง (`onEffect`) · ลิงก์ไป Manpower (`05`)
   - Schedule 14 days (ย่อ) + Flights today (ย่อ) — จาก #12
   - Hours & fairness (ย่อ) — จาก #13 (ซ่อนทั้งการ์ดถ้าไม่มีสิทธิ์)
   - Recent history (3 รายการ) — จาก #14
   - Footer: "Data from HR (staff, leave) · QA (licences, authorizations) · Training (courses) · roster (schedule, hours)"
5. **Qualifications** = หน้า 4 (ดู §3.6)
6. **Schedule:** แถบ 14 วัน (ช่อง = shift code · กรอบแดง = `canCertify:false` "Can work, cannot sign CRS") · สรุป pattern ("Team A · 2 D · 2 N · 4 off") · "View full month" → ตารางเดือนของ `02` กรองคนนี้ · ตารางเที่ยวบินของวันที่เลือก (time LT, flight, reg, type, role, level)
7. **Hours & fairness:** การ์ด: This month duty / net ("98 / 90 h · actual to 17 Dec · plan 96 · 1 h break/day deducted") · Max in 7 days duty / net เทียบ limit 72 / 48 (`ComparisonBar` แบบเพดาน) · OT 6 months (+ เดือนสูงสุด) · Night shifts vs station avg · Public holidays worked · Annual leave left (HR) · แปลงนาที → ชั่วโมงที่ frontend · เลือกเดือนได้
8. **History:** ตาราง timeline จาก #14 (paging) · แถวที่มี `auditId` ลิงก์ไป Audit (ถ้ามีสิทธิ์)

**ข้อมูล / endpoint:** เปิดหน้า: #10 (ฝัง summary คุณสมบัติ) · แท็บ: Qualifications #11 (`include=history`) + #19 · Schedule #12 · Hours #13 · History #14 · notice state #30 (`staffId`) · lazy-load ต่อแท็บ (ลด audit ที่ไม่จำเป็น — เปิดแท็บ Hours จึงเรียก #13 และบันทึก audit ตอนนั้น)
**Actions:** Notify owner → #29 · Audit history → route `06` · View full month → route `02`
**สิทธิ์:** ปุ่มและแท็บแสดงตาม `allowedActions` (ไม่เดาเองจากบทบาท) · Hours tab ซ่อนเมื่อไม่มี `VIEW_HOURS` · `maskedFields` → `MaskedValue` · TEC เข้าได้เฉพาะ `staffId` ตัวเอง (ปกติเข้าทางหน้าเว็บงานของฉัน)
**States:** 404 → "Staff not found" · 403 → "You can only view staff in your station" · แหล่ง stale → `SourceStamp` ส้มในการ์ดนั้น · ไม่มีแผนย้าย → ซ่อนการ์ด · banner แจ้งผู้ใช้ "Viewing personal data is logged" (เล็ก ใต้ header) สมมติฐาน
**สมมติฐาน:** ปุ่ม "Notify Training to enrol in HF" สร้างจาก alert แรกที่มี `qualificationId` และ `renewal.status = NOT_REGISTERED`

### 3.5 15 · Certifying Staff → Customer authorization (Aircraft Licence)

**วัตถุประสงค์ / ผู้ใช้:** ดูว่าใครมีสิทธิ์ของสายการบินลูกค้าแบบไหน ครบขั้นต่ำตามสัญญาหรือไม่ · Planner, QA, Commercial (เฉพาะตัวเลข)
**Layout**
1. แถวการ์ดสายการบิน (#15): "ABL · Air Busan — 8 staff · min 4 — 2 expiring in 90 d · 2 pending" · สีตาม `comparison` · การ์ดสุดท้าย "+15 other airlines — See all" (เปิด list ทั้งหมด) · คลิกการ์ด = เลือกสายการบินเป็น filter + เปิด drawer
2. filter bar: Search · Station · Airlines ("4 of 19" multi) · Position (ACS/SE/MM/ACI) · switch "Only staff with ≥ 1 airline" · `SourceStamp`
3. `QualLegend`: ✓ valid · ✓ ≤ 90 d · Exp · ! no type rating
4. ตาราง 3 ชั้น (ของเดิม): airline → type → engine · แถว "Authorized (people)" ใต้หัว (`authorizedCount`) · คอลัมน์ตรึง: Name · ID · Category | Position (ย่อ + tooltip ชื่อเต็มจาก `positionLegend`) · cell = `QualStatusCell` (`statusCode`) · หัวสายการบินมีปุ่ม ▸ เปิด drawer
5. **Airline drawer** (#17): หัว (code, name, scope, station, contract end) · headline (เช่น "A321 tight: 4 / min 4", "2 awaiting ABL approval") · "Against contract minimum" (`ComparisonBar` ต่อแบบ) · "ABL requirements" (prerequisites, training, assessment, renewal) · "Follow up" (รายการ `followUps` → คลิกชื่อเปิด `StaffSummaryDrawer` · มี `NotifyOwnerButton` ต่อรายการ) · footer "Data from QA · ABL Quality last confirmed 5 Nov 2026" · ปุ่ม "Export list for customer" (#18)

**ข้อมูล / endpoint:** #15 (การ์ด) · #16 (ตาราง) · #17 (drawer) · #18 (export)
**สิทธิ์:** COM/EXE: เห็นการ์ดและ drawer แบบตัวเลข (ไม่มี `followUps`, ไม่เห็นตาราง — แสดงข้อความ "Staff names are not available for your role") · Export เห็นเมื่อ PLN/QA + `canExport` · SM/SL ล็อกสถานี
**States:** `minimum = null` → "No contract minimum" · `NO_TYPE_RATING` cell คลิกได้ → ลิงก์ Data issues · error/empty ของเดิม
**Mapping ของเดิม:** ตาราง Aircraft Licence ใน `CertifyingStaffView.tsx` ใช้ต่อ · เปลี่ยนสีจาก `status` string → `statusCode` · **ลบ** การใช้ `AIRLINE_TYPES` / `MOCK_AIRLINES` จาก `mockData.ts` ใน `authMatrix.ts` (คอลัมน์ต้องมาจาก API)

### 3.6 4 · Qualification Registry (แท็บ Qualifications ในโปรไฟล์)

**วัตถุประสงค์ / ผู้ใช้:** ดูคุณสมบัติทั้งหมดของคนพร้อมหลักฐานและประวัติ และ "ตรวจสิทธิ์ ณ เวลาที่กำหนด" · QA, Planner, หัวหน้ากะ
**Layout**
1. แถบหัว (ทั้งระบบ): "Awaiting Quality confirmation: 7" (→ `/roster/qualification-tracking?tab=pending`) · "Excel import: 612 / 640" (→ หน้าสถานะเชื่อมต่อข้อมูล `06`) — จาก #24 `registry`
2. การ์ดคนย่อ: ชื่อ, ID, "Licensed Engineer · Home BKK · Permanent", licence no. (🔒), "Current CRS scope: B737 · customer XC", "Status: 1 expiring"
3. แท็บย่อย: **All qualifications** · **History**
   - All: ตาราง คอลัมน์ Layer | Qualification | Scope (type/engine/airline/station) | Valid to | Status | Confirmed by · evidence (`source`, `sourceRef`, `syncedAt`) · จัดกลุ่มตาม `layers[]` + ใบอนุญาต + type ratings · แถว pending แสดงสถานะ PENDING พร้อมเจ้าของ
   - History: ตารางจาก `history[]` (changedAt, item, field, old → new, source)
4. ปุ่มแทน "+ Add / renew": **"Ask owner to add / renew"** (`NotifyOwnerButton` topic `REQUEST_ADD_OR_RENEW`) + ลิงก์ "Open in QA" / "Open in Training" (จาก `ownerLinks` · แสดงเฉพาะผู้มีสิทธิ์เมนูปลายทาง)
5. แผง **Check authorization at a given time**: ฟอร์ม Aircraft (type + engine) · Station · Airline (optional) · Date-time (LT ของสถานี แปลงเป็น UTC ก่อนส่ง) · Role (B1/B2/Mech) · ปุ่ม "Check" → `CheckResultList` แสดง 1 Organization approval / 2 Customer authorization / 3 Person + training (เรียงตาม layer ①②③ — ไม่ใช่เลข gate) แต่ละชั้น Pass/Fail + เหตุผล · สรุป "Result: cannot sign CRS · Human Factors recurrent expired"
6. การ์ด **Recency (24 months)**: ต่อ type "B737-800 14 / 24 months — meets threshold (line = 6 months)" · "B737 MAX 0 / 24 — no type rating, not counted" · ป้าย "estimated from roster assignments · MRO not connected"

**ข้อมูล / endpoint:** #11 (`include=history`) · #19 (`context` + `staffIds:[id]`) · #24 (ตัวเลขหัว) · #29
**สิทธิ์:** ไม่มีปุ่มแก้สำหรับใครเลย (รวม QA) — QA แก้ที่หน้า QA · ปุ่ม Check เห็นเมื่อ PLN/SM/SL/QA
**States:** ผลตรวจ `SOURCE_STALE` → แสดงคำเตือนส้มในผล · context ไม่ครบ → ปุ่ม Check disabled
**สมมติฐาน:** ต้นแบบ "ชั้น 1/2/3" ใช้เลข layer (①②③) ไม่ใช่เลขด่าน 3/5/4 · frontend map จาก `layer`

### 3.7 17B · Mech Staff → Skills & training (แบบ B · ค่าเริ่มต้น)

**วัตถุประสงค์ / ผู้ใช้:** ดูความพร้อมของ Mech: ทักษะพื้นฐาน + อบรมบังคับ + familiarization ต่อแบบเครื่อง และ Mech ต่อกะเทียบ manning · Planner, หัวหน้าสถานี/กะ
**Layout**
1. `RosterHeader` "Mech Staff" + subtitle "Skills, training and licences · all Mech can tow and marshal" + `SourceStamp` (QA · Human OS · Training)
2. Station · แท็บ: **Skills & training (55)** · AMEL holders (9) · Data issues ↗
3. แถบ **Mech per shift vs manning · BKK · this week** (#22): "Shift D: 9 available · peak concurrent 7 — OK" · "Shift N: 6 · peak 7 (Towing 2 + Full CRS 5 · 20:00–23:00) — short 1" · หมายเหตุ "Gaps can use CS as last resort · hourly view in Manpower › Summary" (ลิงก์ `05`)
4. การ์ด 5 ใบ (#21): All MECH 55 ("no station 5") · Ready 44 · In OJT 6 ("pair with mentor") · Expiring ≤ 90 d 8 · With AMEL 9 ("3 ready as CS")
5. filter: Search · Position (LM004/5/6) · ชิป quick filter: With AMEL 9 · OJT 6 · Expiring 8 · `ColumnPicker` (screenKey `MECH_SKILLS`: ซ่อน/แสดงคอลัมน์แบบเครื่อง)
6. ตาราง: กลุ่มหัว "Aircraft type (familiarization)" | "Basic" | "Mandatory training" · คอลัมน์ Name·ID (ป้าย tags: "CS + Mech", "OJT · mentor X", "No station (HR)", "Rotated from HKT") · Position · AMEL (`B1.1 · A320 fam` + ป้าย promotion "Ready as CS"/"Renew HF first"/"Awaiting assessment"/"No type rating") · A320 · B737 · A350 · B787 (`QualStatusCell`) · Basic skills ("✓ Complete" / "Missing Wheel/Brake" / "OJT 3/5 tasks") · HF · FTS · EWIS (รายการที่หมดเร็วที่สุด: "✓", "✓ FTS Jan", "Exp HF Oct")
7. แถวสรุปใต้หัว "Capable (BKK) · capability count": AMEL 9 · 31 · 18 · 6 · 4 · Complete 47 · Complete 46
8. หมายเหตุท้าย (ข้อตกลงกับ QA): basic skills = ทุกคนต้องผ่าน แสดงเฉพาะที่ขาด · ไม่แสดงสิทธิ์งานเฉพาะและบัตรผ่าน (ดูในโปรไฟล์) · AMEL ของ Mech เซ็น CRS ไม่ได้จนกว่า QA ออก company auth

**ข้อมูล / endpoint:** #21, #22, #20, #7/#8/#9
**Actions:** คลิกแถว → `StaffSummaryDrawer` → โปรไฟล์ · ชิป → filter #20 · คลิก "With AMEL" การ์ด → แท็บ AMEL
**สิทธิ์:** `canView MECH_STAFF` · แถบ shift coverage เห็นเฉพาะ PLN/SM/SL (EXE/HR/TRN ซ่อน) · SM/SL ล็อกสถานี
**States:** ยังไม่มีตาราง publish ของสัปดาห์ → แถบ coverage แสดง "No published roster for this week" · `basicSkills` ไม่มีข้อมูลจากแหล่ง (★ API Q6) → คอลัมน์แสดง "No data" เทา + tooltip
**Mapping ของเดิม:** หน้า `mech-staff/page.tsx` ตอนนี้ render `CertifyingStaffView variant="mech"` (AMEL อย่างเดียว) → เปลี่ยนเป็น `MechStaffView` ที่มี 2 แท็บ · แท็บ AMEL ใช้ส่วน AMEL ของ `CertifyingStaffView` ต่อ (แยก component `AmelMatrixTable` ใช้ร่วม)

### 3.8 18 · Mech Staff → AMEL holders

**วัตถุประสงค์ / ผู้ใช้:** ดู Mech ที่มี AMEL ซึ่งยังเซ็น CRS ไม่ได้ และเสนอ QA ตามจุดที่ขาด · Planner, หัวหน้าสถานี, QA
**Layout**
1. คำอธิบายบน: "Counted as Mech in roster until QA issues company authorization · type columns count capability · 9 unique = B1.1 6 · B2 2 · Cat A 1" (ตัวเลขจาก `statusCounts`/response)
2. ตาราง (`AmelMatrixTable` ร่วมกับ 14): Name·ID·Position · Category · Status (`promotionStatus` ป้าย) · คอลัมน์ type×engine · cell "B1 not authorized" (`authorized:false`, สีฟ้าอ่อน) · แถวสรุป "Mech with type rating" ต่อคอลัมน์
3. แผงขวา (#23):
   - **Ready to step up where CS is short** — ต่อ gap: "A320neo · PW1100G — CS short 1 (2/3)" + รายชื่อ + สิ่งที่ขาด ("only company auth missing", "renew Human Factors first")
   - ปุ่ม **"Send list to QA for review"** + คำอธิบาย "Issuing company authorization is QA's decision · this only sends a proposal" → `NotifyOwnerDialog` prefill topic `PROPOSE_COMPANY_AUTH`, targets = candidates ที่ `READY_FOR_CS` (แก้ไขรายการได้)
   - **Status of this group** — นับตาม `statusCounts`

**ข้อมูล / endpoint:** #5 (`promotionStatus` filter ได้) · #23 · #29
**สิทธิ์:** ปุ่มส่ง QA เห็นเมื่อ PLN/SM · QA เห็นแผงแต่ไม่มีปุ่ม (เป็นผู้รับ)
**States:** ไม่มี gap → "No CS gaps at this station" · ส่งแล้ว → `NoticeStateTag` "Sent to QA on …" บนแผง

### 3.9 35 · ติดตามคุณสมบัติ → Expiring (ค่าเริ่มต้น)

**ผู้ใช้:** Planner, หัวหน้าสถานี (ดูผลกระทบ + แจ้งเจ้าของ) · QA/Training/HR (ดูว่ามีอะไรถูกขอ)
**Layout ร่วมของ 4 แท็บ (35–35c)**
- หัว: "Qualification tracking" + subtitle "Data from QA · Training · HR (read-only) · roster shows impact and notifies data owners" + `SourceStamp`
- filter: Station (All) · Position (CS + Mech / CS / Mech)
- แท็บพร้อม badge จาก #24: Expiring 8 · Recency 5 · Training plan 9 · Pending 7
**Layout แท็บ Expiring**
1. การ์ด 4 ใบ: Expired 2 ("not renewed") · Within 30 days 2 ("1 affects roster") · 31–90 days 4 ("1 enrolled") · Shifts after expiry 6 ("system already stopped using that authorization")
2. ตารางกลุ่มตาม bucket (หัวกลุ่ม "Expired · 2 items" …) คอลัมน์: Name · station | Authorization / training | Expires | Owner | Renewal | Roster impact | Action
   - Renewal ป้าย: Not enrolled / Enrolled {date} / Submitted / Not renewing / Awaiting assessment
   - Roster impact ข้อความจาก `rosterImpact.code + params` ("6 CS B737 shifts", "Not counted as ABL CS", "MAS below SLA", "LEAP-1A BKK tight") · คลิก → ตาราง/เที่ยวบินที่กระทบ (`01`/`02` กรองคนและวัน)
   - Action: `NotifyOwnerButton` ("Notify QA" / "Notify Training" / "Notify HR" ตาม `suggestedNotice`) หรือ "—" · `NoticeStateTag`
3. footnote: "Alerts follow thresholds in Assumptions › Alert thresholds · same list appears in the qualification report"
**ข้อมูล / endpoint:** #24, #25, #29, #30 · **สิทธิ์:** ปุ่มแจ้งเฉพาะ PLN/SM/SL · ไม่มีปุ่มแก้วันหมดอายุ
**States:** ว่าง → "Nothing expiring in the next 90 days" · แจ้งสำเร็จ → toast "Sent to Training" + แถวแสดง "Notified just now" · `ALREADY_NOTIFIED` → dialog แสดงวันที่ + "Notify again"

### 3.10 35a · Recency

**Layout**
1. banner ฟ้า (ถาวรจนเชื่อม MRO · จาก `recencyCards.mroConnected=false`): "MRO not connected · recency is estimated from flight assignments in roster · will use real sign-off history once connected"
2. การ์ด: Near lapse 5 ("within 3 months") · Lapsed 0 · Riskiest type B787 ("few people use it") · Sent to auto-roster 3 ("weighted to get work")
3. ตาราง: Name · station | Type | Last worked | Months / 24 (`ComparisonBar` เส้น threshold) | Status (Near lapse / Watch) | System suggestion (ข้อความจาก `suggestion`) | Action
   - Action: "Send to auto-roster" (#31) / "Sent · until 31 Jan" + "Remove" (#32) · `NotifyOwnerButton` (QA) เป็นทางเลือก
4. footnote: "Recency requirements are set by QA · values from Assumptions › Alert thresholds"
**ข้อมูล / endpoint:** #24, #26, #31, #32 · **สิทธิ์:** ปุ่ม auto-roster เฉพาะ PLN (SM◐ สมมติฐาน) · QA ดูอย่างเดียว
**States:** `historyStartsAt` ใหม่กว่า window → ป้าย "Partial history since Mar 2026" ต่อแถว · 409 boost ซ้ำ → แสดง boost เดิม

### 3.11 35b · Training plan

**Layout**
1. การ์ด: Sessions Jan–Jun 2027: 9 ("from Training") · Staff out of shift: 214 person-days ("already in manpower plan") · Clash with peak / leave blackout: 2 ("system suggests other sessions") · Not registered: 3 ("authorization expires before next session")
2. ตัวเลือกช่วงวันที่ (ค่าเริ่มต้น 6 เดือนข้างหน้า)
3. ตาราง: Course (ป้าย kind: recurrent/type/customer) | Session (วันที่ / "Feb · 3 weeks") | Attendees (จำนวน · คลิกดูรายชื่อ popover) | Clashes with (ป้ายแดง/ส้ม: "Songkran leave blackout", "New Year leave blackout" หรือ "No clash") | System suggestion ("Move to 22–23 Apr ABL session", "Auth from QA ~2 weeks after", "Register by Jul") | Action (`NotifyOwnerButton` topic `TRAINING_SESSION_CLASH` เมื่อมี clash)
4. รายการ "Not registered" (เมื่อ `includeUnregistered`) เป็นตารางย่อยใต้หลัก · Action: "Book training" → flow จองอบรมของ `02` (สมมติฐาน) หรือ Notify Training
5. footnote: "People in training are deducted from manpower and the roster for the actual dates · blackout periods from Holidays & leave blackout"
**ข้อมูล / endpoint:** #24, #27, #29 · **สิทธิ์:** PLN, SM◐, TRN, HR ดู · ปุ่มแจ้งเฉพาะ PLN/SM · TRN ไม่มีปุ่ม (เป็นเจ้าของ แก้ใน LMS)

### 3.12 35c · Pending confirmation

**Layout**
1. การ์ด: Awaiting owner 7 ("system does not count these yet") · Waiting > 14 days 2 · From Excel import 5 ("migration period") · From LMS 2
2. ตาราง: Name · station (ไม่มีชื่อ → "0010 · no name") | Item | Origin (Excel import / LMS / QA) | Waiting for (owner) | Waiting (days · แดงเมื่อ > 14) | Effect while pending (ข้อความจาก `effectWhilePending`) | Action ("Remind HR/Training/QA" = `NotifyOwnerButton` topic `PENDING_CONFIRMATION`)
3. footnote: "Same list as Data connection status · once the owner confirms, the system counts it right after the next sync"
4. เลือกหลายแถว + "Remind selected" (ส่ง #29 ครั้งเดียวต่อ owner role · สมมติฐาน)
**ข้อมูล / endpoint:** #24, #28, #29, #30 · **สิทธิ์:** roster ยืนยันแทนไม่ได้ (ไม่มีปุ่ม Confirm สำหรับใครเลย) · ปุ่ม Remind เฉพาะ PLN/SM

---

## 4. การจับคู่กับหน้าปัจจุบัน (keep / extend / replace)

| หน้า/ไฟล์ปัจจุบัน | สิ่งที่มีตอนนี้ | Keep | Extend | Replace / ลบ |
|---|---|---|---|---|
| `roster/certifying-staff/page.tsx` → `CertifyingStaffView variant="certifying"` | การ์ด 4 ใบ (`validCs`, `licenceHolders`, `rotateTransfer`, `noStation`) จาก `/roster/certifying-staff-summary` · แท็บ AMEL (`/roster/certifying-staff/amel`) และ Aircraft Licence (`/roster/certifying-staff/aircraft-licence`) · ตัวกรอง combination/manual จาก master aircraft-engine · paging | ตาราง sticky หลายชั้น, ตัวกรอง aircraft-engine, debounce, paging, `RosterUi` | เพิ่มแท็บ Overview (ค่าเริ่มต้น) และ List · การ์ดเปลี่ยนเป็น headcount ของ 13B (field ใหม่ของ #1) · cell ใช้ `category`/`status`/`statusCode` · drawer สรุปรายคน · การ์ดสายการบิน + drawer · tab ใน query string | การ์ด "Valid CS / Licence holders / Rotate / No station" แบบเดิม → การ์ด 13B · `useRosterStaff()` (ดึง QA staff ≤ 20 หน้า + monitoring-crs ≤ 50 หน้าฝั่ง browser) → ไม่ใช้ในหน้านี้ · `amelMatrix.ts` (`AMEL_GROUPS` hardcode), `mockData.ts` และการใช้ `AIRLINE_TYPES` ใน `authMatrix.ts` → ลบจาก path จริง (คอลัมน์มาจาก API) · `CRS_STATUS_META` → `QualStatusCell` |
| `CertifyingStaffView.tsx` (1,708 บรรทัด, ทั้ง 2 variant) | component เดียวทำทุกอย่าง | logic ตาราง | — | แยกเป็น `CertifyingStaffView` (แท็บ) + `AmelMatrixTable` (ใช้ร่วม 14/18) + `CustomerAuthMatrixTable` + `TypeRatingOverview` + `StaffListTable` · ลดขนาดไฟล์และให้ Mech ใช้ AMEL table ร่วม |
| `roster/mech-staff/page.tsx` → `CertifyingStaffView variant="mech"` | AMEL matrix ของ Mech (`/roster/mech-staff/amel`) + การ์ด `/roster/mech-staff-summary` | AMEL matrix (กลายเป็นแท็บ 18) | การ์ด → 5 ใบของ 17B (#21) · คอลัมน์ Status (`promotionStatus`) · แผงพร้อมเป็น CS (#23) | หน้าแรกเปลี่ยนเป็นแท็บ Skills & training (17B · #20, #22) |
| `roster/aircraft-type-summary/page.tsx` | KPI 5 ตัว + ตาราง family → engine (licensed vs valid CS, status badge, combinations drawer) จาก `POST /roster/engine-summary` | ทั้งหน้า (ใช้ field เดิมของ #2) | (ทางเลือก) แสดงคอลัมน์ `capability.b1/b2/unique` เพิ่ม | ★ อาจรวมเข้า 13B แล้วเลิกเมนู `AIRCRAFT_TYPE_SUMMARY` (API Q15) · ระหว่างนี้คงไว้ ไม่ทำงานซ้ำเพราะ endpoint เดียวกัน |
| `lib/api/roster/certifyingStaff.ts`, `engineSummary.ts` | types + fetchers + hooks | ทั้งหมด | เพิ่ม field optional และ request param ใหม่ (additive) | — |
| `lib/roster/useRosterData.ts` `useRosterStaff()` | ใช้ใน certifying-staff และ manpower/scheduling, manpower/planning | ใน manpower (จนกว่า `05` ย้าย) | — | เลิกใช้ในหน้าของไฟล์นี้ |
| หน้า QA (`/authorization/*`) | ที่แก้ข้อมูลจริงของ QA | ทั้งหมด | — | หน้า roster ลิงก์ออกไปเท่านั้น (`ownerLinks`) |

---

## 5. Permission behaviour (สรุป)

| กลไก | ทำอะไร |
|---|---|
| เมนู SAMS (`canView/canExport`) | route guard ด้วย `lib/route-permissions.ts` · ปุ่ม Export ตาม `canExport` · ไม่มี `canCreate/canEdit/canDelete` ที่ใช้ในหน้าเหล่านี้ (อ่านอย่างเดียว) ยกเว้นชุดคอลัมน์ส่วนตัวและ recency boost (ใช้ `canEdit` ของ `QUALIFICATION_TRACKING` · สมมติฐาน) |
| บทบาท × สถานี (`GET /roster/me`, `06`) | `StationSelect` จำกัดสถานี · ซ่อนปุ่ม Notify/Propose/Boost ตามบทบาท · โปรไฟล์ใช้ `allowedActions` ที่ server ส่งมา |
| PDPA | `maskedFields`/`maskedColumns` → `MaskedValue` (🔒) · `displayName` ตาม server · ไม่ cache ข้อมูลส่วนบุคคลใน `localStorage` · React Query `gcTime` สั้น (สมมติฐาน 5 นาที) สำหรับ #10, #11, #13 |
| Server ตรวจซ้ำเสมอ | ถ้าได้ 403 ตอนกดปุ่ม (สิทธิ์เปลี่ยน) → toast "You no longer have permission" + refetch `/roster/me` |

---

## 6. State ร่วมทุกหน้า

| State | การแสดงผล |
|---|---|
| Loading ครั้งแรก | skeleton ตามรูปตาราง/การ์ด (ไม่ใช่ spinner เต็มหน้า) |
| เปลี่ยน filter | คงข้อมูลเดิม (`placeholderData: keepPreviousData` เหมือนของเดิม) + แถบ progress บาง |
| Empty | `EmptyBlock` ข้อความตามบริบท + ปุ่มล้าง filter |
| Source stale (> 24 ชม.) | `SourceStamp` ส้ม + tooltip เวลาซิงก์ |
| 503 `UPSTREAM_UNAVAILABLE` | banner แดง "QA data unavailable — showing last synced data" ถ้ามีข้อมูล · ไม่มีข้อมูล → error block + Retry |
| 409 `READ_ONLY_SOURCE` | ไม่ควรเกิด (ไม่มีปุ่มแก้) · ถ้าเกิด → toast "This data is owned by {owner} — use Notify owner" |
| มือถือ | ตาราง matrix เลื่อนแนวนอนในกรอบ (คอลัมน์ชื่อตรึง) · การ์ด 2 คอลัมน์ · แผงขวาย้ายลงล่าง · drawer เต็มจอ |

---

## 7. สมมติฐานและคำถามสำหรับฝั่ง UI

- สมมติฐาน: Overview เป็นแท็บแรกของ Certifying Staff และ Skills & training เป็นแท็บแรกของ Mech Staff
- สมมติฐาน: โปรไฟล์อยู่ที่ `/roster/staff/[staffId]` ใช้ร่วม CS/Mech และหน้า 4 เป็นแท็บในโปรไฟล์
- สมมติฐาน: เมนูใหม่ชื่อ `QUALIFICATION_TRACKING` · badge ใน sidebar ("4") ต้องตกลงความหมาย (API Q16)
- สมมติฐาน: "Remind selected" (35c) และ "Send list to QA" (18) ส่ง notice ครั้งเดียวหลาย target
- สมมติฐาน: แสดงข้อความเตือนเล็ก "Viewing personal data is logged" ในโปรไฟล์ (รอ PDPA ยืนยัน)
- คำถาม: หน้า aircraft-type-summary จะรวมเข้า 13B หรือไม่ (API Q15)
- คำถาม: EXE (ผู้ดู) เห็นแท็บ AMEL / Customer แบบชื่อย่อ หรือไม่เห็นเลย (API Q8)
- ข้อมูลที่ยังไม่มีแหล่ง (แสดง "No data" ไว้ก่อน): ทักษะพื้นฐาน Mech, บัตรผ่านเขตการบิน, recency จริงจาก MRO (API Q4, Q6)
