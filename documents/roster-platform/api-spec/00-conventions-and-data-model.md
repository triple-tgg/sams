# Roster Platform API · ข้อตกลงร่วมและโมเดลข้อมูล

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.2 (ร่างเพื่อทบทวนกับ backend) · 7 Dec 2026 · v0.2 รวมข้อเสนอจากไฟล์ 01–06 (ดู §10)
**อ้างอิง:** `documents/ref-2/` (ข้อกำหนดสำหรับนักพัฒนา v2, สรุปการออกแบบ, ต้นแบบหน้าจอ)

ทุกไฟล์ API spec ในโฟลเดอร์นี้ใช้ข้อตกลงในไฟล์นี้ ถ้าไฟล์ของโมดูลไหนต้องต่างจากนี้ ให้เขียนเหตุผลไว้ในไฟล์นั้น

---

## 1. รูปแบบ request / response

### 1.1 Base path
- ทุก endpoint อยู่ใต้ `/roster/...` (ต่อจาก endpoint เดิม `/roster/certifying-staff*`, `/roster/mech-staff*`, `/roster/engine-summary` ที่ใช้อยู่แล้ว)
- ชื่อ resource เป็น kebab-case พหูพจน์ เช่น `/roster/flights`, `/roster/shift-codes`

### 1.2 Envelope (เหมือน API เดิมของ SAMS)
```jsonc
{
  "message": "success",        // "success" | "error"
  "responseData": { },         // object หรือ array
  "error": "",                 // ข้อความ error (ถ้ามี)
  "errorCode": "",             // รหัส error ตาม §6 (ใหม่ · ให้ frontend แปลภาษาได้)
  // เฉพาะ list
  "page": 1, "perPage": 50, "total": 120
}
```
- HTTP 200 + `"message": "error"` ยังถือเป็นความผิดพลาด (เหมือนระบบเดิม) แต่ขอให้ endpoint ใหม่ส่ง HTTP status ที่ถูกต้องด้วย (§6)
- ข้อยกเว้นที่ไม่ใช้ envelope: feed ปฏิทิน `GET /roster/calendar-feeds/{token}.ics` คืน `text/calendar` ล้วน และไม่ผ่าน SSO (ใช้ token ส่วนตัวที่เพิกถอนได้) · ไฟล์ export คืนเป็นไฟล์

### 1.3 รูปแบบ endpoint
| งาน | รูปแบบ | หมายเหตุ |
|---|---|---|
| ค้นหา / รายการ | `POST /roster/{resource}/search` | body = filter + `page`, `perPage`, `sort` |
| อ่านรายการเดียว | `GET /roster/{resource}/{id}` | |
| สร้าง | `POST /roster/{resource}` | |
| แก้ | `PUT /roster/{resource}/{id}` | ส่ง `rowVersion` (§5) |
| ลบ | `DELETE /roster/{resource}/{id}` | ส่วนใหญ่เป็น soft delete |
| คำสั่ง (action) | `POST /roster/{resource}/{id}/{action}` | เช่น `/approve`, `/publish`, `/acknowledge` |
| ตรวจก่อนบันทึก | `POST .../{action}` + `"dryRun": true` | คืนผลตรวจ (§4) โดยไม่บันทึก |
| แก้หลายรายการพร้อมกัน | `POST /roster/{resource}/{id}/{command}` | เช่น `/roster/periods/{periodId}/cell-changes` · ใช้เมื่อเป้าหมายยังไม่มี id หรือต้องเป็น transaction เดียว · ยังส่ง `rowVersion` ต่อรายการ |
| read model | `GET\|POST /roster/{view}` | มุมมองที่ไม่ใช่ resource ใช้ชื่อเอกพจน์ได้ เช่น `/roster/grid`, `/roster/summary`, `/roster/today` |
| งานนาน (async) | ตอบ **HTTP 202** + `{ jobId }` แล้วอ่านที่ `GET /roster/jobs/{jobId}` | auto-roster, คำนวณ manpower, export ใหญ่ |

