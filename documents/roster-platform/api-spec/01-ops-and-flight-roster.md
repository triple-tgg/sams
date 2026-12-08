# Roster Platform API · 01 Ops Dashboard และ Flight Roster

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** `00-conventions-and-data-model.md` (envelope, `/roster/...`, UTC, `CheckResult`, `rowVersion`, รหัส error, entity) — ไฟล์นี้ไม่นิยามซ้ำ นิยามเฉพาะ view-model ใหม่
**อ้างอิงข้อกำหนด:** ข้อกำหนดสำหรับนักพัฒนา v2 §4, §5, §10, §11, §12, §13, §16, §17

---

## 0. ขอบเขต

โมดูลนี้ครอบคลุม "หน้างานวันนี้" ทั้งหมด: ตัวเลขภาพรวมวันนี้ (สถานีเดียว / ทุกสถานี), รายการเที่ยวบินในมุมมองวัน สัปดาห์ ตารางเวลาจริง หลายสถานี และตามคน, แผงรายละเอียดเที่ยวบิน, การตรวจสิทธิ์และรายชื่อผู้ที่จัดได้, การ assign 3 ระดับ (คาดการณ์ → ยืนยัน → ปฏิบัติจริง), เปลี่ยน / สลับ / เพิ่ม / เอาคนออก, แก้เวลาและสถานะเที่ยวบิน, แนบ THF, ไม่ให้บริการเมื่อแบบเครื่องเปลี่ยน, ข้อยกเว้นรายวัน, รายชื่อคนสำหรับเหตุด่วน, การรับทราบ และโหมดนำเสนอ

ไม่อยู่ในไฟล์นี้ (อ้างถึงเท่านั้น):
- การสร้าง / ดำเนินการคำขอ `CALLOUT`, `OT`, `OPEN_SHIFT`, `SCHEDULE_CHANGE` → `03-requests-and-my-work.md` (ไฟล์นี้คืน "รายชื่อคนที่เสนอ" ให้คำขอเหล่านั้นใช้)
- หน้าเว็บงานของฉัน (ช่างรับทราบจากฝั่งตัวเอง) → `03` (ใช้ endpoint รับทราบในไฟล์นี้ร่วมกัน)
- Audit log search, Data issues, การตั้งค่าแจ้งเตือน, `GET /roster/me` → `06-reports-and-settings.md`
- ตารางเข้างาน / กะ / publish → `02-scheduling-autoroster-publish.md`

### หน้าจอที่ครอบคลุม
| รหัส | หน้าจอ |
|---|---|
| 34 | Today / Ops Dashboard (สถานีเดียว · หัวหน้ากะ) |
| 34b | Today → ทุกสถานี (ผู้บริหาร / Planner) |
| 7b | Flight Roster วัน (มุมมองหลัก · สีตามแบบเครื่อง · พีครายชั่วโมง) |
| 6 | แผงรายละเอียดเที่ยวบิน (คลิกแท่ง) |
| 6a | ตัวกรองสายการบิน (dropdown) |
| — | แถบตัวกรอง Flight Roster (ใช้ร่วม 7b · 8 · 9 · 10 · 12) |
| 8 | สัปดาห์ · heatmap |
| 10 | สัปดาห์ · ไทม์ไลน์ |
| 9 / 9-EN | ตารางเวลาจริง 3 กลุ่ม (รอ THF · บนพื้น · กำลังจะมา) |
| 9a | สลับคนระหว่างสองเที่ยว |
| 9b | เปลี่ยนคนในเที่ยว |
| 11 | โหมดนำเสนอ (ผู้บริหาร) |
| 12 | หลายสถานี / ทุกสถานี |
| 12a | มุมมองตามคน |
| 26 | ยืนยันการ assign ต้นช่วงทำงาน |

---

## 1. หลักการเฉพาะโมดูล

### 1.1 สถานะเที่ยวบินชุดเดียว (ใช้ทั้ง Dashboard และตาราง 9)
ข้อกำหนด §11: "ตัวเลขทุกตัวใช้สถานะชุดเดียวกับมุมมองตาราง (9)" → server คำนวณ **`phase`** ด้วยฟังก์ชันเดียว และทุก endpoint ในไฟล์นี้ (dashboard, all-stations, realtime board, search) นับจากค่านี้ ห้าม frontend คำนวณเอง

| `phase` | เงื่อนไข (ตามลำดับ) | กลุ่มในตาราง 9 |
|---|---|---|
| `COMPLETED` | มี `atd` และ `thfAttached = true` | ซ่อน (แสดงเมื่อกด "แสดง Completed") |
| `AWAITING_THF` | มี `atd` แต่ `thfAttached = false` | กลุ่ม 1 · เรียงตาม `atd` |
| `ON_GROUND` | มี `ata` ไม่มี `atd` (รวมจอดข้ามคืน / หลายวัน) | กลุ่ม 2 · เรียง `etd ?? std` |
| `INCOMING` | ยังไม่มี `ata` | กลุ่ม 3 · เรียง `eta ?? sta` |

ป้ายแยก (ไม่ใช่ phase · ซ้อนกับ phase ได้) อยู่ใน `FlightFlags` (§2.2): `isDelayed`, `isAog`, `isOvernightOnGround`, `isCancelled`, `isNotServiced`, `hasDayException`

- `isCancelled` (airlineStatus `CANCEL` หรือยกเลิกเฉพาะวัน) และ `isNotServiced` **ไม่นับ** ใน "เหลือ" และไม่นับในตัวหาร / demand / SLA (§11, §12)
- "เหลือ" = `AWAITING_THF + ON_GROUND + INCOMING` ของเที่ยวที่ให้บริการ (ตรงกับต้นแบบ 34b: 68 = 6 + 61 + 1)
- "เที่ยวบินวันนี้ (ให้บริการ)" = `COMPLETED + เหลือ` · "รวม" = ให้บริการ + Cancel + ไม่ให้บริการ

> **ข้อขัดกับไฟล์ 00:** `Flight.opsStatus` ใน §7.3 ผสม phase (`INCOMING`…`COMPLETED`) กับป้าย (`DELAYED`, `AOG`, `CANCELLED`) ซึ่งเกิดพร้อมกันได้ (เครื่องบนพื้นที่ delayed) · ไฟล์นี้เสนอให้ `opsStatus` เหลือเฉพาะ 4 ค่า phase และย้าย delayed / AOG / cancelled ไปเป็น flag ดู §9

### 1.2 "เที่ยวของวัน"
สมมติฐาน: เที่ยวเป็นของวัน D (LT สถานี) เมื่อ `sta` ตกในวัน D · เครื่องที่ลงก่อนวัน D แต่ยังอยู่บนพื้น (จอดข้ามคืน / หลายวัน) หรือยังรอ THF แสดงในกระดานวัน D ด้วย `flags.carriedOver = true` และ**นับ**ในตัวเลข phase ของวัน D (ต้นแบบ 34 "จอดนอนบนพื้น 1") → ★ ยืนยันกับ business (§10 Q3)

### 1.3 การตรวจสิทธิ์ก่อน assign (ด่าน 0–8)
ทุก write ที่เปลี่ยนคนในเที่ยวเรียก rule engine เดียวกับไฟล์ 00 §4 และคืน `CheckResult` · `items[].gate` ตามข้อกำหนด §5.3:

| gate | ตรวจ | ผลที่ไฟล์นี้ใช้ |
|---|---|---|
| 0 | ตำแหน่งที่ต้องใช้ของช่วงงาน · Mech ลงช่อง CS ไม่ได้ | `BLOCK` (`ROLE_NOT_ALLOWED`) |
| 1 | อยู่ในกะที่ publish · อยู่ในช่วงทำงาน (กะหลายช่วงตรวจเฉพาะช่วงทำงาน) · ไม่ลา ไม่อบรม | `BLOCK` |
| 2 | ไม่ทับงาน (เที่ยวอื่น + อบรม + เวลาเดินทาง คิดจากช่วงงาน) · ทับ ≤ 15 นาที → `WARN` ต้องมีเหตุผล · เกิน → `APPROVAL_REQUIRED` · CS เซ็นปล่อย 2 เครื่องพร้อมกัน → `WARN` เสมอ | ค่า 15 นาทีมาจากกฎ (★) |
| 3 | ① Organization approval: แบบเครื่อง สถานี ประเทศจดทะเบียน หน่วยงานกำกับ | `BLOCK` |
| 4 | ③ บุคคล: ใบอนุญาตตรงตำแหน่ง · type rating แบบเครื่อง + เครื่องยนต์ · company auth · อบรมบังคับ · recency · Active (Mech: ทักษะพื้นฐาน + อบรมบังคับ) · เที่ยวระบุหลายแบบ: ครบทุกแบบ = ผ่าน · บางแบบ = `WARN` | `BLOCK` / `WARN` |
| 5 | ② ลูกค้า: customer authorization สายการบิน × แบบเครื่อง × เครื่องยนต์ · สายการบินไม่มีข้อมูล = `WARN` | `BLOCK` / `WARN` |
| 6 | ชั่วโมงและเวลาพัก (ข้อกำหนด §7) | ตามกฎ |
| 7 | จัดลำดับด้วยกฎ soft (ไม่ทำให้ไม่ผ่าน · ใช้เรียงผู้สมัคร) | `INFO` + `score` |
| 8 | มีคนผ่าน → หัวหน้ากะยืนยัน · ไม่มี → ทางเลือกเหตุด่วน | ใช้ใน candidates (`noEligible = true`) |

หน้าจอแสดงลำดับ ① องค์กร ② ลูกค้า ③ บุคคล ซึ่งเป็น gate 3, 5, 4 ตามลำดับ (frontend map เอง)

CS ทำแทน Mech (`role: "CS_AS_MECH"`): เสนอเป็นทางเลือกหลังสุดเมื่อไม่มี Mech ผ่าน · server ต้องไม่ดึง CS ที่ยังต้องใช้เซ็น CRS ในกะนั้น (`CS_NEEDED_FOR_CRS` → `BLOCK`) · ตรวจเหมือน Mech (ข้อกำหนด §5.3)

### 1.4 ขอบเขตการแก้ของหัวหน้ากะ (Duty engineer)
ข้อกำหนด §13: หัวหน้ากะแก้ได้เฉพาะหน้างาน **ในเวรของตัวเองและกะถัดไป (ภายใน 24 ชม. · ตั้งต่อสถานี)**: เปลี่ยน / สลับคน เหตุด่วน ยืดกะ · นอกช่วงนี้ server ตอบ 403 `OUTSIDE_DUTY_WINDOW` (รหัสใหม่ · §9) และ frontend เสนอให้ส่ง "คำขอแก้ตาราง" (`03`) · Planner และหัวหน้าสถานีไม่ติดข้อนี้

### 1.5 ชื่อคน (PDPA)
`StaffRef` คืน `shortName` เสมอ · `nameTh` / `nameEn` คืนเฉพาะบทบาทที่เห็นชื่อเต็มได้ (ข้อกำหนด §16 · ★ กำหนดรายบทบาทที่หน้า 32d) · โหมดนำเสนอและลิงก์แชร์ไม่มีชื่อคน

### 1.6 ข้อมูลเที่ยวบินเป็นของระบบ AOG
`Flight` มาจาก AOG (อ่านอย่างเดียว) แต่ข้อกำหนด §3 อนุญาตให้หน้างานแก้ ETA ATA ETD ATD · ไฟล์นี้จึงเก็บค่าที่หน้างานแก้เป็น **ข้อมูลของ Platform ซ้อนบนเที่ยวบิน** (`opsOverride`) พร้อมที่มา ไม่เขียนทับค่าจาก AOG · ค่าที่แสดง = ค่าล่าสุดระหว่าง AOG sync กับที่หน้างานแก้ (★ §10 Q5 กติกาเมื่อ AOG ส่งค่าใหม่หลังหน้างานแก้)

---

## 2. View-model ใหม่ (ใช้ entity จากไฟล์ 00 §7 เป็นฐาน)

### 2.1 StaffRef
```ts
StaffRef {
  staffId; shortName; nameTh?; nameEn?;           // nameTh/nameEn ตามสิทธิ์ (§1.5)
  position: "CS" | "MECH"; licenseCategories: ("B1"|"B2")[];
  employeeNo?; teamId?; isOjt?: boolean;
}
```