### 1.4 Paging และ sort
```jsonc
{ "page": 1, "perPage": 50, "sort": [{ "field": "sta", "dir": "asc" }] }
```
`perPage` สูงสุด 500 · หน้าที่ต้องการข้อมูลทั้งชุด (เช่นตารางเดือน) ใช้ endpoint แบบ grid ที่คืนทั้งช่วงโดยไม่แบ่งหน้า

---

## 2. เวลา สถานี และภาษา

| เรื่อง | ข้อตกลง |
|---|---|
| วันเวลา | เก็บและส่งเป็น **UTC ISO 8601 มี `Z`** เช่น `2026-11-17T05:20:00Z` |
| วันที่อย่างเดียว | `YYYY-MM-DD` ตาม **วันของสถานี (LT)** เช่นวันในตารางเข้างาน วันลา |
| เขตเวลา | `Station.timezone` (IANA เช่น `Asia/Bangkok`, `Asia/Tokyo`) · frontend แปลง UTC → LT และสลับ LT/UTC ได้ |
| เวลากะ | `HH:mm` ตาม LT ของสถานี (เพราะกะผูกกับสถานี) |
| ตัวเลขชั่วโมง | นาที (integer) เช่น `durationMin` · frontend แปลงเป็นชั่วโมง |
| ภาษา | API ส่ง **รหัส** ไม่ส่งข้อความแปล (เช่น `serviceStatus: "NOT_SERVICED"`) · ข้อความที่ผู้ใช้พิมพ์ (เหตุผล หมายเหตุ) เก็บตามที่พิมพ์ · ชื่อคนส่งทั้ง `nameTh` และ `nameEn` ถ้ามี · **ข้อยกเว้น:** คำศัพท์และวิธีนับ (หน้า 37) เป็นเนื้อหาที่ Planning เป็นเจ้าของ คืนเป็นข้อความทุกภาษา |
| ปี | ส่ง ค.ศ. เสมอ · frontend แสดง พ.ศ. เมื่อเลือกภาษาไทย |

---

## 3. สิทธิ์ การตรวจสอบ และที่มาของข้อมูล

### 3.1 สิทธิ์ = บทบาท × สถานี
- บทบาทจาก SSO คนหนึ่งมีหลายบทบาทได้ และมีสถานีที่ใช้ได้ต่อบทบาท · รหัสบทบาท: `PLANNER` · `STATION_MANAGER` · `SHIFT_LEAD` (รวม duty engineer) · `QA` · `HR` · `TRAINING` · `COMMERCIAL` · `EXECUTIVE` (ผู้บริหาร / ผู้ดู) · `TECHNICIAN` · และบทบาทที่ต้นแบบอ้างถึงเพิ่ม `LM_MANAGER` (อนุมัติ manning และแผนย้าย) · `SENIOR_MANAGER` (อนุมัติขยายกะ > 12 ชม.) · `COMPLIANCE` · `IT_ADMIN` (แก้บทบาท) ★ ยืนยันว่ามีใน SSO
- สิทธิ์ละเอียดระดับการกระทำ (permission code เช่น `ASSIGNMENT_EDIT`, `RULE_APPROVE`) อยู่ในภาคผนวก A ของ `06-reports-and-settings.md` และคืนใน `GET /roster/me`
- **Server ต้องตรวจสิทธิ์ทุก request** (frontend ซ่อนปุ่มเท่านั้น ไม่ใช่การป้องกัน)
- อนุมัติคำขอของตัวเองไม่ได้ (`SELF_APPROVAL_NOT_ALLOWED`)
- รักษาการ (acting) มีวันเริ่ม-สิ้นสุด
- `GET /roster/me` คืนบทบาท สถานี และสิทธิ์ของผู้ใช้ปัจจุบัน (ไฟล์ `06-reports-and-settings`) frontend ใช้ซ่อน/แสดงปุ่ม

### 3.2 สิทธิ์ระดับเมนูของ SAMS
หน้าใหม่ทุกหน้ามี menuCode ใหม่ใน `MENU` และ `MENUS_DB` (รายการอยู่ใน `../02-roster-changes.md`) ระบบสิทธิ์เดิม (canView / canCreate / canEdit / canDelete / canExport) ยังใช้กับหน้าเหล่านี้ และ**ทำงานคู่กับ** บทบาท × สถานี ข้างต้น

### 3.3 Audit log
- ทุกการเขียนบันทึก audit: ใคร เมื่อไร อะไร (ก่อน/หลัง) เหตุผล และ**ผลตรวจกฎ ณ เวลานั้น** (ผูกกับเวอร์ชันกฎ)
- การเปิดดูข้อมูลส่วนบุคคล (โปรไฟล์ เวลาเข้าออก) บันทึก audit ด้วย
- request ที่ต้องมีเหตุผลส่ง `reason: { code: "AOG", text: "..." }` (รหัสหมวดเหตุผลจาก `GET /roster/lookups/reason-codes`)

### 3.4 ที่มาของข้อมูล (data ownership)
ข้อมูลที่ระบบอื่นเป็นเจ้าของ roster **อ่านอย่างเดียว** และทุก object ที่มาจากระบบอื่นมี
```jsonc
{ "source": "HUMAN_OS", "sourceRef": "EMP-0020", "syncedAt": "2026-11-17T23:00:00Z" }
```
`source`: `HUMAN_OS` · `QA` · `TRAINING` · `AOG` · `COMMERCIAL` · `MRO` · `PLATFORM` (roster เป็นเจ้าของ)
frontend แสดงเวลาซิงก์ และขึ้นสีส้มเมื่อเกิน 24 ชม.

---

## 4. ผลตรวจกฎ (ใช้ร่วมทุกการเขียน)

หลักการ "ตรวจที่เดียว ใช้ทุกที่": จัดตาราง, สลับกะ, auto-roster, assign, open shift, OT, เหตุด่วน เรียก rule engine ตัวเดียวกันฝั่ง server และคืนผลรูปแบบเดียวกัน

```jsonc
// CheckResult
{
  "outcome": "PASS",              // PASS | WARN | APPROVAL_REQUIRED | BLOCK
  "ruleSetVersion": "BKK-2026.11-v3",
  "checkedAt": "2026-11-17T05:20:00Z",
  "items": [
    {
      "gate": 4,                  // ด่าน 0–8 ตามข้อกำหนด §5.3 (null = กฎตาราง/ชั่วโมง)
      "ruleCode": "REST_BETWEEN_SHIFTS",
      "ruleId": 12, "ruleVersion": 3,
      "severity": "BLOCK",        // INFO | WARN | APPROVAL_REQUIRED | BLOCK
      "staffId": 2001, "date": "2026-11-18",
      "params": { "required": 540, "actual": 480 },   // ตัวเลขดิบ · frontend สร้างข้อความเอง
      "source": "IFA C.6.7 · AMO 8",
      "canOverrideWithReason": false
    }
  ]
}
```
- `BLOCK` → บันทึกไม่ได้ (HTTP 422 `RULE_BLOCKED` พร้อม CheckResult)
- `WARN` → บันทึกได้เมื่อส่ง `overrideReasons: [{ ruleCode, reasonCode, text }]` ครบทุกข้อ
- `APPROVAL_REQUIRED` → บันทึกเป็นคำขอรออนุมัติ (`RosterRequest` สถานะ `PENDING`, stage `AWAITING_APPROVAL`)
- ทุก write ที่ผ่านกฎรองรับ `"dryRun": true` เพื่อให้ frontend แสดงผลตรวจก่อนกดยืนยัน

---

## 5. การแก้ข้อมูลพร้อมกัน และเวอร์ชัน
- resource ที่แก้ได้มี `rowVersion` (integer) · `PUT` ต้องส่งค่าที่อ่านมา · ถ้าไม่ตรง → HTTP 409 `VERSION_CONFLICT` พร้อมข้อมูลล่าสุด
- ตารางเข้างานมีเวอร์ชันของตาราง (v1, v2 …) แยกจาก `rowVersion` (ไฟล์ `02-scheduling-autoroster-publish`)