### 2.2 FlightRow (แถวเที่ยวบินในทุกมุมมอง)
```ts
FlightRow {
  flight: Flight;                                  // ไฟล์ 00 §7.3 (ค่าเวลา = ค่าที่แสดงผลหลังรวม opsOverride)
  stand?: string; routeFrom?: string; routeTo?: string;   // ไม่มีใน Flight ไฟล์ 00 → เสนอเพิ่ม (§9)
  airlineName?: string; aircraftFamilyCode?: string;      // "A320_FAMILY" ใช้ระบายสี
  phase: "INCOMING"|"ON_GROUND"|"AWAITING_THF"|"COMPLETED";
  flags: FlightFlags;
  staffing: StaffingSummary;
  assignees: { segmentId; segmentKind: "RECEIVE"|"RELEASE"|"FULL"; assignmentId; role: Assignment["role"];
               level: Assignment["level"]; staff: StaffRef; acknowledged: boolean; checkSeverity: "PASS"|"WARN"|"BLOCK" }[];
  timeToGoMin?: number;                            // นาทีถึงเหตุการณ์ถัดไป (ลง/ออก) · ใช้คอลัมน์ "เวลาที่เหลือ"
  lastSyncedAt: string;                            // AOG sync ของแถวนี้
}
FlightFlags {
  isDelayed: boolean; delayMin?: number;           // เกณฑ์ delayed ★
  isAog: boolean; aogEventId?: number;
  isOvernight: boolean; isOvernightOnGround: boolean; carriedOver: boolean;
  isCancelled: boolean; isNotServiced: boolean;
  isPlanning: boolean;                             // airlineStatus ≠ CURRENT (ป้าย "P")
  hasDayException: boolean;                        // ป้าย "เปลี่ยนเฉพาะวันนี้"
  hasPendingServiceProposal: boolean;              // แบบเครื่องเปลี่ยน รอยืนยันไม่ให้บริการ
  dataIncomplete: boolean; dataIssueCodes?: string[];   // ไม่มีแบบเครื่อง · จับคู่ type rating ไม่ได้
  isPast: boolean;                                 // แท่งจาง
}
StaffingSummary {
  status: WorkSegment["status"] | "NOT_YET_PLANNED";   // NOT_YET_PLANNED = ยังไม่ถึงรอบจัด
  cs:   { required: number; assigned: number };     // CS = B1 + B2
  mech: { required: number; assigned: number; csAsMech: number };
  b1: { required; assigned }; b2: { required; assigned };
}
```

### 2.3 FlightFilter (ใช้ร่วมทุกมุมมอง = แถบตัวกรอง)
```jsonc
{
  "stationCodes": ["BKK"],            // ว่าง = ทุกสถานีที่ผู้ใช้มีสิทธิ์
  "dateFrom": "2026-12-17",           // วันตาม LT สถานี (หรือ UTC เมื่อ timeBasis = UTC)
  "dateTo": "2026-12-17",
  "timeBasis": "LT",                  // LT | UTC · มีผลต่อขอบวันและช่องรายชั่วโมงเท่านั้น ค่าเวลายังเป็น UTC เสมอ
  "airlineCodes": [], "aircraftTypeCodes": [], "aircraftFamilyCodes": [],
  "airlineStatuses": ["CURRENT","PLANNING","DISCUSSING","CANCEL"],
  "serviceStatuses": ["SERVICED","NOT_SERVICED","AD_HOC","ON_CALL"],
  "workTypes": [],                    // ว่าง = ทั้งหมด
  "shortStaffedOnly": false,
  "shortRoles": [],                   // ["CS"] | ["MECH"] · ใช้กับชิป "ขาด CS 2" / "ขาด Mech 3"
  "phases": [],                       // ["AWAITING_THF"] ฯลฯ · ใช้กับลิงก์จาก dashboard
  "flags": [],                        // ["DELAYED","AOG","OVERNIGHT_ON_GROUND","DATA_INCOMPLETE"]
  "q": ""                             // ค้นหาทะเบียน / เลขเที่ยวบิน
}
```
- ตัวกรอง "สถานะเที่ยวบิน" ในต้นแบบรวม `airlineStatuses` และ "ไม่ให้บริการ" (`serviceStatuses`) ไว้แถวเดียว · frontend แยกส่งสอง field

### 2.4 Facets (ตัวเลขในตัวกรอง)
```ts
Facets {
  airlines: { code; name; flights; shortFlights; isMine: boolean }[];   // isMine = "ที่ฉันดูแล" ★
  aircraftTypes: { code; familyCode; flights; shortFlights }[];
  airlineStatuses: Record<Flight["airlineStatus"], number>;
  serviceStatuses: Record<Flight["serviceStatus"], number>;
  workTypes: Record<Flight["workType"], number>;
  short: { cs: number; mech: number; both: number };
}
```
Facets นับจากตัวกรอง**อื่นทั้งหมดยกเว้นมิติของตัวเอง** (สายการบินนับโดยไม่กรองสายการบิน) เพื่อให้ dropdown แสดงจำนวนก่อนเลือกได้ (ต้นแบบ 6a "ใช้ (132 เที่ยว)")

### 2.5 Drilldown (ทุกตัวเลขกดได้)
```ts
Drilldown { view: "TODAY"|"DAY"|"WEEK"|"TABLE"|"STATIONS"|"PEOPLE"|"CONFIRM"|"REQUESTS"|"QUALIFICATIONS"|"DATA_ISSUES"; filter?: Partial<FlightFilter>; params?: object }
```
ทุกตัวเลขใน dashboard คืน `drilldown` คู่กัน · frontend แปลงเป็น URL query ของหน้านั้น (ข้อกำหนด §11 "กดตัวเลขใดก็ได้เปิดหน้าที่กรองไว้")

### 2.6 CandidateCheck (ผู้ที่จัดได้)
```ts
CandidateCheck {
  staff: StaffRef; role: Assignment["role"];
  source: "IN_SHIFT"|"EXTEND_SHIFT_OT"|"OFF_DUTY_AVAILABLE"|"NEARBY_STATION";   // 4 แหล่ง (§5.4)
  shiftCode?: string; availableFrom?: string; availableTo?: string;              // UTC
  nextAssignment?: { flightId; label; startAt };
  restMinutes?: number;                                     // "พัก 11 ชม."
  overlapMinutes?: number;
  checkResult: CheckResult;                                 // items ครบทุก gate ที่ตรวจ
  gateSummary: { gate: number; outcome: "PASS"|"WARN"|"APPROVAL_REQUIRED"|"BLOCK" }[];  // ไว้วาดเครื่องหมาย ✓ ⚠ ✕
  eligible: boolean;                                        // outcome ≠ BLOCK
  score: number; rank: number; recommended: boolean;        // gate 7
  sideEffects?: Impact[];                                   // เช่น เรียกคนที่หยุดแล้วกะถัดไปพักไม่พอ
}
```

### 2.7 Impact (ผลต่อเที่ยวอื่น)
```ts
Impact {
  staffId; flightId?; segmentId?;
  effect: "STILL_OK"|"RELEASED"|"NEW_CONFLICT"|"FLIGHT_BECOMES_SHORT"|"NEXT_SHIFT_REST_SHORT"|"HANDOVER_REQUIRED";
  params?: object;                                          // { gapMin: 30 } ฯลฯ · frontend สร้างข้อความ
  suggestion?: { action: "ASSIGN"; segmentId; flightId; role };  // "ระบบเสนอให้รับ CS ของ PR732"
}
```

### 2.8 AssignmentChange (การเปลี่ยนที่ต้องแจ้งและติดตามรับทราบ)
```ts
AssignmentChange {
  changeId; stationCode; type: "ASSIGN"|"REASSIGN"|"SWAP"|"REMOVE"|"CONFIRM_BLOCK"|"NOT_SERVICED_RELEASE"|"OPS_RECHECK";
  flightIds: number[]; assignmentIds: number[];
  reason?: { code; text }; note?: string;
  checkResult: CheckResult; ruleSetVersion: string;
  handover?: { fromStaffId; toStaffId; segmentId; note?; at };
  recipients: {
    staffId; role: "RELEASED"|"ASSIGNED"|"INFORMED";
    notificationIds: number[];                 // Notification ไฟล์ 00 §7.8
    manualNotifiedAt?; manualChannel?: "LINE_MANUAL"|"PHONE";
    ackDueAt?; acknowledgedAt?; overdue: boolean;
  }[];
  createdAt; createdBy;
}
```

### 2.9 SolverProposal
```ts
SolverProposal {
  proposalId; proposalToken;              // token ผูกกับ rowVersion ของทุก assignment ที่แตะ · หมดอายุ (เช่น 10 นาที ★)
  forFlightId; summary: { fillsAll: boolean; flightsTouched: number };
  operations: { op: "ASSIGN"|"REMOVE"|"REASSIGN"; segmentId; flightId; role; staffId?; fromStaffId? }[];
  checkResult: CheckResult;               // ผลรวมหลังทำทุก operation
  impacts: Impact[]; score: number;
}
```

---

## 3. สรุป endpoint

บทบาท: PL = Planner · SM = หัวหน้าสถานี · SL = หัวหน้ากะ / Duty engineer · QA · HR · EX = ผู้บริหาร · CM = Commercial · TE = ช่าง · ◐ = เฉพาะสถานีตัวเอง

| # | Method | Path | วัตถุประสงค์ | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 1 | GET | `/roster/ops/today` | ตัวเลข Today สถานีเดียว + คนในกะ + กะถัดไป + เที่ยว 3 ชม. | 34 | PL, SM◐, SL◐, QA, HR, EX |
| 2 | GET | `/roster/ops/today/actions` | รายการ "ต้องทำตอนนี้" | 34 | PL, SM◐, SL◐ |
| 3 | GET | `/roster/ops/all-stations` | Today ทุกสถานี | 34b | PL, EX (SM/SL เห็นเฉพาะสถานีตัวเอง) |
| 4 | POST | `/roster/flights/search` | รายการเที่ยวบินแบบแบ่งหน้า (หลายสถานี / drilldown) | 12, drilldown | PL, SM◐, SL◐, QA, HR |
| 5 | POST | `/roster/flights/day-view` | มุมมองวัน: แถวต่อเครื่อง + การ์ดสรุป + สรุปแบบเครื่อง + พีครายชั่วโมง | 7b, 6 | PL, SM◐, SL◐, QA, HR |
| 6 | POST | `/roster/flights/week-view` | สัปดาห์ heatmap + ไทม์ไลน์ + พีค | 8, 10 | PL, SM◐, SL◐, QA, HR |
| 7 | POST | `/roster/flights/realtime-board` | ตารางเวลาจริง 3 กลุ่ม | 9, 9-EN | PL, SM◐, SL◐, QA, HR |
| 8 | POST | `/roster/flights/station-summary` | สรุปต่อสถานี (แถบบน 12) | 12 | PL, SM◐, SL◐, QA, HR |
| 9 | POST | `/roster/flights/people-view` | ใครทำเที่ยวไหน / แบบเครื่องไหน | 12a | PL, SM◐, SL◐, QA, HR |
| 10 | POST | `/roster/flights/facets` | ตัวเลขในตัวกรอง (dropdown สายการบิน / แบบเครื่อง) | 6a, แถบตัวกรอง | ทุกบทบาทที่ดูเที่ยวบินได้ |
| 11 | POST | `/roster/flights/export` | ส่งออก Excel | 9, 12, 12a | PL, SM◐, SL◐, QA, HR (+ canExport) |
| 12 | POST | `/roster/flights/week-summary` | read model โหมดนำเสนอ | 11 | PL, SM◐, EX |
| 13 | POST | `/roster/flights/week-summary/share-links` | ลิงก์อ่านอย่างเดียว | 11 | PL, SM◐, EX |
| 14 | GET | `/roster/flights/{flightId}` | รายละเอียดเที่ยวบิน + manning + ช่วงงาน + คน | 6 | PL, SM◐, SL◐, QA, HR |
| 15 | PUT | `/roster/flights/{flightId}/ops` | แก้ ETA ATA ETD ATD สถานะ หมายเหตุ | 9, 6 | PL, SM◐, SL◐ |
| 16 | POST | `/roster/flight-day-exceptions` | ข้อยกเว้นรายวัน / ช่วงวัน | 6, 9 | PL, SM◐, SL◐ |
| 17 | DELETE | `/roster/flight-day-exceptions/{id}` | ยกเลิกข้อยกเว้น | 6 | PL, SM◐, SL◐ |
| 18 | GET | `/roster/flights/{flightId}/thf-candidates` | THF ที่มีอยู่ซึ่งจับคู่กับเที่ยวนี้ได้ | 9, 34 | SM◐, SL◐ |
| 19 | POST | `/roster/flights/{flightId}/attach-thf` | แนบ (ผูก) THF | 9, 34 | SM◐, SL◐ |
| 20 | POST | `/roster/flights/{flightId}/detach-thf` | ถอด THF ที่ผูกผิด | 9 | SM◐ |
| 21 | POST | `/roster/service-status-proposals/{proposalId}/confirm` | ยืนยันไม่ให้บริการ (แบบเครื่องเปลี่ยน) | 34, 6, 9 | SL◐, SM◐ |
| 22 | POST | `/roster/service-status-proposals/{proposalId}/reject` | ไม่ยืนยัน (ยังให้บริการ) | 34, 6 | SL◐, SM◐ |
| 23 | POST | `/roster/segments/{segmentId}/candidates` | ผู้ที่จัดได้ / ไม่ผ่าน พร้อมผลตรวจ | 6, 9b, 26 | PL, SM◐, SL◐ |
| 24 | POST | `/roster/segments/{segmentId}/urgent-candidates` | คนจาก 4 แหล่งสำหรับเหตุด่วน | 6, 9b, 34 | PL, SM◐, SL◐ |
| 25 | POST | `/roster/flights/{flightId}/solver-proposals` | ข้อเสนอจาก solver (อาจแตะหลายเที่ยว) | 6, 34, 26 | PL, SM◐, SL◐ |
| 26 | POST | `/roster/solver-proposals/{proposalId}/apply` | ใช้ข้อเสนอ | 6, 34, 26 | PL, SM◐, SL◐ |
| 27 | POST | `/roster/assignments` | เพิ่มคนในช่วงงาน | 6, 26 | PL, SM◐, SL◐ |
| 28 | POST | `/roster/assignments/{assignmentId}/reassign` | เปลี่ยนคน | 9b, 6, 26 | PL, SM◐, SL◐ |
| 29 | POST | `/roster/assignments/swap` | สลับคนระหว่างสองเที่ยว | 9a | PL, SM◐, SL◐ |
| 30 | POST | `/roster/assignments/{assignmentId}/remove` | เอาคนออก | 6, 9 | PL, SM◐, SL◐ |
| 31 | POST | `/roster/assignments/forecast/runs` | สั่งสร้างคาดการณ์ 30 วันใหม่ | (7b, 26) | PL |
| 32 | GET | `/roster/assignments/forecast/runs/{runId}` | สถานะการสร้างคาดการณ์ | — | PL |
| 33 | GET | `/roster/assign-confirmations` | สถานะยืนยันทุกทีม | 26 | PL, SM◐, SL◐ |
| 34 | GET | `/roster/assign-confirmations/{blockId}` | รายละเอียดช่วงทำงานที่ต้องยืนยัน | 26 | PL, SM◐, SL◐ |
| 35 | POST | `/roster/assign-confirmations/{blockId}/confirm` | ยืนยันทั้งช่วง / เฉพาะวันนี้ | 26 | SL◐ (★ PL / SM) |
| 36 | POST | `/roster/assignment-changes/search` | ติดตามการเปลี่ยนและการรับทราบ | 34 | PL, SM◐, SL◐ |
| 37 | POST | `/roster/assignment-changes/{changeId}/mark-notified` | บันทึกว่าแจ้งแล้ว (LINE ด้วยมือ / โทร) | 34 | SM◐, SL◐ |
| 38 | POST | `/roster/assignment-changes/{changeId}/acknowledge` | ช่างรับทราบ | (5b ใน 03) | TE (ของตัวเอง) |
| 39 | POST | `/roster/flights` | เพิ่มเที่ยวบิน ad-hoc ★ | 7b | PL, SM◐, SL◐ |
| 40 | GET/POST/DELETE | `/roster/saved-views` | บันทึกมุมมอง / ค่าเริ่มต้นตัวกรอง | 6a, 12, 12a | ทุกบทบาท (ของตัวเอง) |
| 41 | GET | `/roster/ops/changes` | ตรวจว่าข้อมูลเปลี่ยนตั้งแต่ครั้งก่อน (polling เบา) | 34, 34b, 9 | ตาม endpoint ที่ดู |