---

## 6. รหัส error

| HTTP | errorCode | ความหมาย |
|---|---|---|
| 400 | `VALIDATION_FAILED` | ข้อมูลไม่ครบหรือรูปแบบผิด · `responseData.fields` บอก field |
| 401 | `UNAUTHENTICATED` | |
| 403 | `FORBIDDEN` | ไม่มีสิทธิ์ (บทบาท × สถานี) |
| 403 | `SELF_APPROVAL_NOT_ALLOWED` | อนุมัติคำขอของตัวเอง |
| 404 | `NOT_FOUND` | |
| 409 | `VERSION_CONFLICT` | `rowVersion` ไม่ตรง |
| 409 | `READ_ONLY_SOURCE` | พยายามแก้ข้อมูลที่ระบบอื่นเป็นเจ้าของ |
| 409 | `FROZEN_PERIOD` | แก้ในช่วงห้ามแก้โดยไม่มีอนุมัติ |
| 422 | `RULE_BLOCKED` | ติดกฎ hard · `responseData` = CheckResult |
| 422 | `OVERRIDE_REASON_REQUIRED` | มีข้อเตือนที่ยังไม่มีเหตุผล |
| 409 | `INVALID_STATE` | action ไม่ตรงกับสถานะปัจจุบัน (ใช้ทั่วไป · บางโมดูลมีรหัสเฉพาะที่ละเอียดกว่า) |
| 403 | `OUTSIDE_DUTY_WINDOW` | duty engineer แก้นอกเวรตัวเองและกะถัดไป (24 ชม. · ตั้งต่อสถานี) → ต้องส่งคำขอแก้ตาราง |
| 410 | `EXPIRED` และรหัสเฉพาะ เช่น `SUGGESTION_EXPIRED` | ข้อเสนอ / คำขอหมดอายุ |
| 413 | `EXPORT_TOO_LARGE` | ส่งออกเกินขนาด |
| 429 | `RATE_LIMITED` | เรียกซ้ำถี่เกิน |
| 503 | `UPSTREAM_UNAVAILABLE` | ระบบต้นทาง (Human OS ฯลฯ) ใช้ไม่ได้ |

รหัสเฉพาะโมดูลอยู่ในไฟล์ของโมดูลนั้น: `02` §11 (8 รหัส) · `03` §12 (6) · `05` §15 (19) · `06` §16 (9)

---

## 7. โมเดลข้อมูลหลัก

ชื่อ field เป็น camelCase · id เป็นตัวเลข (ยกเว้นรหัสธุรกิจ เช่น `stationCode`) · ทุก object มี `createdAt`, `createdBy`, `updatedAt`, `updatedBy` (ไม่ได้เขียนซ้ำด้านล่าง)

### 7.1 สถานีและประเทศ
```ts
Country   { code: "TH"; name; timezone; regulator: "CAAT"|"JCAB"|string; privacyLaw: "PDPA"|"APPI"; laborRuleSetId }
Station   { code: "BKK"; name; countryCode; timezone: "Asia/Bangkok"; status: "ACTIVE"|"SETUP"|"PENDING_APPROVAL"|"INACTIVE"; goLiveDate? }
EmploymentGroup { id; code; name; countryCode; laborRuleSetId; holidayCalendarId }   // กฎแรงงานตามนายจ้าง
```

### 7.2 บุคลากรและคุณสมบัติ (อ่านจาก HR / QA / Training)
```ts
Staff {
  staffId; employeeNo; nameTh; nameEn; shortName;          // shortName ใช้แสดงต่อผู้ดูทั่วไป (PDPA)
  position: "CS" | "MECH";                                  // ตำแหน่งหลัก · headcount นับครั้งเดียว
  licenseCategories: ("B1"|"B2")[];
  homeStationCode; currentStationCode;                      // สังกัด vs อยู่จริง (rotate)
  employmentGroupId; teamId?; status: "ACTIVE"|"INACTIVE";
  source; sourceRef; syncedAt;
}
Qualification {                                             // ใบอนุญาต / type rating / authorization / อบรม
  id; staffId;
  kind: "LICENSE"|"TYPE_RATING"|"COMPANY_AUTH"|"CUSTOMER_AUTH"|"ORG_APPROVAL"|"TRAINING"|"BASIC_SKILL"|"RECENCY";
  scheme?: "AMEL"|"EASA"|"FAA"|"SAMS";
  category?: "B1"|"B2";
  aircraftTypeCode?; engineCode?; airlineCode?; trainingCode?;
  validFrom; validTo?; status: "VALID"|"EXPIRING"|"EXPIRED"|"PENDING";
  source; sourceRef; syncedAt;
}
```

### 7.3 ความต้องการ (เที่ยวบินและ manning)
```ts
Flight {                                                    // 1 เที่ยว = 1 การจอด (turnaround) ไม่ใช่ขาบิน
  flightId; stationCode; airlineCode; arrivalFlightNo; departureFlightNo;
  aircraftTypeCodes: string[]; engineCode?; registration?;
  sta; eta?; ata?; std; etd?; atd?;                        // UTC
  airlineStatus: "CURRENT"|"PLANNING"|"DISCUSSING"|"ON_HOLD"|"SUSPENDED"|"CANCEL";
  serviceStatus: "SERVICED"|"NOT_SERVICED"|"AD_HOC"|"ON_CALL";
  workType: "FULL_CRS"|"NIGHTSTOP"|"MARSHALLING"|"TOWING"|"ON_CALL";
  opsStatus: "INCOMING"|"ON_GROUND"|"AWAITING_THF"|"COMPLETED";   // phase อย่างเดียว (v0.2)
  flags: { delayed: boolean; aog: boolean; cancelled: boolean; carriedOver: boolean };  // ป้ายที่เกิดพร้อม phase ได้
  isOvernight: boolean; thfAttached: boolean; thfId?;
  dayException?: { field; oldValue; newValue; reason; date };   // "เปลี่ยนเฉพาะวันนี้"
  source: "AOG"; syncedAt;
}
WorkSegment {                                               // ช่วงงานที่ต้องจัดคน (จอดนอน = รับ + ปล่อย)
  segmentId; flightId; kind: "RECEIVE"|"RELEASE"|"FULL";
  startAt; endAt;                                           // ตามช่วงงานจาก manning standard (เช่น −10/+20 นาที)
  requirement: { b1: number; b2: number; mech: number };
  coverage: { b1: number; b2: number; mech: number; csAsMech: number };
  status: "COVERED"|"SHORT_CS"|"SHORT_MECH"|"SHORT_BOTH"|"NOT_REQUIRED";
}
ManningStandard {
  id; level: "CUSTOMER_TYPE_WORK"|"CUSTOMER_WORK"|"STATION_WORK"|"ORG_DEFAULT";
  airlineCode?; aircraftTypeCode?; stationCode?; workType;
  b1; b2; mech; receiveWindow?: { beforeMin; afterMin }; releaseWindow?: { beforeMin };
  contractRef?; status: "DRAFT"|"PENDING_APPROVAL"|"APPROVED"; approvedBy?; approvedAt?;
}
```

### 7.4 การจัดคน
```ts
Assignment {
  assignmentId; segmentId; flightId; staffId;
  role: "B1"|"B2"|"MECH"|"CS_AS_MECH";
  level: "FORECAST"|"CONFIRMED"|"ACTUAL";                   // 3 ระดับ
  checkResult: CheckResult; overlapMinutes?;
  acknowledgedAt?; reason?; rowVersion;
}
```