รวม 41 รายการ (นับ #40 เป็น 1) · ทุก endpoint ตรวจ **บทบาท × สถานี** ฝั่ง server และตรวจ menuCode เดิม (`canView` / `canCreate` / `canEdit` / `canExport`) ตามไฟล์ 00 §3.2

สิทธิ์ตามข้อกำหนด §4: "ดูเที่ยวบินและการจัดคน" PL ดู · SM ดู◐ · SL ดู◐ · QA ดู · HR ดู · ช่างของตัวเอง | "Assign / เปลี่ยน / สลับ · แก้ ETA สถานะ" PL · SM◐ · SL◐ | "แนบ THF" SM◐ · SL◐ (QA ดู · PL ไม่มี) · EX / CM ไม่อยู่ในตาราง §4 → ไฟล์นี้ให้ EX ดู Today / ทุกสถานี / โหมดนำเสนอ ตาม §11 และ CM รับแจ้งเตือนเท่านั้น (★ §10 Q1)

---

## 4. Today / Ops Dashboard

### 4.1 `GET /roster/ops/today`
ตัวเลขภาพรวมวันนี้ของสถานีเดียว (34)

**ใครเรียกได้:** PL (ทุกสถานี) · SM◐ · SL◐ · QA · HR · EX · ค่าเริ่มต้นของหน้า: SL / SM เปิดสถานีตัวเอง · EX / PL เปิดหน้า 34b (ข้อกำหนด §11)

**Request:** `?stationCode=BKK&date=2026-12-17` (`date` ไม่ส่ง = วันนี้ตาม LT สถานี)

**Response**
```jsonc
{
  "stationCode": "BKK", "timezone": "Asia/Bangkok", "date": "2026-12-17",
  "asOf": "2026-12-17T03:11:00Z",                 // เวลาที่คำนวณ
  "dataVersion": "bkk-20261217-0311-8842",        // ใช้กับ /roster/ops/changes
  "currentShift": { "shiftCode": "D", "start": "07:00", "end": "19:00", "teamId": 1, "teamName": "A",
                    "shiftLead": { /* StaffRef */ } },
  "sync": [                                       // แถบ "Human OS · ตารางบิน · QA ซิงก์ 06:00" + "ข้อมูล" ท้ายหน้า
    { "source": "AOG", "syncedAt": "2026-12-17T03:31:00Z", "stale": false },
    { "source": "HUMAN_OS", "syncedAt": "2026-12-16T23:00:00Z", "stale": false },
    { "source": "QA", "syncedAt": "2026-12-16T23:00:00Z", "stale": false }
  ],
  "openDataIssues": { "count": 2, "drilldown": { "view": "DATA_ISSUES", "params": { "stationCode": "BKK" } } },
  "progress": {                                   // แถบความคืบหน้า (นับจาก phase §1.1)
    "total": 47, "serviced": 44,
    "completed":   { "count": 14, "drilldown": { "view": "TABLE", "filter": { "phases": ["COMPLETED"] } } },
    "awaitingThf": { "count": 1,  "drilldown": { "view": "TABLE", "filter": { "phases": ["AWAITING_THF"] } } },
    "onGround":    { "count": 3,  "drilldown": { /* ... */ } },
    "incoming":    { "count": 26, "drilldown": { /* ... */ } },
    "remaining": 30,
    "badges": {                                   // ป้ายแยก · ซ้อนกับ phase
      "delayed": { "count": 2, "drilldown": { "view": "TABLE", "filter": { "flags": ["DELAYED"] } } },
      "overnightOnGround": { "count": 1, "drilldown": {} },
      "aog": { "count": 1, "drilldown": {} },
      "cancelled": { "count": 2, "drilldown": {} },
      "notServiced": { "count": 1, "drilldown": {} }
    }
  },
  "kpis": {                                       // ตัวเลขหลักของหัวหน้ากะ · ทุกตัวมี infoRef ไปหน้าคำศัพท์ 37
    "staffOnShift":   { "present": 9, "planned": 9, "sickLeave": 1, "sickLeaveCovered": true, "infoRef": "STAFF_ON_SHIFT", "drilldown": {} },
    "shortFlights":   { "count": 2, "items": [{ "flightId": 101, "label": "AI2350", "shortRoles": ["MECH"] }], "infoRef": "SHORT_FLIGHT", "drilldown": { "view": "TABLE", "filter": { "shortStaffedOnly": true } } },
    "aog":            { "count": 1, "items": [{ "aogEventId": 7, "registration": "HS-XXG", "status": "IN_PROGRESS" }], "drilldown": { "view": "REQUESTS", "params": { "type": "CALLOUT" } } },
    "unacknowledged": { "count": 2, "infoRef": "UNACKNOWLEDGED", "drilldown": { "view": "TODAY", "params": { "panel": "acknowledgements" } } },
    "csAsMech":       { "count": 1, "infoRef": "CS_AS_MECH", "drilldown": { "view": "TABLE", "filter": { "flags": ["CS_AS_MECH"] } } },
    "allowedOverlap": { "count": 1, "maxMinutes": 8, "allWithReason": true, "infoRef": "OVERLAP", "drilldown": {} }
  },
  "upcoming": {                                   // "เที่ยวบิน 3 ชม. ข้างหน้า"
    "windowMinutes": 180,
    "rows": [ /* FlightRow[] เรียง eta ?? sta · รวมเที่ยวที่ "กำลังทำ" อยู่ */ ]
  },
  "onShiftStaff": {                               // "ในกะตอนนี้ · 9 คน"
    "counts": { "cs": 4, "mech": 4, "ojt": 1 },
    "staff": [{
      "staff": { /* StaffRef */ }, "roleLabelCodes": ["SHIFT_LEAD"],          // SHIFT_LEAD | MENTOR | OJT
      "qualificationSummary": ["B1 A320"],
      "state": "BUSY",                                                        // BUSY | FREE | FOLLOWING (OJT)
      "currentFlightId": 55, "nextAssignmentAt": "2026-12-17T05:05:00Z", "followingStaffId": null,
      "shiftRestriction": "D_ONLY"                                            // ป้าย "D เท่านั้น" ★ แหล่งข้อมูล
    }]
  },
  "nextShift": {                                  // "กะถัดไป · N 19:00 · ทีม B"
    "shiftCode": "N", "start": "19:00", "teamName": "B",
    "staff": [ /* StaffRef[] */ ],
    "gaps": [{ "requirementCode": "B1", "aircraftTypeCode": "A320",
               "suggestion": { "staff": { /* StaffRef */ }, "source": "OFF_DUTY_AVAILABLE", "restOk": true },
               "action": "OPEN_SHIFT_URGENT" }]   // ปุ่ม "ส่ง open shift ด่วน" → 03
  }
}
```

**กติกา**
- ตัวเลข progress / badges / kpis.shortFlights ต้องตรงกับผลของ `realtime-board` (#7) ที่ใช้ตัวกรองเดียวกัน (ทดสอบอัตโนมัติฝั่ง backend)
- "เที่ยวที่ขาดคน" นับเฉพาะเที่ยวให้บริการที่ phase ≠ `COMPLETED` และ `staffing.status ∈ SHORT_*`
- "ทับงานที่อนุญาต" = assignment ของวันนี้ที่ `overlapMinutes > 0` และผ่านด้วยเหตุผล / อนุมัติ
- `sync[].stale = true` เมื่อเกิน 24 ชม. (ไฟล์ 00 §3.4) → frontend ขึ้นสีส้ม
- อ่านอย่างเดียว ไม่บันทึก audit (ยกเว้นถ้าแสดงข้อมูลส่วนบุคคลเต็ม ★ ตามนโยบาย PDPA)

**Error:** 400 `VALIDATION_FAILED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` (สถานี) · 503 `UPSTREAM_UNAVAILABLE` (คืนข้อมูลล่าสุดพร้อม `sync[].stale` แทนการ fail ถ้าทำได้)

### 4.2 `GET /roster/ops/today/actions`
รายการ "ต้องทำตอนนี้" เรียงตามความเร่งด่วน (34)

**ใครเรียกได้:** PL · SM◐ · SL◐ (ปุ่มใน item แสดงตามสิทธิ์ของแต่ละ action)

**Request:** `?stationCode=BKK`

**Response**
```jsonc
{
  "items": [
    {
      "actionId": "thf:101",                       // คงที่ต่อเรื่อง ใช้เป็น key
      "type": "AWAITING_THF",
      // AWAITING_THF | SERVICE_STATUS_PROPOSAL | UNACKNOWLEDGED_OVERDUE | ASSIGN_CONFIRM_OVERDUE
      // | SHORT_FLIGHT | AOG_OPEN | QUALIFICATION_EXPIRING | OT_ACTUAL_PENDING
      "priority": 1,                               // server เรียง · ★ กติกาเรียง
      "dueAt": "2026-12-17T00:42:00Z", "ageMinutes": 149,
      "subject": { "flightId": 101, "label": "KB130", "staffId": null, "changeId": null, "blockId": null, "proposalId": null, "requestId": null },
      "params": { "atd": "2026-12-17T00:42:00Z" },    // ข้อมูลดิบ · frontend สร้างข้อความ
      "primaryAction": { "code": "ATTACH_THF", "endpoint": "POST /roster/flights/101/attach-thf", "allowed": true },
      "secondaryActions": []
    }
  ]
}
```
`primaryAction.code` ต่อ `type` (ตามต้นแบบ 34):

| type | ข้อมูล (params) | ปุ่มหลัก → endpoint |
|---|---|---|
| `AWAITING_THF` | atd, ageMinutes | แนบ THF → #18/#19 |
| `SERVICE_STATUS_PROPOSAL` | oldType, newType, contractCoversTypes | ยืนยัน → #21 |
| `UNACKNOWLEDGED_OVERDUE` | staffId, changeType, sentAt, overdueMin | คัดลอกข้อความ LINE → #37 |
| `ASSIGN_CONFIRM_OVERDUE` | blockId, briefingAt, openIssues | เปิดหน้ายืนยัน → หน้า 26 |
| `SHORT_FLIGHT` | shortRoles, hoursUntil, suggestion | ใช้ข้อเสนอ → #25/#26 |
| `AOG_OPEN` | registration, startedAt, handledBy | ดูเหตุการณ์ → `03` |
| `QUALIFICATION_EXPIRING` | staffId, qualificationKind, validTo, affectedFlights | ดูทางแก้ → #23 ของเที่ยวที่กระทบ |
| `OT_ACTUAL_PENDING` | count, dateFrom, dateTo | ยืนยัน OT → `03` |

**กติกา:** `allowed` คำนวณจากบทบาท × สถานีของผู้เรียก (ไม่มีสิทธิ์ = frontend ซ่อนปุ่ม) · item หายเองเมื่อเงื่อนไขหมด (เช่นแนบ THF แล้ว) · เกณฑ์ "เกินเวลา" รับทราบ: ต้นแบบใช้ 30 นาที (★ ค่าต่อสถานี) · คุณสมบัติใกล้หมดแสดงเมื่อหมดภายในช่วงที่ assign ไว้แล้ว

**Error:** 403 `FORBIDDEN`

### 4.3 `GET /roster/ops/all-stations`
Today ทุกสถานี (34b)

**ใครเรียกได้:** PL · EX (ทุกสถานี) · SM / SL เรียกได้แต่ได้เฉพาะสถานีที่มีสิทธิ์

**Request:** `?date=2026-12-17` (`date` ตีความเป็น "วันนี้ของแต่ละสถานี" เมื่อไม่ส่ง)

**Response**
```jsonc
{
  "asOf": "2026-12-17T03:11:00Z", "dataVersion": "all-20261217-0311",
  "totals": {
    "servicedFlights": 99, "allFlights": 103,
    "completed": 31, "remaining": 68, "onGround": 6, "incoming": 61, "awaitingThf": 1,
    "shortFlights": { "count": 9, "topNote": { "stationCode": "DMK", "role": "MECH", "count": 5 } },
    "aog": { "count": 1, "items": [{ "stationCode": "BKK", "registration": "HS-XXG" }] },
    "unacknowledged": { "count": 2, "stations": ["BKK"] }
  },
  "stations": [{
    "stationCode": "BKK", "timezone": "Asia/Bangkok", "localNow": "2026-12-17T10:11:00+07:00",
    "localDate": "2026-12-17", "status": "ACTIVE",
    "progress": { "completed": 14, "awaitingThf": 1, "onGround": 3, "incoming": 26 },
    "remaining": 30, "shortCs": 1, "shortMech": 1, "aog": 1, "delayed": 2,
    "cancelled": 2, "notServiced": 1, "staffOnShift": 9, "unacknowledged": 2, "csAsMech": 1,
    "drilldown": { "view": "TODAY", "params": { "stationCode": "BKK" } }
  }]
}
```
**กติกา:** ใช้ฟังก์ชัน phase เดียวกับ #1 · สถานีสถานะ `SETUP` / `PENDING_APPROVAL` แสดงแถวว่างพร้อมสถานะ (ไม่มีตัวเลข) · `localNow` ให้ frontend แสดง LT ต่อสถานี และสลับ UTC ได้เอง

**Error:** 403 `FORBIDDEN`

### 4.4 `GET /roster/ops/changes` (polling เบา)
**Request:** `?scope=TODAY&stationCode=BKK&since=bkk-20261217-0311-8842` (`scope`: `TODAY` | `ALL_STATIONS` | `BOARD`)
**Response:** `{ "changed": true, "dataVersion": "bkk-...-8850", "changedFlightIds": [101, 104] }`
ใช้ตาม §8 (auto-refresh) · สิทธิ์เหมือน endpoint ของ scope นั้น

---

## 5. รายการเที่ยวบิน (อ่าน)

### 5.1 `POST /roster/flights/search`
รายการแบบแบ่งหน้า · ใช้กับหน้า 12 (ตารางหลายสถานี) และ drilldown ที่ไม่ใช่มุมมองเฉพาะ

**Request**
```jsonc
{
  "filter": { /* FlightFilter §2.3 */ },
  "groupBy": "STATION",                   // STATION | TIME | NONE (ต้นแบบ 12 "จัดกลุ่มตาม Station / เวลา")
  "include": ["assignees"],               // assignees | segments
  "page": 1, "perPage": 100, "sort": [{ "field": "sta", "dir": "asc" }]
}
```
**Response:** `responseData: { "groups": [{ "key": "BKK", "count": 47, "short": { "cs": 2, "mech": 1 }, "rows": FlightRow[] }], "facets": Facets }` + `page/perPage/total`
**กติกา:** `stationCodes` ที่ผู้ใช้ไม่มีสิทธิ์ → ตัดออกเงียบ ๆ ถ้าส่งมาพร้อมสถานีอื่น · ถ้าเหลือ 0 สถานี → 403 · `sort` อนุญาต `sta`, `std`, `eta`, `stationCode`, `airlineCode`
**Error:** 400 `VALIDATION_FAILED` (ช่วงวันเกิน 31 วัน ★) · 403 `FORBIDDEN`

### 5.2 `POST /roster/flights/day-view`
มุมมองวัน (7b) — ไม่แบ่งหน้า (ไฟล์ 00 §1.4 แบบ grid)

**Request:** `{ "filter": FlightFilter /* dateFrom = dateTo */ }`

**Response**
```jsonc
{
  "stationCodes": ["BKK"], "date": "2026-12-17", "timeBasis": "LT",
  "aogSyncedAt": "2026-12-17T03:31:00Z",
  "cards": {
    "today":    { "total": 47, "byAirlineStatus": { "CURRENT": 42, "PLANNING": 3, "CANCEL": 2 } },
    "thisWeek": { "dateFrom": "2026-12-14", "dateTo": "2026-12-20", "total": 321, "byAirlineStatus": { "CURRENT": 299, "PLANNING": 17, "CANCEL": 5 } },
    "customers": { "airlines": 12, "aircraft": 19, "airlinesWithIssues": 5 },
    "short":    { "flights": 7, "partial": 6, "both": 1 }
  },
  "byAircraftFamily": [
    { "familyCode": "A320_FAMILY", "flights": 29, "aircraft": 13,
      "peak": { "hourStart": "19:00", "aircraftOnGround": 4 }, "shortFlights": 4 }
  ],
  "hourly": {                                     // เครื่องบนพื้นรายชั่วโมง (แยกตาม family)
    "buckets": [{ "hour": 0, "total": 5, "byFamily": { "A320_FAMILY": 3, "B737_FAMILY": 2 } }],
    "peak": { "hour": 20, "total": 6 }
  },
  "aircraftRows": [                               // หนึ่งแถว = เครื่องหนึ่งลำ (ทะเบียน · ไม่มีทะเบียนใช้ flightId)
    { "rowKey": "9M-XXB", "registration": "9M-XXB", "familyCode": "B737_FAMILY",
      "flights": [ /* FlightRow[] เรียงเวลา */ ] }
  ],
  "facets": { /* Facets */ }
}
```
**กติกา**
- "เครื่องบนพื้นในชั่วโมง h" = จำนวน turnaround ที่ช่วง `[ata ?? eta ?? sta, atd ?? etd ?? std)` ทับชั่วโมงนั้น · ไม่นับ Cancel / ไม่ให้บริการ · เกณฑ์นี้ใช้ร่วม #6 #12 (★ ยืนยันว่าพีคนับจากเวลาจอดหรือช่วงงาน)
- `cards.thisWeek` = สัปดาห์ จันทร์–อาทิตย์ ที่มี `date` (ตามต้นแบบ)

### 5.3 `POST /roster/flights/week-view`
สัปดาห์ (8 heatmap · 10 timeline)

**Request:** `{ "filter": FlightFilter /* 7 วัน */, "mode": "HEATMAP", "cellMetric": "AIRCRAFT_ON_GROUND" }`
- `mode`: `HEATMAP` | `TIMELINE` · `cellMetric` (heatmap "แสดงในช่อง"): `AIRCRAFT_ON_GROUND` | `CS_REQUIRED` | `MECH_REQUIRED`

**Response**
```jsonc
{
  "dateFrom": "2026-11-16", "dateTo": "2026-11-22",
  "cards": {
    "flights": { "total": 321, "airlines": 19 },
    "shortCs48h":   { "count": 10, "notYetPlanned": 214, "drilldown": {} },   // 48 ชม. ข้างหน้า
    "shortMech48h": { "count": 6,  "notYetPlanned": 211, "drilldown": {} },
    "dataIncomplete": { "count": 40, "drilldown": { "view": "DATA_ISSUES" } }
  },
  "days": [{
    "date": "2026-11-17", "isToday": true, "flights": 47,
    "staffingState": "SHORT",                       // ALL_COVERED | SHORT | NOT_YET_PLANNED
    "short": { "cs": 2, "mech": 1 },
    "peak": { "hour": 0, "aircraftOnGround": 13 },
    "cells": [{ "hour": 0, "value": 5, "coverage": "COVERED" }],   // HEATMAP · coverage: COVERED|PARTIAL|SEVERE|NOT_YET_PLANNED
    "hourlyByFamily": [{ "hour": 0, "byFamily": { "A320_FAMILY": 3 } }],   // TIMELINE แถบบน
    "flights": [ /* FlightRow[] · TIMELINE เท่านั้น · carriedOver = แถบจาง */ ]
  }],
  "insights": {
    "weeklyPeak": { "hourFrom": 20, "hourTo": 23, "maxAircraft": 9, "at": { "date": "2026-11-20", "hour": 21 }, "csRequiredAtMax": 7 },
    "mustStaffFirst": [{ "date": "2026-11-18", "hourFrom": 19, "hourTo": 23, "shortCs": 8, "shortMech": 5 }],
    "shiftCapacity": [{ "shiftCode": "N", "cs": 5, "shortfallAtPeak": 2, "nightsAffected": 4, "nightsTotal": 7 }]
  },
  "facets": { /* Facets */ }
}
```
**กติกา**
- "ยังไม่ถึงรอบจัด" (`NOT_YET_PLANNED`) = วันที่ยังไม่มี assignment ระดับใดเลย (นอกช่วงคาดการณ์ 30 วัน หรือยังไม่มีตาราง publish) ★ นิยาม
- `coverage` ของช่องรายชั่วโมง: PARTIAL / SEVERE ★ เกณฑ์ (ต้นแบบ "ขาดบางส่วน / ขาดมาก")
- "ส่งให้ Auto-roster" ใน insights เป็นลิงก์ไปไฟล์ `02` ไม่มี endpoint ในไฟล์นี้

### 5.4 `POST /roster/flights/realtime-board`
ตารางเวลาจริง 3 กลุ่ม (9 / 9-EN)

**Request**
```jsonc
{ "filter": { /* FlightFilter · dateFrom = วันนี้ */ }, "range": "TODAY", "includeCompleted": false, "includeNextDaySummary": true }
```
`range` ("ช่วงวัน"): `TODAY` | `TODAY_TOMORROW` | `CUSTOM` (ใช้ dateFrom / dateTo)

**Response**
```jsonc
{
  "serverNow": "2026-11-17T05:20:00Z", "dataVersion": "...",
  "aogSyncedAt": "2026-11-16T23:00:00Z", "etaLive": true,
  "chips": { "shortCs": 2, "shortMech": 3, "awaitingThf": 1 },
  "completed": { "count": 18, "rows": [] },          // rows ว่างเมื่อ includeCompleted = false
  "groups": [
    { "phase": "AWAITING_THF", "sortedBy": "atd", "rows": [ /* FlightRow[] */ ] },
    { "phase": "ON_GROUND", "sortedBy": "etd_or_std", "rows": [] },
    { "phase": "INCOMING", "sortedBy": "eta_or_sta", "rows": [] }
  ],
  "nextDay": { "date": "2026-11-18", "flights": 46, "shortCs": 8, "shortMech": 5 },   // แถวพับ "พรุ่งนี้"
  "facets": { /* Facets */ }
}
```
**กติกา:** แถวในกลุ่ม ON_GROUND ที่จอดข้ามคืนแสดง assignee แยก `RECEIVE` / `RELEASE` · เที่ยว `AWAITING_THF` ค้างบนสุดจนแนบ · เมื่อ `range = TODAY` เครื่องที่จอดยกไปวันถัดไปยังอยู่ในกลุ่ม ON_GROUND

### 5.5 `POST /roster/flights/station-summary`
แถบสรุปบนหน้า 12 และรายการสถานีใน dropdown

**Request:** `{ "filter": FlightFilter }`
**Response:** `{ "all": { "flights": 96, "shortCs": 5, "shortMech": 2 }, "stations": [{ "stationCode": "BKK", "name": "Suvarnabhumi", "status": "ACTIVE", "goLiveDate": null, "timezone": "Asia/Bangkok", "flights": 47, "shortCs": 2, "shortMech": 1 }] }`
**กติกา:** รายชื่อสถานีเฉพาะที่ผู้ใช้มีสิทธิ์ (ไฟล์ 00 §8 `GET /roster/stations`) · สถานี `SETUP` / `PENDING_APPROVAL` คืน `flights: null`

### 5.6 `POST /roster/flights/people-view`
มุมมองตามคน (12a) — "วันนี้ใครทำ B737 / A350"

**Request**
```jsonc
{ "date": "2026-12-17", "stationCodes": [], "aircraftTypeCodes": ["B737"], "aircraftFamilyCodes": [],
  "positions": ["CS","MECH"], "restrictAssignmentsToFilter": true }   // "กรองในตาราง"
```
**Response**
```jsonc
{
  "summary": { "staff": 7, "flights": 7, "stations": 2, "unstaffedFlights": 1 },
  "stations": [{
    "stationCode": "BKK", "staffCount": 5, "flightCount": 5,
    "staff": [{
      "staff": { /* StaffRef */ }, "licenseNo": "66-B1-1077",      // ตามสิทธิ์ดูข้อมูลบุคคล
      "positionLabel": "CS_B1", "shift": { "code": "D", "start": "07:00", "end": "19:00" },
      "assignments": [{ "flightId": 1, "label": "MH710", "registration": "9M-XXB", "aircraftTypeCode": "B737",
                        "start": "2026-12-17T05:40:00Z", "duty": "CRS", "segmentKind": "FULL",
                        "isOvernight": false, "outsideFilter": false }]
    }],
    "unstaffed": [{ "flightId": 9, "label": "XD711", "aircraftTypeCode": "A350", "start": "...",
                    "missingRequirement": { "role": "B1", "aircraftTypeCode": "A350" },
                    "blockedCandidates": [{ "staff": { /* StaffRef */ }, "reasonRuleCode": "IN_TRAINING", "params": { "until": "2026-12-17" } }] }]
  }]
}
```
**กติกา:** `duty`: `CRS` (B1 เซ็น) | `B2` | `MECH` | `CS_AS_MECH` · `outsideFilter = true` เมื่อ `restrictAssignmentsToFilter = false` และเที่ยวนั้นไม่ตรงแบบเครื่องที่กรอง (ต้นแบบ "— ไม่อยู่ในตัวกรอง") · ช่วง LT ของแต่ละสถานีคิดแยก
**Audit:** การเรียกที่คืนเลขใบอนุญาตถือเป็นการเปิดดูข้อมูลส่วนบุคคล → บันทึก audit แบบสรุป (★ ยืนยันกับ PDPA)

### 5.7 `POST /roster/flights/facets`
ใช้เมื่อเปิด dropdown สายการบิน / แบบเครื่อง ก่อนกด "ใช้" (6a) · Request `{ "filter": FlightFilter }` · Response `Facets` + `matchingFlights` (จำนวนเที่ยวถ้าใช้ตัวกรองนี้ · "ใช้ (132 เที่ยว)")

### 5.8 `POST /roster/flights/export`
**Request:** `{ "view": "TABLE"|"STATIONS"|"PEOPLE", "filter": FlightFilter, "language": "th"|"en", "timeBasis": "LT"|"UTC" }`
**Response:** ไฟล์ xlsx (stream · `Content-Disposition`) หรือ `{ "fileUrl", "expiresAt" }` ถ้าเป็นงาน async (★ ขนาดข้อมูล)
**กติกา:** ต้องมี `canExport` ของ menuCode · ข้อกำหนด §12 เลือกภาษาตอนส่งออก · ชื่อคนตามสิทธิ์ · **Audit:** บันทึกการส่งออก (ตัวกรอง, จำนวนแถว)

### 5.9 `POST /roster/flights/week-summary` (โหมดนำเสนอ · 11)
read model ที่ต่างจาก week-view: ไม่มีชื่อคนและไม่มีรายเที่ยว · ใช้สำหรับผู้บริหาร / ลิงก์แชร์

**Request:** `{ "stationCode": "BKK", "dateFrom": "2026-11-16", "dateTo": "2026-11-22", "topAirlines": 6 }`

**Response**
```jsonc
{
  "totals": { "flights": 321, "avgPerDay": 46, "airlines": 19, "topAirlinesShare": 0.69 },
  "maxOnGround": { "aircraft": 15, "date": "2026-11-18", "hour": 22 },
  "densePeriod": { "hourFrom": 20, "hourTo": 24, "avgAircraft": 8.6 },
  "dailyByAirline": [{ "date": "2026-11-16", "total": 52, "byAirline": { "MMA": 7, "AIC": 8, "OTHER": 12 } }],
  "airlineTotals": [{ "code": "MMA", "flights": 43 }, { "code": "OTHER", "flights": 95 }],
  "hourlyOnGround": { "perDay": [{ "date": "2026-11-16", "values": [5,5,4 /* 24 ค่า */] }], "average": [/* 24 ค่า */] },
  "insights": [
    { "code": "DENSE_PERIOD_DAILY", "params": { "hourFrom": 20, "hourTo": 24 } },
    { "code": "HEAVIEST_DAY", "params": { "date": "2026-11-18", "aircraft": 15, "hour": 22 } },
    { "code": "SHIFT_CAPACITY_VS_PEAK", "params": { "shiftCode": "N", "cs": 5, "mech": 4, "csRequiredAtPeak": 7, "mechRequiredAtPeak": 6 } }
  ]
}
```
**กติกา:** `insights` ส่งเป็นรหัส + ตัวเลข (frontend แปล) · ข้อ 3 ต้นแบบระบุ "[ดึงจาก roster จริง]" → server ดึงจำนวน CS / Mech ในกะจากตารางที่ publish (ไม่มีตาราง = ไม่ส่งข้อนี้) · ส่งออก PDF: สมมติฐาน frontend พิมพ์หน้า (print stylesheet) ไม่ต้องมี endpoint (★ §10 Q12)

### 5.10 `POST /roster/flights/week-summary/share-links`
**Request:** `{ "stationCode": "BKK", "dateFrom": "...", "dateTo": "...", "expiresInDays": 7 }`
**Response:** `{ "token": "…", "url": "/roster/share/…", "expiresAt": "…" }` · เปิดลิงก์แล้วคืนข้อมูลแบบ #12 เท่านั้น (ไม่มีชื่อคน)
**Audit:** บันทึกการสร้าง / ยกเลิกลิงก์ · ★ นโยบายลิงก์ภายนอก SSO (§10 Q12)

---

## 6. รายละเอียดเที่ยวบินและการแก้ข้อมูลเที่ยวบิน

### 6.1 `GET /roster/flights/{flightId}`
แผงรายละเอียด (6)

**Response**
```jsonc
{
  "row": { /* FlightRow */ },
  "aircraft": {
    "registration": "A5-XXA", "aircraftTypeCode": "A319", "engineCode": "CFM56-5B",
    "registrationCountry": { "prefix": "A5", "countryName": "Bhutan", "approvalRequired": true, "orgApprovalValid": true },
    "stand": "112", "flightCategory": "INTERNATIONAL"
  },
  "times": {                                       // ตาราง Scheduled / Estimated / Actual (UTC)
    "arrival":   { "scheduled": "...", "estimated": "...", "actual": null, "estimatedSource": "AOG" },
    "departure": { "scheduled": "...", "estimated": "...", "actual": null, "estimatedSource": "PLATFORM" },
    "groundMinutes": 490,
    "shiftsCovered": [{ "shiftCode": "N", "date": "2026-12-17" }]
  },
  "manning": {                                     // ManningStandard ที่เลือกได้ (เจาะจงสุดก่อน · ไฟล์ 00 §7.3)
    "standard": { /* ManningStandard */ },
    "contract": { "contractRef": "DRK-LINE-BKK", "airlineCode": "DRK", "scopeLabel": "Night-stop Daily check", "estimatedManHours": 3.5, "coversAircraftTypes": ["A319","A320"] },
    "isOrgDefault": false
  },
  "segments": [{                                   // WorkSegment + คน
    "segment": { /* WorkSegment */ },
    "shiftCode": "N", "sameShiftAsReceive": true,
    "slots": [{
      "role": "B1",                                // แถว "CS (B1)" "B2" "Mech"
      "requirementLabel": { "aircraftTypeCode": "A319", "customerAuthAirline": "DRK" },
      "assignment": null,                          // Assignment | null (ว่าง)
      "staff": null,                               // StaffRef
      "warnings": []                               // CheckResult.items ของคนในช่อง (เช่น overlap กับ MH797 30 นาที)
    }]
  }],
  "staffingDeadline": { "shortRoles": ["CS"], "minutesUntilStart": 699 },   // "ขาด CS · อีก 11 ชม. 39 นาที"
  "dayExceptions": [ /* FlightDayException[] (§6.3) */ ],
  "serviceStatusProposal": null,                   // ServiceStatusProposal (§6.6)
  "thf": { "attached": false, "lineMaintenancesId": null, "thfNo": null, "attachedAt": null, "attachedBy": null },
  "mroTasks": null,                                // แท็บ "เครื่อง & งาน MRO" ★ ยังไม่มีแหล่ง (§10 Q9)
  "sourceInfo": { "source": "AOG", "sourceLabel": "DRK (Excel)", "syncedAt": "...", "lastEditedBy": { /* StaffRef */ }, "lastEditedAt": "..." },
  "permissions": {                                 // ให้ frontend ซ่อน/แสดงปุ่ม (server ยังตรวจซ้ำ)
    "canAssign": true, "canEditOps": true, "canAttachThf": true, "canConfirmServiceStatus": true,
    "withinEditWindow": true                       // §1.4
  },
  "rowVersion": 12
}
```
**กติกา:** จอดข้ามคืน → 2 segment (`RECEIVE`, `RELEASE`) · ไม่สร้าง segment ของวันกลาง (ข้อกำหนด §5.1) · ถ้า RELEASE อยู่กะเดียวกับ RECEIVE ระบบเสนอคนเดิม · ต่างกะ เสนอคนกะถัดไปและตั้ง `handoverRequired` (ดู #28) · แท็บ "ประวัติ" ใช้ audit search ของ `06` (`entity: "FLIGHT"`, `entityId`)

**Error:** 403 `FORBIDDEN` · 404 `NOT_FOUND`

### 6.2 `PUT /roster/flights/{flightId}/ops`
แก้ ETA / ATA / ETD / ATD / สถานะ / หมายเหตุ (dialog "แก้ไขข้อมูลเที่ยวบิน" ใน 9 · ปุ่มบันทึกใน 6)

**ใครเรียกได้:** PL · SM◐ · SL◐ (SL ภายในขอบเขต §1.4)

**Request**
```jsonc
{
  "rowVersion": 12,
  "eta": "2026-11-17T05:01:00Z",     // ส่งเฉพาะ field ที่แก้ · null = ล้างค่าที่หน้างานแก้ (กลับไปใช้ค่า AOG)
  "ata": null, "etd": null, "atd": null,
  "airlineStatusForDay": "CANCEL",   // ตัวเลือกในต้นแบบ: CURRENT | PLANNING | DISCUSSING | CANCEL · บันทึกเป็นข้อยกเว้นเฉพาะวัน (§6.3)
  "note": "Bleed fault reported by crew",
  "reason": { "code": "OPS_UPDATE", "text": "" },   // บังคับเมื่อเปลี่ยนสถานะ ★
  "overrideReasons": [],
  "dryRun": true
}
```
**Response**
```jsonc
{
  "row": { /* FlightRow หลังแก้ */ },
  "recheck": {                                     // ตรวจซ้ำคนที่ assign (ต้นแบบ "ETA 12:01 → ช่างที่ assign ยังอยู่ในกะ D และไม่ทับงาน ✓")
    "checkResult": { /* CheckResult รวม · gate 1, 2, 6 */ },
    "impacts": [ /* Impact[] เช่น NEW_CONFLICT กับเที่ยวอื่นของคนเดียวกัน */ ]
  },
  "segmentsShifted": [{ "segmentId": 1, "startAt": "...", "endAt": "..." }],
  "rowVersion": 13
}
```
**กติกา**
- แก้เวลา → คำนวณช่วงงานใหม่ (ตาม window ของ manning standard) → ตรวจ gate 1, 2, 6 ของทุกคนใน segment
- ผลตรวจ `BLOCK` **ไม่ห้ามบันทึกเวลา** (เวลาเป็นข้อเท็จจริง) แต่ assignment ที่ติดจะถูกตั้ง `checkSeverity: BLOCK` และสร้าง action `SHORT_FLIGHT` / แจ้งให้เปลี่ยนคน (ต้นแบบ 9b "สาเหตุ: PR730 เลื่อน ETD…ระบบจึงแจ้งให้เปลี่ยน CS ของ 5J931") → ★ ยืนยันพฤติกรรมนี้ (§10 Q6)
- ATD ก่อน ATA, ATA ในอนาคตเกิน X นาที → 400 `VALIDATION_FAILED`
- `atd` ถูกตั้ง + มี THF → phase เปลี่ยนเป็น `COMPLETED` อัตโนมัติ
- ค่าเวลาเก็บใน `opsOverride` ของ Platform (§1.6) ไม่เขียนกลับ AOG
- `airlineStatusForDay` เปลี่ยนเฉพาะวันนั้น (สร้าง `FlightDayException` field `airlineStatus`) · ถ้าเป็น `CANCEL` → assignments ของเที่ยวถูกปล่อย (สร้าง `AssignmentChange` type `REMOVE`) และแจ้งคนที่ได้รับผล

**Audit:** ก่อน/หลังทุก field · เหตุผล · ผลตรวจซ้ำ
**Notification:** คนที่ assign ไว้เมื่อเวลาเปลี่ยนจนเกิด conflict หรือเที่ยวถูกยกเลิก (ช่องทางตามข้อกำหนด §10 "เที่ยวที่ได้รับ เปลี่ยน สลับ ไม่ให้บริการ" = หน้าเว็บ + LINE เฟส 1)
**Error:** 400 `VALIDATION_FAILED` · 403 `FORBIDDEN` / `OUTSIDE_DUTY_WINDOW` · 404 · 409 `VERSION_CONFLICT`

### 6.3 ข้อยกเว้นรายวัน `POST /roster/flight-day-exceptions` · `DELETE /roster/flight-day-exceptions/{id}`
ข้อกำหนด §5.1: การเปลี่ยนที่ทราบในวันนั้นเก็บต่อเที่ยวบินวันนั้น แผนไม่เปลี่ยน · หลายวันบันทึกเป็นช่วง · ป้าย "เปลี่ยนเฉพาะวันนี้"

```ts
FlightDayException {                               // แทน Flight.dayException (object เดียว) ในไฟล์ 00 → §9
  id; stationCode; seriesKey: { airlineCode; arrivalFlightNo; departureFlightNo };
  dateFrom; dateTo;                                // วัน LT · วันเดียว = dateFrom = dateTo
  changes: { field: "aircraftTypeCodes"|"registration"|"sta"|"std"|"airlineStatus"|"serviceStatus"|"workType"|"stand"; oldValue; newValue }[];
  reason: { code; text }; source: "PLATFORM"; rowVersion;
}
```
**Request (POST):** `{ "flightId": 101, "dateFrom": "2026-12-17", "dateTo": "2026-12-19", "changes": [{ "field": "workType", "newValue": "NIGHTSTOP" }], "reason": { "code": "CUSTOMER_REQUEST", "text": "" }, "dryRun": true }`
**Response:** `{ "exception": FlightDayException, "affectedFlights": [{ "flightId", "date" }], "recheck": { "checkResult", "impacts" } }`
**กติกา:** ช่วงวันใช้กับเที่ยวของ series เดียวกันในสถานีเดียวกัน · การเปลี่ยนที่กระทบ manning (แบบเครื่อง, workType) → คำนวณ segment / requirement ใหม่และตรวจคนซ้ำ · แบบเครื่องเปลี่ยนจนนอกสัญญา → ไม่เปลี่ยน serviceStatus ทันที แต่สร้าง `ServiceStatusProposal` (§6.6) · DELETE ต้องมี `reason` ใน body (★ ใช้ `POST .../{id}/cancel` แทนถ้า gateway ไม่รับ body ใน DELETE)
**สิทธิ์:** PL · SM◐ · SL◐ (SL ภายในขอบเขต §1.4 · ช่วงวันเกินขอบเขต → `OUTSIDE_DUTY_WINDOW`)
**Audit:** ทุกการสร้าง / ยกเลิก · **Error:** 400 · 403 · 404 · 409 `VERSION_CONFLICT`

### 6.4 THF: `GET /roster/flights/{flightId}/thf-candidates` · `POST .../attach-thf` · `POST .../detach-thf`
THF **ใช้ระเบียนเดิมของ SAMS** (`lineMaintenances` / `thfNumber` / `mappingStatus` ที่ `/lineMaintenances/*` และ `/flight/listdata` ใช้อยู่) · roster ไม่สร้างที่เก็บ THF ใหม่ · การแนบใน roster = ผูกระเบียน THF ที่มีอยู่กับเที่ยวบิน และตั้ง `Flight.thfAttached = true`, `Flight.thfId = lineMaintenancesId`

**thf-candidates Response:** `{ "candidates": [{ "lineMaintenancesId": 8812, "thfNo": "BKK-26-12345", "registration": "RP-XXP", "createdAt": "...", "thfState": "DONE", "mappingStatus": "NONE", "matchScore": 0.95 }] }` — จับคู่จากทะเบียน + สถานี + ช่วงเวลาจอด

**attach-thf Request:** `{ "lineMaintenancesId": 8812, "rowVersion": 13 }` (หรือ `"thfNo"` ถ้าพิมพ์เลขเอง)
**attach-thf Response:** `{ "row": FlightRow, "rowVersion": 14 }`

**กติกา**
- ระเบียน THF ต้องเป็นสถานีเดียวกันและยังไม่ผูกกับเที่ยวอื่น (`mappingStatus` = `NONE`) ไม่เช่นนั้น 409 `INVALID_STATE` (`params.reason: "THF_ALREADY_MAPPED"`)
- แนบได้ก่อน ATD ไหม: ★ (ต้นแบบแสดงแนบในกลุ่ม "รอ THF" ซึ่งออกแล้ว) · สมมติฐาน: อนุญาตทุก phase ยกเว้น `INCOMING`
- ต้องใช้ mapping logic เดียวกับหน้า THF เดิม (สถานะ `MAPPED` / `LOCKED`) เพื่อไม่ให้ข้อมูลขัดกับ invoice / pre-invoice
- ต้นแบบ 9 มีช่อง "ลากไฟล์ PDF / รูปถ่าย" → ★ §10 Q7: อัปโหลดสแกน THF ไปที่ไฟล์แนบของระเบียน THF เดิม (`filePath` / `isFiles`) หรือต้องสร้าง THF ใหม่ · ไฟล์นี้**ไม่**นิยาม endpoint อัปโหลดจนกว่าจะได้คำตอบ
- `detach-thf` (`{ "reason": {...}, "rowVersion" }`): SM◐ เท่านั้น (สมมติฐาน) · ล็อก (`LOCKED`) แล้วถอดไม่ได้ → 409 `INVALID_STATE`

**สิทธิ์:** SM◐ · SL◐ (QA ดู · PL ไม่มีสิทธิ์แนบตาม §4)
**Audit:** แนบ / ถอด · **Error:** 403 · 404 · 409 `VERSION_CONFLICT` / `INVALID_STATE`

### 6.5 `POST /roster/flights` (เพิ่มเที่ยวบิน ad-hoc)
ต้นแบบ 7b มีปุ่ม "+ เพิ่มเที่ยวบิน" · ข้อกำหนดกำหนดให้ตารางบินเป็นของ AOG / Commercial (อ่านอย่างเดียว) แต่มี serviceStatus `AD_HOC` → สมมติฐาน: เพิ่มได้เฉพาะเที่ยว `AD_HOC` (`source: "PLATFORM"`) และระบบส่งรายการให้เจ้าของข้อมูลยืนยัน · ★ §10 Q8 (หรือใช้ `/flight/import-v2` เดิมแทน)
**Request:** `{ "stationCode", "airlineCode", "arrivalFlightNo", "departureFlightNo", "registration", "aircraftTypeCodes", "engineCode", "sta", "std", "workType", "stand", "reason": {...} }` · **Response:** `FlightRow` · **Audit** · **Error:** 400 · 403

### 6.6 ไม่ให้บริการเมื่อแบบเครื่องเปลี่ยน
`POST /roster/service-status-proposals/{proposalId}/confirm` · `POST .../reject`

```ts
ServiceStatusProposal {
  proposalId; flightId; date; detectedAt;
  trigger: { field: "aircraftTypeCodes"; oldValue; newValue; source: "AOG"|"PLATFORM" };
  contractCoversTypes: string[];                   // "สัญญา Scoot ครอบคลุม B787"
  proposed: "NOT_SERVICED";
  status: "PENDING"|"CONFIRMED"|"REJECTED"|"EXPIRED";
  affectedAssignments: { assignmentId; staff: StaffRef }[];
}
```
**ขั้นตอน (ข้อกำหนด §5.1):** ระบบตรวจพบแบบเครื่องนอกสัญญา → สร้าง proposal (ปรากฏใน actions #2 และแผง 6) → หัวหน้ากะยืนยัน → `serviceStatus = NOT_SERVICED` **เฉพาะวันนั้น** (บันทึกเป็น `FlightDayException`) · คืนคน (ปล่อย assignments) · ไม่นับ demand / SLA · แจ้ง Commercial · วันถัดไปตามแผน

**confirm Request:** `{ "reason": { "code": "TYPE_CHANGE_OUT_OF_CONTRACT", "text": "" }, "note": "" }`
**confirm Response:** `{ "row": FlightRow, "change": AssignmentChange /* type NOT_SERVICED_RELEASE */, "releasedStaff": [{ "staffId", "suggestion": Impact["suggestion"] }] }`
**reject Request:** `{ "reason": { "code": "...", "text": "ลูกค้าขอให้ทำ" } }` → เที่ยวยังให้บริการ (ad-hoc ตามคำขอ ★ §10 Q8)

**สิทธิ์:** SL◐ · SM◐ (★ Planner ยืนยันได้หรือไม่)
**Notification:** Commercial (ผู้รับต่อสถานี / สายการบิน ★) · ช่างที่ถูกคืน (ข้อความ "ไม่ให้บริการ" ตาม §10)
**Audit:** proposal + การยืนยัน / ปฏิเสธ + ผลตรวจ · **Error:** 403 · 404 · 409 `INVALID_STATE` (proposal ไม่ใช่ `PENDING`)

---

## 7. การจัดคน

### 7.1 `POST /roster/segments/{segmentId}/candidates`
รายชื่อผู้ที่จัดได้ / ไม่ผ่าน (6 "ผู้ที่จัดเป็น CS ได้", 9b "เลือก CS คนใหม่", 26 "คลิกชื่อเพื่อเปลี่ยนคน")

**Request**
```jsonc
{
  "role": "B1",                      // B1 | B2 | MECH | CS_AS_MECH
  "replacingAssignmentId": 5501,     // เมื่อเปลี่ยนคน: ตรวจโดยสมมติว่าคนเดิมออกแล้ว
  "level": "ACTUAL",                 // FORECAST | CONFIRMED | ACTUAL · มีผลต่อ gate 1 (ร่าง vs ตาราง publish)
  "includeIneligible": true,         // แสดง "ไม่ผ่านด่าน 3 คน (ดูเหตุผล)"
  "limit": 20
}
```
**Response**
```jsonc
{
  "eligible":   [ /* CandidateCheck[] เรียง rank · ว่างในกะเดียวกันก่อน */ ],
  "ineligible": [ /* CandidateCheck[] พร้อม checkResult ที่มี BLOCK */ ],
  "counts": { "eligible": 3, "eligibleWithOverlapWarn": 1, "ineligible": 3 },
  "csAsMechFallback": { "available": 1, "staff": [ /* CandidateCheck[] */ ], "csStillEnoughForCrs": true },   // เฉพาะ role = MECH และไม่มี Mech ผ่าน
  "noEligible": false                // gate 8 · true → frontend เสนอปุ่มเหตุด่วน (#24)
}
```
**กติกา:** แหล่งของ candidates ที่นี่ = `IN_SHIFT` เท่านั้น (คนอื่นใช้ #24) · `ineligible` แสดงเหตุผลข้อแรกที่ไม่ผ่านตามลำดับ gate · การเรียกนี้เป็นการอ่าน (ไม่บันทึก audit)
**Error:** 403 · 404 · 400 (role ไม่ตรงกับ requirement ของ segment)

### 7.2 `POST /roster/segments/{segmentId}/urgent-candidates`
เหตุด่วน: คนจาก 4 แหล่งเรียงตามลำดับ (ข้อกำหนด §5.4) · **ไม่มีเวรสแตนบาย**

**Request:** `{ "role": "B1", "neededFrom": "...", "neededTo": "...", "sources": ["IN_SHIFT","EXTEND_SHIFT_OT","OFF_DUTY_AVAILABLE","NEARBY_STATION"] }`

**Response**
```jsonc
{
  "tiers": [
    { "source": "IN_SHIFT", "candidates": [ /* CandidateCheck[] (ย้ายงาน) */ ], "emptyReason": null },
    { "source": "EXTEND_SHIFT_OT", "candidates": [], "emptyReason": "NO_SHIFT_ENDING_NEARBY" },
    { "source": "OFF_DUTY_AVAILABLE", "candidates": [ /* restMinutes · sideEffects: NEXT_SHIFT_REST_SHORT */ ] },
    { "source": "NEARBY_STATION", "candidates": [ /* staff.currentStationCode ต่าง · travel ★ */ ] }
  ],
  "responseTargetMinutes": 45          // เวลาตอบสนองที่กำหนด ★ ค่าต่อสถานี
}
```
**กติกา:** `EXTEND_SHIFT_OT` ตรวจกฎขยายกะ (≤ 16 ชม. ต้องอนุมัติ Senior Manager → `APPROVAL_REQUIRED`) · `OFF_DUTY_AVAILABLE` ตรวจพักและผลต่อกะถัดไป · `NEARBY_STATION` ต้นแบบระบุ "ถ้าเกิน 1 วัน" ★ §10 Q10 · การ**เรียก**คนจริงทำผ่านคำขอ `CALLOUT` / `OT` ใน `03` โดยส่ง `segmentId` และ `staffId` ที่เลือก

### 7.3 `POST /roster/flights/{flightId}/solver-proposals` · `POST /roster/solver-proposals/{proposalId}/apply`
"ข้อเสนอจาก solver" (6) · "ใช้ข้อเสนอ" (34, 26) · ข้อเสนออาจแตะเที่ยวอื่น (เช่น assign Chaiwat เป็น CS และย้าย MH797 ไปให้ Surasak เพื่อไม่ให้ชน)

**Request (สร้าง):** `{ "segmentIds": [], "maxProposals": 3, "maxFlightsTouched": 3 }` (ว่าง = ทุก segment ที่ขาดของเที่ยว)
**Response:** `{ "proposals": SolverProposal[] }` · ตัวแรก = แนะนำ · ที่เหลือ = "ทางเลือกอื่น (n)"

**Request (apply):** `{ "proposalToken": "…", "reason": { "code": "SOLVER", "text": "" }, "overrideReasons": [], "dryRun": false }`
**Response:** `{ "changes": AssignmentChange[], "rows": FlightRow[] }`
**กติกา:** apply ทำทุก operation แบบ atomic · ถ้า assignment ใดเปลี่ยนตั้งแต่สร้างข้อเสนอ (token ไม่ตรง rowVersion) หรือหมดอายุ → 409 `VERSION_CONFLICT` พร้อมข้อเสนอที่คำนวณใหม่ · ตรวจกฎซ้ำตอน apply (ผลอาจต่างจากตอนเสนอ) · SL ต้องอยู่ในขอบเขต §1.4 ทุกเที่ยวที่แตะ
**Audit / Notification:** เหมือน #27 / #28 ต่อ operation แต่ผูกด้วย `proposalId`

### 7.4 `POST /roster/assignments` (เพิ่มคน)
**Request**
```jsonc
{
  "segmentId": 9001, "staffId": 2001, "role": "B1",
  "level": "ACTUAL",                  // ระดับที่สร้าง: หน้างานวันนี้ = ACTUAL · ก่อนยืนยัน = CONFIRMED · Planner ปรับคาดการณ์ = FORECAST
  "reason": { "code": "ADDITIONAL_WORK", "text": "" },
  "note": "",
  "overrideReasons": [{ "ruleCode": "OVERLAP", "reasonCode": "DELAY_OVERLAP", "text": "ทับ 8 นาที" }],
  "dryRun": true
}
```
**Response:** `{ "assignment": Assignment, "checkResult": CheckResult, "impacts": Impact[], "change": AssignmentChange | null /* null เมื่อ dryRun */, "approvalRequestId": null }`

**กติกา**
- ผ่านด่าน 0–6 · `BLOCK` → 422 `RULE_BLOCKED` · `WARN` ไม่มีเหตุผลครบ → 422 `OVERRIDE_REASON_REQUIRED` · `APPROVAL_REQUIRED` (เช่นทับเกิน 15 นาที) → สร้าง assignment สถานะรออนุมัติ (`Assignment.approvalStatus = "PENDING_APPROVAL"` · field ใหม่ §9) และคำขอใน `03` (`approvalRequestId`) · ผู้อนุมัติ ★ §10 Q4
- เพิ่มเกิน requirement ได้ (เช่นงานเพิ่ม) แต่ต้องมีเหตุผล (สมมติฐาน)
- `CS_AS_MECH` ได้เฉพาะเมื่อไม่มี Mech ผ่านใน segment นั้น และ CS ที่เหลือในกะยังพอเซ็น CRS
- OJT: ★ §10 Q11 (ต้นแบบแสดง OJT "ติดตาม" แต่ `Assignment.role` ไม่มีค่า OJT)

**Audit:** รายการเดียวต่อการเพิ่ม พร้อม CheckResult และ `ruleSetVersion`
**Notification:** คนที่ได้รับงาน (หน้าเว็บ + LINE เฟส 1) · สร้าง `AssignmentChange` ที่ต้องรับทราบ
**Error:** 400 · 403 / `OUTSIDE_DUTY_WINDOW` · 404 · 409 `VERSION_CONFLICT` · 422 `RULE_BLOCKED` / `OVERRIDE_REASON_REQUIRED`

### 7.5 `POST /roster/assignments/{assignmentId}/reassign` (เปลี่ยนคน · 9b)
**Request**
```jsonc
{
  "rowVersion": 4,
  "newStaffId": 2010,
  "reason": { "code": "DELAY_OVERLAP", "text": "" },   // หมวดจาก GET /roster/lookups/reason-codes?context=REASSIGN
  "note": "",
  "handover": { "note": "Daily check 60% done" },       // บังคับเมื่อเริ่มงานแล้ว (ดูกติกา)
  "applySuggestionsForReleased": false,                // true = ทำตามข้อเสนอให้คนที่ถูกปล่อยด้วย (เช่นให้รับ PR732)
  "overrideReasons": [],
  "dryRun": true
}
```
**Response**
```jsonc
{
  "before": { /* Assignment */ }, "after": { /* Assignment */ },
  "checkResult": { /* CheckResult ของคนใหม่ */ },
  "impacts": [                                  // "ผลต่อเที่ยวอื่น"
    { "staffId": 2010, "flightId": 120, "effect": "STILL_OK", "params": { "gapMin": 30 } },
    { "staffId": 2003, "flightId": 101, "effect": "RELEASED",
      "suggestion": { "action": "ASSIGN", "segmentId": 9100, "flightId": 130, "role": "B1" } }
  ],
  "noOtherFlightBecomesShort": true,
  "handoverRecorded": false,
  "change": { /* AssignmentChange type REASSIGN */ }
}
```
**กติกา**
- ตรวจคนใหม่ด้วยด่านชุดเดียวกับ #27 · ตรวจผลต่อเที่ยวอื่นของ**ทั้งคนเดิมและคนใหม่**
- "เริ่มงานแล้ว" = เวลาปัจจุบัน ≥ `segment.startAt` (สมมติฐาน ★ §10 Q6) → ต้องมี `handover` และระบบบันทึกการส่งมอบงาน
- คนเซ็น CRS คือคนที่ปล่อยเครื่องจริง → assignment ของ segment `RELEASE` / `FULL` ณ เวลา ATD เป็นตัวอ้างอิง (ข้อมูลให้รายงาน · ระบบไม่เซ็นแทน)
- ไม่มีใครผ่าน → frontend เปิด #24

**Audit:** รายการเดียว: ใครเปลี่ยน เมื่อไร เที่ยวไหน จากใครเป็นใคร เหตุผล ผลตรวจ ณ เวลานั้น + handover
**Notification:** คนเดิม (ถูกปล่อย) และคนใหม่ (ได้รับงาน) ทันที · ต้องรับทราบ
**Error:** เหมือน #27 + 409 `INVALID_STATE` (assignment ถูกยกเลิกแล้ว)

### 7.6 `POST /roster/assignments/swap` (สลับคนระหว่างสองเที่ยว · 9a)
**Request**
```jsonc
{
  "flightIdA": 101, "flightIdB": 130,
  "pairs": [                                   // แต่ละคู่ = สลับคนในตำแหน่งเดียวกัน · "สลับ CS 1 คู่"
    { "assignmentIdA": 5501, "assignmentIdB": 5620, "rowVersionA": 4, "rowVersionB": 2 }
  ],
  "reason": { "code": "AOG", "text": "Phaisal ช่วย AOG หลุม 112" },
  "note": "",
  "overrideReasons": [],
  "dryRun": true
}
```
**Response**
```jsonc
{
  "pairs": [{
    "assignmentIdA": 5501, "assignmentIdB": 5620, "role": "B1",
    "aToB": { "staff": { /* StaffRef */ }, "checkResult": { /* ... */ } },
    "bToA": { "staff": { /* StaffRef */ }, "checkResult": { /* ... */ } },
    "swappable": true
  }],
  "unswappableRoles": [                         // ตำแหน่งที่สลับไม่ได้ พร้อมเหตุ (ต้นแบบ: ถ้าสลับ Mech → ทับ 6E1213 · ฝั่ง B ไม่มี Mech ให้แลก)
    { "role": "MECH", "reasonCodes": ["OVERLAP", "NO_COUNTERPART"], "checkResult": { /* ... */ } }
  ],
  "impacts": [ /* Impact[] ของทั้งสองคน */ ],
  "noOtherFlightBecomesShort": true,
  "change": { /* AssignmentChange type SWAP · 1 รายการ */ }
}
```
**กติกา:** ตรวจ**ทั้งสองทิศพร้อมกัน**ด้วยด่านชุดเดียวกับ assign (ข้อกำหนด §5.4) โดยสมมติว่าการสลับเกิดแล้ว · คู่ใดไม่ผ่าน (`BLOCK`) → ทั้งคำขอ 422 `RULE_BLOCKED` (ไม่สลับบางส่วน) · dryRun ใช้ส่ง `pairs` ว่างเพื่อให้ server เสนอคู่ที่สลับได้ทุกตำแหน่ง (สมมติฐาน) · สองเที่ยวต้องอยู่สถานีเดียวกัน
**Audit:** **รายการเดียว** (ใครสลับ เมื่อไร เที่ยวไหน จากใครเป็นใคร เหตุผล ผลตรวจ) · ชั่วโมงและความเป็นธรรมของทั้งสองคนคำนวณใหม่
**Notification:** ทั้งสองคนทันที
**Error:** 400 (เที่ยวต่างสถานี · role ไม่ตรงกัน) · 403 / `OUTSIDE_DUTY_WINDOW` · 409 `VERSION_CONFLICT` · 422

### 7.7 `POST /roster/assignments/{assignmentId}/remove`
**Request:** `{ "rowVersion": 4, "reason": { "code": "...", "text": "" }, "dryRun": true }`
**Response:** `{ "segmentStaffingAfter": StaffingSummary, "impacts": Impact[], "change": AssignmentChange }`
**กติกา:** ถ้าเอาออกแล้วเที่ยวขาดคน → `WARN` (`FLIGHT_BECOMES_SHORT`) ต้องมี overrideReason · เริ่มงานแล้วต้องมี handover (เหมือน #28)
**Audit / Notification:** คนที่ถูกเอาออก · **Error:** เหมือน #28

### 7.8 คาดการณ์ 30 วัน `POST /roster/assignments/forecast/runs` · `GET .../runs/{runId}`
ระดับ 1 ของ assign 3 ระดับ (ข้อกำหนด §5.4) — ระบบสร้างเอง

**กติกา**
- job ประจำ (สมมติฐาน: ทุกคืน + เมื่อ publish ตาราง / ตารางบินเปลี่ยน) สร้าง assignment `level: FORECAST` ล่วงหน้า 30 วันตามตาราง publish ล่าสุด
- **ไม่เขียนทับ** assignment ระดับ `CONFIRMED` / `ACTUAL`
- endpoint สั่งรันใหม่: PL เท่านั้น · `{ "stationCode": "BKK", "dateFrom": "...", "dateTo": "..." }` → `{ "runId", "status": "QUEUED" }` · GET คืน `{ status: "QUEUED"|"RUNNING"|"DONE"|"FAILED", "createdAssignments", "unfilledSegments", "finishedAt" }`
- forecast ไม่แจ้งช่าง (แจ้งเมื่อยืนยัน · สมมติฐาน)

### 7.9 ยืนยัน assign ต้นช่วงทำงาน (26)
ระดับ 2: หัวหน้ากะยืนยัน**วันแรกของช่วงทำงาน**ก่อน briefing

**`GET /roster/assign-confirmations?stationCode=BKK&teamId=`**
```jsonc
{ "blocks": [{
    "blockId": 77, "teamId": 1, "teamName": "A", "dateFrom": "2026-12-17", "dateTo": "2026-12-20",
    "pattern": ["D","D","N","N"],
    "status": "PENDING",            // NOT_DUE | PENDING | OVERDUE | CONFIRMED | PARTIAL (ยืนยันเฉพาะวัน)
    "dueAt": "2026-12-16T23:45:00Z",  // เวลา briefing ★ ค่าต่อสถานี / กะ
    "openIssues": 2, "confirmedAt": null, "confirmedBy": null
}] }
```
SL เห็นทีมตัวเองเป็นค่าเริ่มต้น (ส่ง `teamId`) · PL เห็นทุกทีม

**`GET /roster/assign-confirmations/{blockId}`**
```jsonc
{
  "block": { /* แถวด้านบน */ }, "shiftLead": { /* StaffRef */ },
  "days": [{
    "date": "2026-12-17", "shiftCode": "D", "shiftStart": "07:00", "shiftEnd": "19:00",
    "flights": 8, "assignedFlights": 7, "issues": 1, "changedFromForecast": 3, "dayStatus": "ISSUES",   // READY | ISSUES | CONFIRMED
    "rows": [{
      "row": { /* FlightRow */ },
      "slots": [{ "role": "B1", "assignmentId": 5501, "staff": { /* StaffRef */ },
                  "forecastStaff": { /* StaffRef · "เดิม: สมชาย ร." */ }, "changedFromForecast": true }],
      "statusCode": "ADJUSTED",     // READY | TIME_CHANGED | ADJUSTED | SHORT | WARN
      "params": { "oldSta": "...", "newSta": "...", "etdDelayMin": 20 },
      "ojtFollowing": [{ /* StaffRef */ }]
    }]
  }],
  "issues": [{                       // "ต้องจัดการก่อนยืนยัน"
    "issueId": "short:101:MECH", "date": "2026-12-17", "type": "SHORT_FLIGHT",   // SHORT_FLIGHT | QUALIFICATION_EXPIRING | RULE_WARN
    "params": { "flightId": 101, "role": "MECH" },
    "suggestion": { "proposalId": 31, "proposalToken": "…", "kind": "SOLVER" }   // หรือ kind: "REQUEST_OFF_DUTY" (ส่งคำขอ → 03)
  }],
  "perPersonCounts": [{ "staff": { /* StaffRef */ }, "noteCodes": ["SHIFT_LEAD"], "byDate": { "2026-12-17": 3, "2026-12-18": 2 } }]
}
```

**`POST /roster/assign-confirmations/{blockId}/confirm`**
```jsonc
{ "scope": "BLOCK",                  // BLOCK = "ยืนยันทั้งช่วงและแจ้งทีม" · DAY = "ยืนยันเฉพาะวันนี้"
  "date": "2026-12-17",              // เมื่อ scope = DAY
  "overrideReasons": [], "note": "" }
```
**Response:** `{ "block": {...}, "confirmedAssignments": 30, "change": AssignmentChange /* CONFIRM_BLOCK */ }`

**กติกา**
- ยืนยัน = เปลี่ยน assignment ของช่วง / วันนั้นจาก `FORECAST` → `CONFIRMED` (ตรวจกฎซ้ำทั้งหมด)
- มี issue ที่เป็น `BLOCK` → 422 `RULE_BLOCKED` · `SHORT_FLIGHT` ที่ยังไม่แก้: ★ ยืนยันได้หรือไม่ (ต้นแบบแสดง "ต้องจัดการก่อนยืนยัน") → สมมติฐาน: ยืนยันได้พร้อม overrideReason
- หลังยืนยันแก้ได้ระหว่างกะผ่าน #27–#30 และต้องใส่เหตุผล
- ยืนยันแล้วส่งรายการเที่ยวของแต่ละคนให้ช่าง (หน้าเว็บงานของฉัน · ต้นแบบเขียน "แอปมือถือ" แต่แอปช่างพักไว้ตามข้อกำหนด §10)
- เลยกำหนด → `status: OVERDUE` และ action `ASSIGN_CONFIRM_OVERDUE` (#2)

**สิทธิ์:** SL◐ ของทีมนั้น · ★ PL / SM ยืนยันแทนได้หรือไม่ (§10 Q2)
**Audit:** การยืนยันพร้อมรายการที่เปลี่ยนจากคาดการณ์ · **Notification:** ทุกคนในทีมที่มี assignment
**Error:** 403 · 404 · 409 `INVALID_STATE` (ยืนยันแล้ว / ยังไม่ถึงช่วง) · 422

---

## 8. การแจ้ง การรับทราบ และการอัปเดตอัตโนมัติ

### 8.1 `POST /roster/assignment-changes/search`
**Request:** `{ "stationCode": "BKK", "date": "2026-12-17", "onlyUnacknowledged": true, "onlyOverdue": false, "page": 1, "perPage": 50 }`
**Response:** `AssignmentChange[]` (+ paging) · ใช้กับตัวเลข "ยังไม่รับทราบ" และ action `UNACKNOWLEDGED_OVERDUE`

### 8.2 `POST /roster/assignment-changes/{changeId}/mark-notified`
ช่วงนำร่องหัวหน้ากะคัดลอกข้อความ LINE ไปส่งเอง แล้วกด "บันทึกว่าแจ้งแล้ว" (ข้อกำหนด §10)
**Request:** `{ "staffId": 2003, "channel": "LINE_MANUAL", "note": "" }` · **Response:** `AssignmentChange`
**กติกา:** ข้อความ LINE frontend สร้างจากรหัสและ params (API ไม่ส่งข้อความแปล · ไฟล์ 00 §2) ตามภาษาของผู้รับ · บันทึกนี้**ไม่ใช่**การรับทราบ
**สิทธิ์:** SL◐ · SM◐ · **Audit:** ใช่

### 8.3 `POST /roster/assignment-changes/{changeId}/acknowledge`
**ใครเรียกได้:** ช่างที่อยู่ใน `recipients` เท่านั้น (จากหน้าเว็บงานของฉัน · `03`)
**Request:** `{ "staffId": 2003 }` (server ตรวจว่าเป็นผู้ใช้ปัจจุบัน) · **Response:** `{ "acknowledgedAt": "..." }`
**กติกา:** `ackDueAt` = เวลาแจ้ง + เกณฑ์ต่อสถานี (ต้นแบบ 30 นาที ★) · เรียกด่วน: ข้อกำหนด §10 "โทรถ้าไม่รับทราบใน 10 นาที" (อยู่ใน `03`) · อัปเดต `Assignment.acknowledgedAt` ของ assignment ที่เกี่ยวข้อง · **Error:** 403 (ไม่ใช่ผู้รับ) · 409 `INVALID_STATE` (รับทราบแล้ว → คืนค่าเดิม แบบ idempotent ก็ได้)

### 8.4 การอัปเดตอัตโนมัติ (auto-refresh)
ข้อกำหนด §11 "อัปเดตทุกนาที"

- **เฟสแรก (แนะนำ):** polling ทุก **60 วินาที** สำหรับ #1, #2, #3, #7 (และ #5 เมื่อดูวันนี้) · ใช้ #41 `GET /roster/ops/changes?since=dataVersion` ก่อน ถ้า `changed = false` ไม่ต้องโหลดใหม่ · รองรับ `ETag` / `If-None-Match` → 304 · หยุด polling เมื่อแท็บไม่ active (frontend) · หน้าสัปดาห์ / heatmap / presentation ไม่ต้อง poll (โหลดเมื่อเปิด / กดรีเฟรช)
- **ภายหลัง (ทางเลือก):** SSE `GET /roster/stream?stationCodes=BKK` ส่ง event `flight.updated`, `assignment.changed`, `ack.received`, `action.created` · เลือก SSE มากกว่า WebSocket เพราะข้อมูลไหลทางเดียวและผ่าน proxy / SSO ได้ง่าย · ★ ขึ้นกับ infra (§10 Q13)
- ขณะเปิด dialog แก้ไข frontend ไม่เขียนทับฟอร์มด้วยข้อมูลใหม่ · ใช้ `rowVersion` ตอนบันทึก (409 → แสดงค่าล่าสุดให้ผู้ใช้เลือก)

### 8.5 Saved views `GET/POST/DELETE /roster/saved-views`
`{ "viewId", "scope": "FLIGHT_ROSTER"|"PEOPLE"|"STATIONS", "name", "filter": FlightFilter (ไม่มีวันที่ตายตัว), "isDefault": boolean, "searchAlias": "B737 HKT" }` · ของผู้ใช้คนเดียว · `searchAlias` ให้ค้นหารวม (ไฟล์ 00 §8) เปิดได้ (ต้นแบบ 12a) · `isDefault` = "ตั้งเป็นค่าเริ่มต้น" (ต้นแบบ 12)

---

## 9. ข้อขัดหรือส่วนเพิ่มเทียบกับไฟล์ 00 (เสนอแก้ไฟล์ 00)

| # | เรื่อง | ไฟล์ 00 | ไฟล์นี้เสนอ |
|---|---|---|---|
| 1 | `Flight.opsStatus` | ผสม phase กับป้าย (`DELAYED`, `AOG`, `CANCELLED`) | เหลือ 4 ค่า phase · ย้ายป้ายเป็น `FlightFlags` (§1.1) เพื่อให้นับซ้อนกันได้ตามต้นแบบ 34 |
| 2 | `Flight.dayException` | object เดียว | `FlightDayException[]` resource แยก รองรับหลาย field และช่วงวัน (§6.3) |
| 3 | field ที่ขาดใน `Flight` | — | `stand`, `routeFrom`, `routeTo`, `contractRef`, `opsOverride { eta, ata, etd, atd, updatedBy, updatedAt }` |
| 4 | `Flight.source: "AOG"` อ่านอย่างเดียว | `READ_ONLY_SOURCE` | เวลาที่หน้างานแก้เก็บใน `opsOverride` (Platform เป็นเจ้าของ) ไม่ตอบ `READ_ONLY_SOURCE` (§1.6) |
| 5 | id เที่ยวบิน | `flightId` | สมมติฐาน `flightId` = `flightInfosId` ของระบบเดิม (เพื่อผูก THF / lineMaintenances) ★ backend ยืนยัน |
| 6 | `Assignment` | ไม่มีสถานะรออนุมัติ และไม่มีคนเดิมจากคาดการณ์ | เพิ่ม `approvalStatus?: "PENDING_APPROVAL"|"APPROVED"|"REJECTED"`, `forecastStaffId?`, `handover?` |
| 7 | ตัวอย่าง CheckResult | `REST_BETWEEN_SHIFTS` อยู่ `gate: 4` | ตามข้อกำหนด §5.3 ชั่วโมง/พักคือ gate 6 (gate 4 = คุณสมบัติบุคคล) → แก้ตัวอย่างในไฟล์ 00 |
| 8 | รหัส error ใหม่ | — | 403 `OUTSIDE_DUTY_WINDOW` (หัวหน้ากะแก้นอกเวร/กะถัดไป) · 409 `INVALID_STATE` (สถานะไม่อนุญาต เช่น THF ผูกแล้ว proposal ปิดแล้ว) |
| 9 | `Notification.channel` | EMAIL / CALENDAR / WEB / LINE | การแจ้งด้วยมือ (`LINE_MANUAL`, `PHONE`) เก็บใน `AssignmentChange.recipients` ไม่ใช่ `Notification` |
| 10 | OJT | `Assignment.role` ไม่มี OJT | ★ §10 Q11 |

---

## 10. คำถามที่ต้องตอบ (backend / business)

★ = ต้องได้คำตอบก่อนพัฒนาเฟสแรก (สอดคล้องข้อกำหนด)

1. ★ **สิทธิ์บทบาทที่ไม่อยู่ในตาราง §4:** ผู้บริหาร (EX) และ Commercial ดูเที่ยวบิน / Today ได้ระดับไหน · Planner ยืนยันไม่ให้บริการได้หรือไม่ · ตารางเต็ม 9 บทบาทที่หน้า 32d
2. ★ **ยืนยัน assign (26):** Planner / หัวหน้าสถานียืนยันแทนหัวหน้ากะได้หรือไม่ · เวลา briefing ต่อสถานี / กะ · ยืนยันได้ไหมถ้ายังมีเที่ยวขาดคน
3. ★ **เที่ยวของวัน:** เที่ยวจอดข้ามคืน / ยกมาจากเมื่อวาน นับในตัวเลข Today ของวันไหน
4. ★ **ทับงาน (ข้อกำหนด §5.3 / §7.2):** เกณฑ์ 15 นาที และใครอนุมัติเมื่อเกิน · เวลาเดินทางระหว่างหลุมจอดมาจากไหน
5. ★ **ETA / ETD:** ใครอัปเดต (ข้อกำหนด §18 Commercial / OCC) · เมื่อ AOG ส่งค่าใหม่หลังหน้างานแก้ ค่าไหนชนะ · ตารางบินเป็น LT หรือ UTC
6. **เปลี่ยนเวลาแล้วคนติดกฎ:** บันทึกเวลาได้แต่ assignment ติดธง (ไฟล์นี้เสนอ) หรือห้ามบันทึก · นิยาม "เริ่มงานแล้ว" สำหรับการส่งมอบงาน (เวลาเริ่ม segment / ATA / ช่างกดเริ่ม)
7. ★ **THF:** แนบ = ผูกระเบียน THF เดิม (ไฟล์นี้เสนอ) หรืออัปโหลดสแกนใหม่ · ถ้าอัปโหลด เก็บที่ไฟล์แนบของ THF เดิมหรือไม่ · แนบได้ก่อน ATD หรือไม่ · ใครถอดได้
8. ★ **เที่ยว ad-hoc / แบบเครื่องเปลี่ยน:** ใครเพิ่มเที่ยว ad-hoc · ปฏิเสธ "ไม่ให้บริการ" แล้วเป็น `AD_HOC` หรือไม่ · Commercial ผู้รับแจ้งคือใครต่อสถานี / สายการบิน
9. **แท็บ "เครื่อง & งาน MRO" (6):** แหล่งข้อมูลงาน MRO ของทะเบียน
10. **สถานีใกล้เคียง:** นิยาม "ใกล้เคียง" และเงื่อนไข "ถ้าเกิน 1 วัน" · เวลาตอบสนอง 45 นาทีเป็นค่าต่อสถานีหรือไม่
11. **OJT:** ต้อง assign OJT ลงเที่ยว (นับชั่วโมง / ติดตาม mentor) หรือแสดงอย่างเดียว · ป้าย "D เท่านั้น" มาจากข้อมูลไหน
12. **โหมดนำเสนอ:** ส่งออก PDF ฝั่ง server หรือพิมพ์จาก browser · ลิงก์แชร์เปิดได้โดยไม่ผ่าน SSO หรือไม่ (PDPA)
13. **Auto-refresh:** infra รองรับ SSE หรือไม่ · เฟสแรกใช้ polling 60 วินาทีพอหรือไม่
14. **เกณฑ์ตัวเลข:** delayed เมื่อช้ากว่ากี่นาที · "ขาดบางส่วน / ขาดมาก" ใน heatmap · ลำดับความเร่งด่วนของ "ต้องทำตอนนี้" · เกณฑ์ "ยังไม่รับทราบเกินเวลา" (ต้นแบบ 30 นาที)
15. ★ **Today ใช้ในเฟสไหน** (ข้อกำหนด §11 ผู้บริหารตัดสิน) · ข้อมูลส่วนบุคคลใน Today / มุมมองตามคน ต้องบันทึก audit การเปิดดูหรือไม่
16. **Complex task (ข้อกำหนด §7.2):** นิยามงาน ที่ห้าม assign คนที่ทำงานเกิน 8 ชม. · ใช้กับ gate 6 ของไฟล์นี้