### 7.5 ตารางเข้างาน
```ts
ShiftCode {
  code: "D"; stationCode; name; type: "DAY"|"NIGHT"|"OFF"|"LEAVE"|"TRAINING"|"SPLIT";
  segments: { start: "07:30"; end: "10:30" }[];              // กะหลายช่วง
  breakMinutes; dutyMinutes; netMinutes;                    // คำนวณจาก segments
  source: "HUMAN_OS"; syncedAt;
}
RosterPeriod {
  periodId; stationCode; startDate; endDate;
  status: "DRAFT"|"IN_REVIEW"|"APPROVED"|"PUBLISHED"|"SUPERSEDED"|"CLOSED";   // CLOSED = จบรอบและส่ง Human OS แล้ว
  currentVersion: number; publishedVersion?: number;
  freezeFrom?: string;                                      // ช่วงห้ามแก้
}
RosterEntry {
  entryId; periodId; staffId; date; shiftCode;
  trainingBlocks?: { start; end; courseCode }[];
  leave?: { type; status: "APPROVED"|"PENDING"; source: "HUMAN_OS" };
  rotateFromStation?; isOpenShift?: boolean;
  checkSeverity: "PASS"|"WARN"|"APPROVAL_REQUIRED"|"BLOCK"; // สรุปผลตรวจล่าสุดของช่อง
  locked?: boolean; origin?: "HUMAN_OS"|"PLATFORM"|"AUTOROSTER"|"PATTERN";
  rotation?: { toStationCode };                             // ไปทำงานที่สถานีอื่นชั่วคราว
  // trainingBlocks[] มี kind (COURSE / OJT / BRIEFING) และ status (PENDING / CONFIRMED) · leave อาจเป็น array ถ้ามีลาครึ่งวัน (★ 02 Q-21)
  rowVersion;
}
Team { teamId; stationCode; name; rotationPatternId; members: { staffId; role: "MENTOR"|"OJT"|"MEMBER" }[] }
```

### 7.6 คำขอและเหตุการณ์
```ts
RosterRequest {
  requestId; type: "LEAVE"|"SWAP"|"OPEN_SHIFT"|"OT"|"CALLOUT"|"SCHEDULE_CHANGE";
  stationCode; requestedBy; subjectStaffIds: number[];
  status: "PENDING"|"AUTO_APPROVED"|"APPROVED"|"REJECTED"|"CANCELLED"|"EXPIRED"|"COMPLETED";  // COMPLETED = เหตุด่วนปิดแล้ว
  // field เพิ่ม (requestNo, stage, priority, ruleIssue, dateFrom/To, dueAt, approverRole, linked, origin) ดู 03 §1
  payload: object;                                          // แตกต่างตาม type (ไฟล์ `03-requests-and-my-work`)
  checkResult?: CheckResult; approverId?; decidedAt?; reason?;
}
```

### 7.7 กฎ
```ts
Rule {
  ruleId; code; template: string;                           // แม่แบบ เช่น "MAX_HOURS_ROLLING"
  kind: "HARD"|"SOFT"; params: object; action: "BLOCK"|"WARN"|"APPROVAL_REQUIRED"|"CALCULATE";
  scope: { layer: "ORG"|"COUNTRY"|"EMPLOYMENT_GROUP"|"STATION"; code? };
  sourceRef: "IFA C.6.3"; ownerRole: "QA"|"HR"|"PLANNING";
  effectiveFrom; version; status: "DRAFT"|"PENDING_APPROVAL"|"ACTIVE"|"RETIRED";
  weight?: number;                                          // soft rule
  // v0.2 เพิ่ม: ruleSetId, name, references[], isEnabled, proposedBy, approvedBy, approvedAt, changeReason, rowVersion · status เพิ่ม REJECTED (ดู 06 §0.3)
}
// ShiftCode / Team / ManningStandard มี field เพิ่มตาม 06 §0.3 (เช่น ShiftCode.source = PLATFORM สำหรับกะเพิ่มของสถานี · ManningStandard.status เพิ่ม REJECTED)
```

### 7.8 อื่น ๆ
```ts
AuditLog { auditId; at; actorId; actorRole; stationCode?; entity; entityId; action; before?; after?; reason?; checkResult?; ruleSetVersion? }
Notification {
  id; dispatchId;                                           // หลายช่องทางของข้อความเดียวกันใช้ dispatchId เดียว
  recipientId; channel: "EMAIL"|"CALENDAR"|"WEB"|"LINE"|"PHONE";
  deliveryMode: "AUTO"|"MANUAL"; recordedBy?;               // MANUAL = duty engineer กด "บันทึกว่าแจ้งแล้ว"
  template; payload; language;
  ackRequired: boolean; ackDueAt?; escalatedAt?;
  status: "QUEUED"|"SENT"|"READ"|"ACKNOWLEDGED"|"FAILED"; sentAt?; ackAt?;
}
DataIssue { id; source; entity; entityRef; issueCode; detail; impact?; affectsCurrentWeek?; ownerTeam?; detectedAt; notifiedAt?; notifyCount?; fixedAtSourceAt?; status: "OPEN"|"NOTIFIED"|"RESOLVED" }
```

---

## 8. Lookups ร่วม
| Method | Endpoint | คืนค่า |
|---|---|---|
| GET | `/roster/lookups` | ทุก enum ด้านบน + รหัสหมวดเหตุผล + ประเภทงาน (frontend เก็บ cache) |
| GET | `/roster/lookups/reason-codes?context=REASSIGN` | หมวดเหตุผลตามงาน |
| GET | `/roster/stations` | สถานีที่ผู้ใช้เห็นได้ พร้อม timezone และสถานะ |
| GET | `/roster/search?q=` | ค้นหารวม (Ctrl K): คน ID ใบอนุญาต เที่ยวบิน ทะเบียน |

## 9. รายการไฟล์ API spec
| ไฟล์ | โมดูล | หน้าจอต้นแบบ |
|---|---|---|
| `01-ops-and-flight-roster.md` | Today / Ops Dashboard, Flight Roster, assign 3 ระดับ, ตารางเวลาจริง | 34, 34b, 6, 6a, 7b, 8, 9, 9a, 9b, 10, 11, 12, 12a, 26 |
| `02-scheduling-autoroster-publish.md` | จัดตารางเข้างาน, Auto-roster, Draft & Publish | 25a–25f, 20, 3a, 27 |
| `03-requests-and-my-work.md` | คำขอ & เหตุการณ์, หน้าเว็บงานของฉัน | 28, 28a–28e, 5b |
| `04-staff-and-qualifications.md` | Certifying Staff, Mech Staff, ติดตามคุณสมบัติ | 13B, 14, 14a, 14b, 15, 4, 17B, 18, 35–35c |
| `05-manpower-planning.md` | Manpower Planning ทุกแท็บ, สมมติฐาน, นำเข้า Production Plan | 21, 21a, 21b, 21c, 22, 22B, 23-1…23-6 |
| `06-reports-and-settings.md` | รายงานทั้งหมด, Audit, ตั้งค่าทั้งหมด, บทบาท, การแจ้งเตือน, คำศัพท์ | 33–33e, 33a-2, 30, 24, 24b, 29, 31, 32, 32b, 32c, 32d, 16, 36, 37 |

## 10. บันทึกการเปลี่ยนแปลง
| ฉบับ | วันที่ | เปลี่ยน | มาจาก |
|---|---|---|---|
| v0.1 | 6 Dec 2026 | ฉบับแรก | — |
| v0.2 | 7 Dec 2026 | เพิ่ม command endpoint / read model / async 202 · feed ICS ไม่ใช้ envelope · รหัสบทบาท (เพิ่ม LM_MANAGER, SENIOR_MANAGER, COMPLIANCE, IT_ADMIN) · `APPROVAL_REQUIRED` ใช้ `PENDING` + stage · `Flight.opsStatus` เหลือ phase และย้าย delayed / AOG / cancel ไป `flags` · `RosterEntry` เพิ่ม locked / origin / rotation / `APPROVAL_REQUIRED` · `RosterPeriod` เพิ่ม `CLOSED` · `RosterRequest` เพิ่ม `COMPLETED` · `Notification`, `DataIssue`, `Rule` เพิ่ม field · error code ทั่วไปเพิ่ม 6 รหัส · รวม `OUTSIDE_EDIT_WINDOW` เป็น `OUTSIDE_DUTY_WINDOW` | 01 §1, 02 §12, 03 §14, 05, 06 §0.3 |
