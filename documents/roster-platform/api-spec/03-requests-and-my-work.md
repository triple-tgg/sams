# Roster Platform API · 03 คำขอ & เหตุการณ์ และหน้าเว็บ "งานของฉัน"

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** [`00-conventions-and-data-model.md`](./00-conventions-and-data-model.md) (envelope, `/roster/` path, UTC, `CheckResult`, `RosterRequest`, รหัส error, audit)
**อ้างอิง:** ข้อกำหนดสำหรับนักพัฒนา v2 §3.1, §4, §5.4, §6, §7, §10, §12, §13, §17 · ต้นแบบหน้าจอ 28, 28a–28e, 5b (5 แอปช่าง = พักไว้)

---

## 0. ขอบเขต

| ส่วน | อยู่ในไฟล์นี้ | อยู่ไฟล์อื่น |
|---|---|---|
| กล่องงานรวม (ลา · แลกกะ · open shift · OT · เหตุการณ์ด่วน · คำขอแก้ตาราง) | ✓ | |
| ลา | อ่านจาก Human OS + วิเคราะห์ผลกระทบ + สร้าง open shift อัตโนมัติ | ยื่น / อนุมัติลาอยู่ใน Human OS |
| แลกกะ · open shift · OT · เหตุการณ์ด่วน · คำขอแก้ตาราง | ✓ สร้าง ตรวจ อนุมัติ | การนำไปลงตาราง (เวอร์ชันใหม่ของตาราง) → `02-scheduling-autoroster-publish` |
| หน้าเว็บงานของฉัน (5b) | ✓ ทุก endpoint `/roster/me/...` ยกเว้น `GET /roster/me` | `GET /roster/me` (บทบาท สถานี สิทธิ์) → `06-reports-and-settings` |
| ประวัติการแจ้ง / บันทึกว่าแจ้งแล้ว (LINE ช่วงนำร่อง) | ✓ | ตั้งค่าช่องทางต่อประเภทข้อความ (หน้า 36) → `06` |
| รายงาน OT (33a-2) และไฟล์ส่ง HR | เฉพาะ field ที่ต้องมีใน OT record | ตัวรายงาน → `06` |
| แอปช่าง (หน้า 5) | — พักไว้ · เฟสแรกใช้ 5b + อีเมล / ปฏิทิน / LINE แทน | |

### หน้าจอที่ใช้ไฟล์นี้
| หน้า | ชื่อ | ผู้ใช้หลัก |
|---|---|---|
| 28 | คำขอ & เหตุการณ์ · กล่องงานรวม | Planner · หัวหน้าสถานี · หัวหน้ากะ (duty engineer) · HR (ดู) |
| 28a | ลา (ผลกระทบต่อตาราง) | Planner · หัวหน้าสถานี · หัวหน้ากะ · HR · ผู้อนุมัติลาใน Human OS (ผ่านลิงก์) |
| 28b | แลกกะ | ผู้อนุมัติ (หัวหน้าสถานี / หัวหน้ากะ) · Planner |
| 28c | Open shift | Planner · หัวหน้าสถานี |
| 28d | OT | Planner · หัวหน้าสถานี (อนุมัติ) · HR (ดู) |
| 28e | เหตุการณ์ด่วน (AOG / call-out) | หัวหน้ากะ / duty engineer · หัวหน้าสถานี · Planner |
| 5b | หน้าเว็บงานของฉัน (มือถือ) | ช่าง (CS / Mech) |

### ศัพท์ในไฟล์นี้
- **ผู้ขอ** (`requestedBy`) = คนที่สร้างคำขอ · **คนที่ได้รับผล** (`subjectStaffIds`) = คนที่ตารางเปลี่ยน
- **คู่แลก** (counterparty) = อีกฝ่ายของการแลกกะ ต้องกดยอมรับก่อนระบบตรวจ / อนุมัติ
- **แหล่งคน 4 แหล่ง** (เหตุการณ์ด่วน §5.4): ① คนในกะ (ย้ายงาน) → ② ยืดกะ (OT) → ③ คนที่หยุดและพร้อม (เรียกเข้า · OT) → ④ สถานีใกล้เคียง · **ไม่มีเวรสแตนบาย**

---

## 1. ส่วนขยายของโมเดลข้อมูล (เพิ่มจาก 00 §7.6)

`RosterRequest` ใน 00 ใช้ตามเดิม ไฟล์นี้**เพิ่ม field** ดังนี้ (เหตุผล: หน้าจอ 28–28e ต้องแสดงขั้นตอนย่อย ความด่วน และเรื่องที่เชื่อมกัน ซึ่ง `status` อย่างเดียวไม่พอ)

```ts
RosterRequest {
  // --- จาก 00 ---
  requestId; type: "LEAVE"|"SWAP"|"OPEN_SHIFT"|"OT"|"CALLOUT"|"SCHEDULE_CHANGE";
  stationCode; requestedBy; subjectStaffIds: number[];
  status: "PENDING"|"AUTO_APPROVED"|"APPROVED"|"REJECTED"|"CANCELLED"|"EXPIRED"
        | "COMPLETED";            // ★ เสนอเพิ่ม: ใช้กับ CALLOUT ที่ปิดเหตุแล้ว (ดู §12 ข้อขัดกับ 00)
  payload: LeavePayload | SwapPayload | OpenShiftPayload | OtPayload | CalloutPayload | ScheduleChangePayload;
  checkResult?: CheckResult; approverId?; decidedAt?; reason?;

  // --- เพิ่มในไฟล์นี้ ---
  requestNo: "REQ-BKK-2026-00123";   // เลขอ่านง่ายสำหรับอ้างอิงใน LINE / อีเมล
  stage: string;                      // ขั้นตอนย่อยตาม type (ตาราง 1.1) · frontend ใช้วาด stepper
  priority: "URGENT"|"NORMAL";        // URGENT = กระทบเที่ยวบิน / กะภายใน 24 ชม. หรือเหตุการณ์ด่วน
  ruleIssue: boolean;                 // checkResult.outcome = BLOCK หรือ WARN ที่ยังไม่มีเหตุผล
  dateFrom: "2027-01-08"; dateTo: "2027-01-10";   // วันที่ได้รับผล (LT สถานี) · ใช้กรองและเรียง
  dueAt?: "2027-01-05T11:00:00Z";     // ปิดรับ / ต้องตัดสินภายใน
  approverRole?: "STATION_MANAGER"|"SHIFT_LEAD"|"PLANNER"|"SENIOR_MANAGER";  // ผู้อนุมัติที่ต้องการ
  linked: { requestId; type; relation: "CAUSED_BY"|"CAUSES"|"FOLLOW_UP" }[];   // "เรื่องที่เชื่อมกัน"
  origin: "TECHNICIAN"|"PLANNER"|"DUTY_ENGINEER"|"SYSTEM_LEAVE"|"SYSTEM_AUTOROSTER"|"SYSTEM_ATTENDANCE"|"HUMAN_OS";
  source: "PLATFORM"|"HUMAN_OS"; sourceRef?; syncedAt?;   // LEAVE = HUMAN_OS (อ่านอย่างเดียว)
  rowVersion;
}
```

### 1.1 `status` × `stage` ต่อ type

| type | stage (ตามลำดับ) | status ที่ใช้ |
|---|---|---|
| LEAVE | `HUMAN_OS_PENDING` → `HUMAN_OS_APPROVED` → `IN_ROSTER` | PENDING · APPROVED · REJECTED · CANCELLED (สะท้อนจาก Human OS) |
| SWAP | `AWAITING_COUNTERPARTY` → `CHECKED` → `AWAITING_APPROVAL` → `APPLIED` | PENDING → AUTO_APPROVED / APPROVED / REJECTED / CANCELLED / EXPIRED |
| OPEN_SHIFT | `OPEN` → `SELECTING` → `FILLED` | PENDING (OPEN, SELECTING) → APPROVED (FILLED) · EXPIRED (ปิดรับแล้วไม่มีคน) · CANCELLED |
| OT | `CHECKED` → `AWAITING_APPROVAL` → `APPROVED` → `EXPORTED` | PENDING → APPROVED / REJECTED / CANCELLED |
| CALLOUT | `OPENED` → `SELECTING` → `CALLED` → `ARRIVED` → `CLOSED` | PENDING → COMPLETED ★ / CANCELLED |
| SCHEDULE_CHANGE | `AWAITING_APPROVAL` → `APPLIED` | PENDING → APPROVED / REJECTED / CANCELLED |

### 1.2 Payload ต่อ type

```ts
LeavePayload {                         // อ่านอย่างเดียว · มาจาก Human OS
  leaveRef: "LV-2026-004512";          // id ใน Human OS
  staffId; leaveType: "ANNUAL"|"SICK"|"PERSONAL"|"EMERGENCY"|string;   // รหัสจาก Human OS
  dates: string[];                     // YYYY-MM-DD (LT)
  days: number; submittedAt; humanOsApproverName?;
  balance?: { before: number; after: number; unit: "DAY"; source: "HUMAN_OS"; syncedAt };
  blackout?: { inBlackout: boolean; periodName?; ownerSystem: "HUMAN_OS"|"PLATFORM" };   // ★ เจ้าของช่วงห้ามลา
  affectedEntries: { date; shiftCode; entryId? }[];
  autoOpenShiftRequestIds: number[];   // open shift ที่ระบบสร้างจากลานี้
}

SwapPayload {
  mode: "EXCHANGE";                    // ★ ยังไม่รองรับการยกกะให้ (ใช้ open shift แทน)
  requester:    { staffId; date; shiftCode; entryId };
  counterparty: { staffId; date; shiftCode; entryId };
  counterpartyResponse?: { decision: "ACCEPTED"|"DECLINED"; at; text? };
  autoApproveEligible: boolean;        // ผ่านกฎทั้งหมด + สถานีเปิดอนุมัติอัตโนมัติ
  linkedMoves: { staffId; fromDate; toDate; reason: "OJT_FOLLOWS_MENTOR" }[];   // ระบบเสนอ/ย้ายตาม
  beforeAfter: { staffId; date; before: string; after: string }[];              // ใช้วาดตาราง ก่อน/หลัง
  appliedRosterVersion?: number;
}

OpenShiftPayload {
  date; shiftCode; slots: number;      // ปกติ 1
  requirement: { role: "B1"|"B2"|"MECH"; aircraftTypeCode?; engineCode?; airlineCode? };
  createdFrom: "LEAVE"|"MANUAL"|"AUTOROSTER_GAP"|"CALLOUT";
  selectionMode: "PLANNER_PICK"|"FIRST_VALID";   // จอ 28c = PLANNER_PICK (ค่าเริ่มต้นตั้งต่อสถานี)
  closesAt: "2027-01-05T11:00:00Z";
  offeredTo: { staffId; offeredAt; response: "NONE"|"INTERESTED"|"DECLINED"; respondedAt? }[];
  fallback: "SUGGEST_OT_OR_CALLIN";    // ถ้าไม่มีคนรับ
  filledBy?: { staffId; at; by }[];
}

OtPayload {
  planning: "PLANNED"|"UNPLANNED";
  kind: "EXTEND_SHIFT"|"CALL_IN_OFF_DUTY"|"ACTUAL_OVERRUN";   // ACTUAL_OVERRUN = จากระบบลงเวลา
  staffId; date;
  startAt; endAt; minutes: number;     // UTC + นาทีที่ขอ
  plannedMinutes?; actualMinutes?;     // ACTUAL_OVERRUN: ตามแผน vs จริง (จาก Human OS)
  cause: { flightId?; segmentId?; text };          // "B1 A350 · CRS XD ไม่มีคน 19–23"
  metrics: {                            // ณ เวลาตรวจ (ตัวเลขดิบ เป็นนาที)
    otMonthBefore; otMonthAfter;
    ot7dNetOver48: number; ot7dCap: 2160;           // 36 ชม.
    duty7d: number; duty7dCap: 4320;                 // 72 ชม.
    nextShift?: { date; shiftCode; startAt }; restBeforeNextMin?;
  };
  exportStatus: "NOT_READY"|"QUEUED"|"SENT"|"FAILED";   // ส่งให้ Human OS
  exportedAt?; exportRef?;
}

CalloutPayload {
  eventKind: "AOG"|"CALLOUT"|"SICK_LEAVE"|"EMERGENCY_LEAVE"|"DELAY"|"OTHER";
  flightId?; registration?; aircraftTypeCode?; engineCode?; airlineCode?; bay?; defectText?;
  openedAt; responseTargetMin: 45;     // ★ ค่ามาจากการตั้งค่าสถานี
  needs: { role: "B1"|"B2"|"MECH"; aircraftTypeCode?; count: number }[];
  callees: CalloutCallee[];
  closedAt?; outcome?: "RESOLVED"|"NO_STAFF_FOUND"|"CANCELLED_BY_OPS";
}
CalloutCallee {
  staffId; sourceTier: 1|2|3|4;        // 1 คนในกะ 2 ยืดกะ 3 คนที่หยุด 4 สถานีอื่น
  action: "REASSIGN"|"EXTEND_SHIFT"|"CALL_IN"|"REQUEST_STATION";
  calledAt; calledBy; etaAt?;
  ackAt?; enRouteAt?; arrivedAt?; declinedAt?; releasedAt?;
  escalation?: { phoneDueAt; phoneCalledAt?; phoneCalledBy? };
  otRequestId?;                        // CALL_IN / EXTEND_SHIFT สร้าง OT UNPLANNED ให้อัตโนมัติ
  checkResult: CheckResult;
}

ScheduleChangePayload {
  changes: { staffId; date; fromShiftCode; toShiftCode; entryId; rowVersion }[];
  periodId; basedOnVersion: number;
  appliedRosterVersion?: number;
}
```

### 1.3 Entity ใหม่อื่น ๆ
```ts
StationRequestPolicy {                 // ตั้งต่อสถานี
  stationCode;
  swapAutoApprove: boolean;            // §6 "แลกกะอนุมัติอัตโนมัติเมื่อผ่านกฎทั้งหมด (ตั้งต่อสถานี)"
  swapApproverRoles: ("STATION_MANAGER"|"SHIFT_LEAD")[];
  openShiftDefaultSelectionMode: "PLANNER_PICK"|"FIRST_VALID";
  openShiftDefaultCloseHoursBefore: number;
  autoOpenShiftFromLeave: boolean;
  calloutResponseTargetMin: number;    // 45 ในจอ 28e ★
  calloutAckEscalateMin: 10;           // §10 โทรถ้าไม่รับทราบใน 10 นาที
  dutyEngineerEditWindowHours: 24;     // §13 แก้หน้างานได้ภายใน 24 ชม. (ตั้งต่อสถานี)
  rowVersion;
}
RosterAcknowledgement { periodId; version; staffId; status: "PENDING"|"ACKNOWLEDGED"|"PROBLEM_REPORTED"; dueAt; ackAt? }
RosterProblemReport  { id; periodId; version; staffId; dates: string[]; category; text; status: "OPEN"|"ANSWERED"|"CLOSED"; answer?; answeredBy? }
NotificationDelivery {                 // ขยาย Notification ใน 00 §7.8
  id; recipientId; channel: "EMAIL"|"CALENDAR"|"WEB"|"LINE";
  mode: "AUTO"|"MANUAL";               // MANUAL = duty engineer ส่ง LINE เองแล้วกด "บันทึกว่าแจ้งแล้ว"
  template; language: "th"|"en"; relatedEntity: { entity; entityId };
  status; sentAt?; readAt?; ackAt?; recordedBy?;
  ackRequired: boolean; ackDueAt?; escalatedAt?;
}
```

---

## 2. สรุป endpoint

บทบาทย่อ: **PL** Planner · **SM** หัวหน้าสถานี · **DE** หัวหน้ากะ / duty engineer · **QA** · **HR** · **TECH** ช่าง · **SYS** ระบบต่อระบบ · ◐ = เฉพาะสถานีของตัวเอง

| # | Method | Path | Purpose | Screens | Roles |
|---|---|---|---|---|---|
| 1 | POST | `/roster/requests/search` | กล่องงานรวม + ตัวนับต่อ type / ตัวกรอง | 28, 28a–e, 5b | PL · SM◐ · DE◐ · HR(ดู) · QA(ดูเหตุด่วน) · TECH(ของตัวเอง) |
| 2 | GET | `/roster/requests/counters` | ตัวเลขบนเมนูซ้าย (เบา) | sidebar | เหมือน #1 |
| 3 | GET | `/roster/requests/{id}` | รายละเอียด + ขั้นตอน + ผลตรวจ + เรื่องที่เชื่อมกัน + ประวัติ | 28a–e | เหมือน #1 |
| 4 | POST | `/roster/requests/{id}/approve` | อนุมัติ (SWAP · OT · SCHEDULE_CHANGE) · dryRun | 28b, 28d | SM◐ · DE◐ (แลกกะ) · SM◐ (OT) · PL/SM (คำขอแก้) |
| 5 | POST | `/roster/requests/{id}/reject` | ไม่อนุมัติ | 28b, 28d | เหมือน #4 |
| 6 | POST | `/roster/requests/{id}/cancel` | ผู้ขอยกเลิก / ยกเลิกเหตุ | 28b–e, 5b | ผู้ขอ · PL · SM◐ |
| 7 | GET | `/roster/leaves/{leaveRef}/impact` | ผลกระทบของลา (ลิงก์จากผู้อนุมัติใน Human OS) | 28a | PL · SM◐ · DE◐ · HR · ผู้อนุมัติลาของคนนั้น |
| 8 | POST | `/roster/leaves/{leaveRef}/impact/share` | ส่งสรุปผลกระทบให้ผู้อนุมัติใน Human OS | 28a | PL · SM◐ · DE◐ |
| 9 | POST | `/roster/integrations/human-os/leave-events` | Human OS แจ้งลาใหม่ / เปลี่ยนสถานะ → สร้าง open shift อัตโนมัติ | — | SYS |
| 10 | POST | `/roster/requests/swaps/candidates` | หาคนที่แลกด้วยได้ + ตรวจล่วงหน้า | 28b, 5b | TECH(ตัวเอง) · PL · SM◐ |
| 11 | POST | `/roster/requests/swaps` | สร้างคำขอแลกกะ · dryRun | 28b, 5b | TECH(ตัวเอง) · PL ★ · SM◐ ★ |
| 12 | POST | `/roster/requests/{id}/respond` | คู่แลกยอมรับ / ปฏิเสธ | 5b | TECH (คู่แลกเท่านั้น) |
| 13 | GET | `/roster/stations/{stationCode}/request-policy` | อ่านนโยบายคำขอของสถานี | 28b, 28c, 28e | ทุกบทบาทที่เห็นสถานี |
| 14 | PUT | `/roster/stations/{stationCode}/request-policy` | แก้นโยบาย (อนุมัติอัตโนมัติ ฯลฯ) | (ตั้งค่า · 06) | PL · SM◐ ★ |
| 15 | POST | `/roster/requests/open-shifts` | สร้าง open shift เอง · dryRun | 28c | PL · SM◐ · DE◐ |
| 16 | GET | `/roster/requests/{id}/candidates` | รายชื่อที่รับได้ (open shift: เรียงความเป็นธรรม · เหตุด่วน: เรียง 4 แหล่ง) | 28c, 28e | PL · SM◐ · DE◐ |
| 17 | POST | `/roster/requests/{id}/offer` | ส่ง / ส่งเตือนซ้ำ open shift ให้คนที่ตรง | 28c | PL · SM◐ · DE◐ |
| 18 | POST | `/roster/requests/{id}/claim` | ช่างกด "สนใจ / รับ" open shift | 5b | TECH (ที่ได้รับ offer หรือผ่านด่าน) |
| 19 | POST | `/roster/requests/{id}/assign` | เลือกคนรับ open shift · dryRun | 28c | PL · SM◐ · DE◐ |
| 20 | POST | `/roster/requests/{id}/close` | ปิดรับ open shift / ปิดเหตุด่วน | 28c, 28e | PL · SM◐ · DE◐ |
| 21 | POST | `/roster/requests/ot` | ขอ OT ที่วางแผน (ยืดกะ / เรียกคนที่หยุด) · dryRun | 28d | PL · SM◐ · DE◐ |
| 22 | POST | `/roster/requests/ot/actuals/confirm` | ยืนยัน OT จริงจากระบบลงเวลา (หลายรายการ) | 28d | SM◐ ★ |
| 23 | POST | `/roster/requests/{id}/export-human-os` | ส่ง / ส่งซ้ำ OT ที่อนุมัติไป Human OS | 28d | PL · SM◐ · HR |
| 24 | POST | `/roster/requests/urgent-events` | เปิดเหตุ AOG / call-out | 28, 28e | DE◐ · SM◐ · PL |
| 25 | POST | `/roster/requests/{id}/call` | เรียก / ย้ายงาน / ยืดกะ / ขอสถานีอื่น · dryRun | 28e | DE◐ · SM◐ · PL |
| 26 | POST | `/roster/requests/{id}/progress` | บันทึกรับทราบ · โทรแล้ว · กำลังมา · มาถึง · ปฏิเสธ | 28e, 5b | DE◐ · SM◐ · TECH (ของตัวเอง: ACK / DECLINE) |
| 27 | POST | `/roster/requests/{id}/suggestions/{suggestionId}/apply` | ใช้ข้อเสนอของระบบ (เช่น ปรับกะ D ถัดไป) · dryRun | 28e, 28a | DE◐ · SM◐ · PL |
| 28 | POST | `/roster/requests/schedule-changes` | duty engineer ส่งคำขอแก้ตาราง (นอกช่วง 24 ชม.) · dryRun | 28, 27 | DE◐ |
| 29 | GET | `/roster/me/work` | หน้าแรกงานของฉัน (รวมทุกอย่างในครั้งเดียว) | 5b | TECH (และทุกคนที่มี staffId) |
| 30 | GET | `/roster/me/flights` | เที่ยวของฉันตามช่วงวัน | 5b | ตัวเอง |
| 31 | GET | `/roster/me/roster` | ตารางเข้างานของฉันตามช่วงวัน + ชั่วโมง | 5b | ตัวเอง |
| 32 | POST | `/roster/me/roster-periods/{periodId}/acknowledge` | รับทราบตารางเวอร์ชันที่ publish | 5b | ตัวเอง |
| 33 | POST | `/roster/me/roster-periods/{periodId}/problems` | แจ้งปัญหาตาราง | 5b | ตัวเอง |
| 34 | GET | `/roster/me/open-shifts` | open shift ที่ฉันรับได้ | 5b | ตัวเอง |
| 35 | POST | `/roster/me/notifications/search` | รายการแจ้งเตือนของฉัน | 5b | ตัวเอง |
| 36 | POST | `/roster/me/notifications/{id}/read` | อ่านแล้ว | 5b | ตัวเอง |
| 37 | POST | `/roster/me/notifications/{id}/acknowledge` | รับทราบ (การเปลี่ยนคน · เรียกด่วน) | 5b | ตัวเอง |
| 38 | GET | `/roster/me/calendar-subscription` | URL ปฏิทิน (ICS) ของฉัน | 5b | ตัวเอง |
| 39 | POST | `/roster/me/calendar-subscription/rotate` | ออก URL ใหม่ (URL เดิมใช้ไม่ได้) | 5b | ตัวเอง |
| 40 | GET | `/roster/calendar/{token}.ics` | feed ปฏิทิน (ไม่ใช้ SSO · ใช้ token) | ปฏิทินมือถือ | ผู้ถือ token |
| 41 | PUT | `/roster/me/preferences` | ภาษา TH / EN และค่าส่วนตัว | 5b, sidebar | ตัวเอง |
| 42 | POST | `/roster/notifications/search` | ประวัติการแจ้งและการรับทราบ | 28e, 36 | PL · SM◐ · DE◐ · HR(ดู) |
| 43 | POST | `/roster/notifications/render-message` | สร้างข้อความสำเร็จรูป (LINE ช่วงนำร่อง) | 28e, 9a/9b, 36 | DE◐ · SM◐ · PL |
| 44 | POST | `/roster/notifications/manual-deliveries` | "บันทึกว่าแจ้งแล้ว" | 28e, 9a/9b, 36 | DE◐ · SM◐ · PL |

รวม **44 endpoint**

---

## 3. กล่องงานรวม (หน้า 28)

### 3.1 `POST /roster/requests/search`
**ใช้ทำอะไร:** รายการคำขอและเหตุการณ์ของสถานี พร้อมตัวนับต่อ type และตัวกรองด่วน (ทั้งหมด · ด่วน · รออนุมัติ · ติดกฎ) ใช้ทั้งหน้ารวม 28 และหน้าแยก 28a–e (ส่ง `types` ตัวเดียว)

**สิทธิ์:** PL ทุกสถานีที่มีสิทธิ์ · SM / DE เฉพาะสถานีของตัวเอง · HR ดู · QA ดูเฉพาะ `CALLOUT` · TECH server บังคับ `scope = "MINE"` (เห็นเฉพาะที่ตัวเองเป็นผู้ขอ / คนที่ได้รับผล / ได้รับ offer)

```jsonc
// request
{
  "stationCodes": ["BKK"],                 // ว่าง = ทุกสถานีที่มีสิทธิ์
  "types": ["SWAP","OPEN_SHIFT"],          // ว่าง = ทุก type
  "quickFilter": "ALL",                    // ALL | URGENT | PENDING_APPROVAL | RULE_ISSUE
  "needsMyAction": false,                  // true = เฉพาะเรื่องที่รอฉัน (ดูกติกาด้านล่าง)
  "scope": "STATION",                      // STATION | MINE
  "statuses": ["PENDING"],                 // ไม่ส่ง = ค่าเริ่มต้น "เปิดอยู่" (PENDING) + ปิดใน 7 วันล่าสุด
  "dateFrom": "2026-12-01", "dateTo": "2027-01-31",   // ช่วงวันที่ได้รับผล (LT)
  "staffId": null,                         // กรองตามคน
  "q": "HS-XXG",                           // ค้นชื่อ / requestNo / ทะเบียน / เที่ยวบิน
  "page": 1, "perPage": 50,
  "sort": [{ "field": "priority", "dir": "desc" }, { "field": "dueAt", "dir": "asc" }]
}
```
```jsonc
// response
{
  "message": "success",
  "responseData": {
    "items": [
      {
        "requestId": 812, "requestNo": "REQ-BKK-2026-00812",
        "type": "CALLOUT", "status": "PENDING", "stage": "CALLED",
        "priority": "URGENT", "ruleIssue": false,
        "stationCode": "BKK", "dateFrom": "2026-12-17", "dateTo": "2026-12-17",
        "title": { "code": "CALLOUT_AOG", "params": { "registration": "HS-XXG" } },  // frontend แปลเอง
        "subtitle": { "code": "CALLOUT_EN_ROUTE", "params": { "shiftCode": "N" } },
        "subjects": [{ "staffId": 2044, "shortName": "Chaiwat P." }],
        "requestedBy": { "staffId": 1002, "shortName": "Pongsak W." },
        "createdAt": "2026-12-16T19:10:00Z", "dueAt": "2026-12-16T19:55:00Z",
        "checkOutcome": "WARN",                // สรุปจาก checkResult
        "needsMyAction": true,
        "myActions": ["CALL","PROGRESS","CLOSE"]   // ปุ่มที่ผู้ใช้นี้กดได้ (server คิดจากสิทธิ์ + สถานะ)
      }
    ],
    "counters": {
      "byType":   { "ALL": 8, "LEAVE": 2, "SWAP": 2, "OPEN_SHIFT": 1, "OT": 2, "CALLOUT": 1, "SCHEDULE_CHANGE": 0 },
      "byQuick":  { "ALL": 8, "URGENT": 2, "PENDING_APPROVAL": 4, "RULE_ISSUE": 1 },
      "needsMyAction": 3
    }
  },
  "page": 1, "perPage": 50, "total": 8
}
```
**กติกา**
- `counters` คิดตามตัวกรองอื่นทั้งหมด **ยกเว้น** `types` / `quickFilter` ของตัวเอง (เพื่อให้แท็บแสดงตัวเลขของแท็บอื่นถูก)
- `needsMyAction` = จริงเมื่อ: (ก) สถานะรออนุมัติและผู้ใช้มีบทบาท `approverRole` ที่สถานีนั้น และไม่ใช่ผู้ขอ · (ข) ผู้ใช้เป็นคู่แลกที่ยังไม่ตอบ · (ค) open shift ที่ offer ถึงผู้ใช้และยังไม่ตอบ · (ง) CALLOUT ที่เปิดอยู่ในสถานี / กะที่ผู้ใช้เป็น DE · (จ) OT จริงที่ยังไม่มีเหตุผล
- `URGENT`: CALLOUT ที่เปิดอยู่ทุกเรื่อง + คำขอที่กระทบกะที่เริ่มภายใน 24 ชม. หรือทำให้เที่ยวบินขาดคน ★ (เกณฑ์ 24 ชม. รอยืนยัน)
- `RULE_ISSUE`: `checkResult.outcome = BLOCK` หรือมี WARN ที่ยังไม่มีเหตุผล
- รายการ LEAVE มาจากข้อมูลที่ซิงก์จาก Human OS (§4) แสดงรวมในกล่องเดียวกัน แต่แก้ไม่ได้
- `title` / `subtitle` ส่งเป็น**รหัส + params** ตามข้อตกลง 00 §2 (ไม่ส่งข้อความแปล)

**Error:** 400 `VALIDATION_FAILED` · 403 `FORBIDDEN` (ขอสถานีที่ไม่มีสิทธิ์)

### 3.2 `GET /roster/requests/counters?stationCode=BKK`
ตัวนับเบาสำหรับเมนูซ้าย (refresh ทุก 60 วินาทีหรือเมื่อมี push) · คืน `{ byType, byQuick, needsMyAction }` เหมือน §3.1 โดยนับเฉพาะ status `PENDING` · ไม่ส่ง `stationCode` = รวมทุกสถานีที่มีสิทธิ์

### 3.3 `GET /roster/requests/{id}`
**ใช้ทำอะไร:** รายละเอียดด้านขวาของ 28a–e

```jsonc
// response.responseData
{
  "request": { /* RosterRequest เต็ม รวม payload ตาม type */ },
  "steps": [                                     // stepper ด้านบน
    { "stage": "AWAITING_COUNTERPARTY", "state": "DONE",    "at": "2026-12-16T13:14:00Z", "by": 2044 },
    { "stage": "CHECKED",               "state": "DONE",    "at": "2026-12-16T13:14:02Z" },
    { "stage": "AWAITING_APPROVAL",     "state": "CURRENT" },
    { "stage": "APPLIED",               "state": "TODO" }
  ],
  "checkResult": { /* CheckResult ล่าสุด (ตรวจใหม่ทุกครั้งที่เปิด ถ้าเก่ากว่า 5 นาที ★) */ },
  "checkIsStale": false,                         // ตารางเปลี่ยนหลังตรวจครั้งล่าสุด
  "linked": [ { "requestId": 790, "type": "LEAVE", "relation": "CAUSED_BY", "requestNo": "…", "summary": { "code": "…", "params": {} } } ],
  "suggestions": [                               // ข้อเสนอของระบบ ใช้ด้วย #27
    { "suggestionId": "s-1", "kind": "REPLACE_NEXT_SHIFT", "params": { "staffId": 2044, "date": "2026-12-17", "shiftCode": "D", "replacementStaffId": 1002 }, "checkResult": { } }
  ],
  "history": [ { "at": "…", "actorId": 1002, "action": "CALL", "reason": null } ],  // จาก AuditLog
  "notifications": [ { "id": 5501, "recipientId": 2044, "channel": "WEB", "mode": "AUTO", "status": "ACKNOWLEDGED", "ackAt": "…" } ],
  "myActions": ["APPROVE","REJECT"],
  "rowVersion": 4
}
```
**กติกา:** TECH เปิดได้เฉพาะเรื่องของตัวเอง (403 อื่น ๆ) · ข้อมูลคนอื่นแสดง `shortName` เท่านั้นสำหรับผู้ดูทั่วไป (PDPA) · การเปิดดูบันทึก audit เฉพาะเมื่อมีข้อมูลส่วนบุคคล (เช่น วันลาคงเหลือ)

### 3.4 `POST /roster/requests/{id}/approve`
**ใช้กับ:** SWAP · OT · SCHEDULE_CHANGE (LEAVE อนุมัติใน Human OS → 409 `READ_ONLY_SOURCE` · OPEN_SHIFT ใช้ `/assign` · CALLOUT ไม่มีอนุมัติ)

**สิทธิ์:** SWAP: SM◐ / DE◐ ตาม `swapApproverRoles` · OT: SM◐ (★ ข้อ 18 "OT อนุมัติที่ใด") และถ้าขยายกะเกิน 12 ชม. ถึง 16 ชม. ต้อง `SENIOR_MANAGER` · SCHEDULE_CHANGE: PL / SM◐ · **ผู้ขอหรือคนที่ได้รับผลอนุมัติเองไม่ได้** → 403 `SELF_APPROVAL_NOT_ALLOWED`

```jsonc
// request
{
  "rowVersion": 4,
  "dryRun": false,                     // true = ตรวจกฎใหม่และคืน CheckResult โดยไม่บันทึก
  "reason": { "code": "APPROVED_OK", "text": "" },
  "overrideReasons": [                 // ครบทุกข้อ WARN (00 §4)
    { "ruleCode": "OVERLAP_15MIN", "reasonCode": "OPS_NEED", "text": "ดีเลย์" }
  ]
}
// response.responseData
{ "request": { /* status APPROVED, stage APPLIED */ }, "checkResult": { }, "appliedRosterVersion": 4 }
```
**กติกา**
- server **ตรวจกฎใหม่ทุกครั้ง** ก่อนอนุมัติ (ตารางอาจเปลี่ยนหลังยื่น) · BLOCK → 422 `RULE_BLOCKED` · WARN ไม่มีเหตุผลครบ → 422 `OVERRIDE_REASON_REQUIRED` · `APPROVAL_REQUIRED` ที่ต้องผู้อนุมัติระดับสูงกว่า → บันทึกการอนุมัติขั้นนี้ และคง `PENDING` พร้อม `approverRole` ใหม่
- SWAP ต้องอยู่ stage `AWAITING_APPROVAL` (คู่แลกยอมรับแล้ว) ไม่งั้น 409 `INVALID_STATE`
- เมื่ออนุมัติ: เขียนลงตาราง → หลัง publish เป็นการแก้หลัง publish → **เวอร์ชันใหม่ของตาราง + แจ้งและรับทราบใหม่เฉพาะคนที่ได้รับผล** (ใช้กลไกของไฟล์ 02) ★ ยืนยันว่าแลกกะทุกครั้งเพิ่มเวอร์ชันหรือรวมเป็นรายวัน
- ช่วงห้ามแก้ (`freezeFrom`): SCHEDULE_CHANGE / SWAP ที่อนุมัติโดยไม่ใช่ SM → 409 `FROZEN_PERIOD`
- OT ที่อนุมัติ → `exportStatus = QUEUED` (ส่ง Human OS ตามรอบ §8.4)

**Audit:** action `APPROVE` + before / after ของ RosterEntry + CheckResult + `ruleSetVersion`
**แจ้ง:** ผู้ขอและคนที่ได้รับผล · อีเมล + ปฏิทิน + หน้าเว็บ (ตารางแก้หลัง publish) · LINE เฟส 1 · ต้องรับทราบภายใน 24 ชม. (หน้า 36)
**Error:** 403 `FORBIDDEN` / `SELF_APPROVAL_NOT_ALLOWED` · 404 · 409 `VERSION_CONFLICT` / `INVALID_STATE` / `READ_ONLY_SOURCE` / `FROZEN_PERIOD` / `REQUEST_EXPIRED` · 422 `RULE_BLOCKED` / `OVERRIDE_REASON_REQUIRED`

### 3.5 `POST /roster/requests/{id}/reject`
`{ "rowVersion": 4, "reason": { "code": "COVERAGE", "text": "กะ D ขาด B1" } }` — **ต้องมีเหตุผล** (400 ถ้าไม่มี) · self-approval กติกาเดียวกับ §3.4 · แจ้งผู้ขอและคู่แลก (หน้าเว็บ + อีเมล) · audit `REJECT`

### 3.6 `POST /roster/requests/{id}/cancel`
`{ "rowVersion": 4, "reason": { "code": "NO_LONGER_NEEDED", "text": "" } }`
- ผู้ขอยกเลิกได้ก่อนอนุมัติ · หลังอนุมัติ (APPLIED) ยกเลิกไม่ได้ → ต้องสร้างคำขอใหม่ (409 `INVALID_STATE`)
- OPEN_SHIFT ที่ระบบสร้างจากลา: ยกเลิกอัตโนมัติเมื่อลาถูกยกเลิกใน Human OS (§4.3)
- CALLOUT: ใช้เมื่อเปิดเหตุผิด (`outcome = CANCELLED_BY_OPS`) · ปล่อยคนที่ถูกเรียกพร้อมแจ้ง

---

## 4. ลา (หน้า 28a) · อ่านจาก Human OS

หลักการ (§3, §6, §13): **ลายื่นและอนุมัติใน Human OS** · Platform อ่านลาที่อนุมัติ และแสดงลารออนุมัติชั่วคราว · planner สร้าง / แก้ลาไม่ได้ (`READ_ONLY_SOURCE`) · ผู้อนุมัติใน Human OS กดลิงก์มาดูผลกระทบ · ลาที่อนุมัติหลัง publish สร้าง open shift อัตโนมัติ · ลาป่วย / ฉุกเฉินในวันใช้ขั้นตอนเหตุการณ์ด่วน

รายการลาในกล่องงาน = `RosterRequest` ที่ `type = LEAVE`, `source = HUMAN_OS`, `sourceRef = leaveRef` · ไม่มี endpoint สร้างลา

### 4.1 `GET /roster/leaves/{leaveRef}/impact`
**ใช้ทำอะไร:** หน้า 28a ทั้งในแอปและจากลิงก์ที่ Human OS ฝังให้ผู้อนุมัติลา (เช่น `https://<platform>/roster/requests/leave?leaveRef=LV-2026-004512`)
**สิทธิ์:** PL · SM◐ · DE◐ · HR · **ผู้อนุมัติลาของคนนั้นใน Human OS** (server ตรวจกับ Human OS ว่าผู้ใช้เป็นผู้อนุมัติของ leaveRef นี้ ★ ต้องมี API จาก Human OS) · เจ้าของลาเห็นของตัวเองแต่ไม่เห็นผลต่อคนอื่น ★

Query: `?refresh=true` บังคับดึงจาก Human OS ใหม่ (ลาที่เพิ่งยื่นอาจยังไม่ซิงก์)

```jsonc
// response.responseData
{
  "leave": {                                     // LeavePayload + สถานะ
    "leaveRef": "LV-2026-004512", "requestId": 790,
    "staff": { "staffId": 1118, "employeeNo": "E1118", "nameTh": "อรุณี จ.", "nameEn": "Arunee J.", "teamName": "D",
               "qualificationsSummary": [{ "role": "B1", "aircraftTypeCode": "A320" }] },
    "leaveType": "ANNUAL", "dates": ["2027-01-08","2027-01-09","2027-01-10"], "days": 3,
    "humanOsStatus": "PENDING",                  // PENDING | APPROVED | REJECTED | CANCELLED
    "submittedAt": "2026-12-15T02:00:00Z",
    "balance": { "before": 12, "after": 9, "unit": "DAY" },
    "blackout": { "inBlackout": false },
    "approverName": "หัวหน้ากะทีม D",
    "source": "HUMAN_OS", "sourceRef": "LV-2026-004512", "syncedAt": "2026-12-16T23:00:00Z"
  },
  "affectedShifts": [ { "date": "2027-01-08", "shiftCode": "D" }, { "date": "2027-01-09", "shiftCode": "N" }, { "date": "2027-01-10", "shiftCode": "N" } ],
  "coverage": [                                  // ผลต่อกะ ตามคุณสมบัติของคนที่ลา
    { "date": "2027-01-08", "shiftCode": "D", "group": { "role": "B1", "aircraftTypeCode": "A320", "teamName": "D" },
      "before": 2, "after": 1, "required": 1, "status": "OK" },
    { "date": "2027-01-09", "shiftCode": "N", "group": { "role": "B1", "aircraftTypeCode": "A320", "teamName": "D" },
      "before": 1, "after": 0, "required": 1, "status": "SHORT" }
  ],
  "crsRemaining": [                              // CS ที่เหลือเซ็น CRS ได้ต่อแบบเครื่อง ในกะนั้น (ไม่รวมคนลา)
    { "date": "2027-01-09", "shiftCode": "N", "aircraftTypeCode": "A320", "b1": 0, "b2": 1, "flightsNeedingCrs": 6 }
  ],
  "concurrentLeaves": [ { "date": "2027-01-09", "teamName": "D", "count": 2, "staffIds": [1118, 1120] } ],
  "checkResult": { /* CheckResult · gate null · เช่น ruleCode TEAM_CONCURRENT_LEAVE (WARN), LEAVE_BALANCE (INFO) */ },
  "plannedFollowUps": [                          // สิ่งที่ระบบจะทำเมื่ออนุมัติ
    { "kind": "AUTO_OPEN_SHIFT", "date": "2027-01-09", "shiftCode": "N", "requirement": { "role": "B1", "aircraftTypeCode": "A320" } }
  ],
  "rosterPeriod": { "periodId": 55, "status": "PUBLISHED", "publishedVersion": 3 }
}
```
**กติกา**
- คำนวณจากตารางเวอร์ชันล่าสุด (publish แล้ว หรือร่างถ้ายังไม่ publish) · `coverage` นับตาม manning ของเที่ยวบินในกะนั้น (WorkSegment) ★ ยืนยันว่าเทียบต่อ "ทีม" หรือ "ทั้งสถานี" (จอแสดงต่อทีม D)
- `balance` และ `blackout` มาจาก Human OS ถ้าเรียกไม่ได้ ให้คืนค่า `null` พร้อม `warnings: ["UPSTREAM_UNAVAILABLE"]` (ไม่ทำให้ทั้งหน้า error) · ถ้าลาเองหาไม่ได้ → 503 `UPSTREAM_UNAVAILABLE`
- ไม่มีปุ่มอนุมัติในหน้านี้ · ปุ่ม "เปิดใน Human OS ↗" ใช้ `humanOsUrl` จาก lookups
- Audit: `VIEW_PERSONAL` (เปิดดูวันลาคงเหลือ = ข้อมูลส่วนบุคคล)

**Error:** 403 · 404 (ไม่พบ leaveRef) · 503 `UPSTREAM_UNAVAILABLE`

### 4.2 `POST /roster/leaves/{leaveRef}/impact/share`
ปุ่ม "ส่งผลกระทบให้ผู้อนุมัติ" · ส่งอีเมล (และหน้าเว็บ ถ้าผู้อนุมัติมีบัญชี Platform) พร้อมสรุปและลิงก์ไป §4.1
```jsonc
{ "note": "9 ม.ค. ทีม D ลาพร้อมกัน 2 คน", "language": "th" }   // language ไม่ส่ง = ตามภาษาผู้รับ
// response: { "notificationIds": [6001] }
```
ส่งซ้ำได้ (ไม่จำกัด แต่ server กันส่งซ้ำภายใน 10 นาที → 409 `INVALID_STATE` ★) · audit `SHARE_IMPACT`

### 4.3 `POST /roster/integrations/human-os/leave-events` (ระบบต่อระบบ)
**ใช้ทำอะไร:** Human OS แจ้งลาใหม่ / เปลี่ยนสถานะ (★ ยังไม่รู้ว่า Human OS ส่ง webhook ได้หรือต้องดึงเป็นรอบ ถ้าดึงเป็นรอบ ให้ job ภายในเรียก logic เดียวกัน)
**สิทธิ์:** service account (mTLS หรือ API key) ไม่ใช่ผู้ใช้

```jsonc
{
  "events": [
    { "eventId": "hos-evt-99812", "leaveRef": "LV-2026-004512", "employeeNo": "E1118",
      "leaveType": "ANNUAL", "dates": ["2027-01-08","2027-01-09","2027-01-10"],
      "status": "APPROVED", "occurredAt": "2026-12-18T03:00:00Z" }
  ]
}
// response: { "accepted": 1, "duplicates": 0, "createdOpenShiftRequestIds": [835] }
```
**กติกาสร้าง open shift อัตโนมัติ**
1. idempotent ตาม `eventId`
2. อัปเดต / สร้าง `RosterRequest` LEAVE (status สะท้อน Human OS) และ `RosterEntry.leave` (ไฟล์ 02)
3. ถ้า `status = APPROVED` **และ**ช่วงวันลาอยู่ในตารางที่ `PUBLISHED` **และ** `StationRequestPolicy.autoOpenShiftFromLeave = true`: สร้าง OPEN_SHIFT ต่อกะที่ได้รับผล โดย `origin = SYSTEM_LEAVE`, `createdFrom = LEAVE`, `linked` ไปที่ลา, `closesAt` ตาม `openShiftDefaultCloseHoursBefore`
   - ★ สร้างทุกกะที่คนลามีเวร หรือเฉพาะกะที่ความครอบคลุมต่ำกว่าที่ต้องการ (จอ 28a สร้างเฉพาะ 9 ม.ค. ที่ขาด) — ร่างนี้ใช้ "เฉพาะกะที่ขาด" รอยืนยัน
   - ลาที่ยื่นก่อนเริ่มทำร่างรวมในร่างตั้งแต่แรก ไม่สร้าง open shift
4. ถ้า `status = CANCELLED / REJECTED` หลังสร้าง open shift ไปแล้ว: ยกเลิก open shift ที่ยังไม่มีคนรับ · ถ้ามีคนรับแล้ว → ไม่ย้อนอัตโนมัติ สร้างรายการใน "ต้องทำ" ให้ Planner ★
5. ลาป่วย / ฉุกเฉินที่กระทบกะภายใน 24 ชม. → ตั้ง `priority = URGENT` และใส่ `suggestions: [{ kind: "OPEN_URGENT_EVENT" }]` (ไม่สร้าง open shift เพราะใช้ขั้นตอนเหตุการณ์ด่วน)

**แจ้ง:** Planner / SM ของสถานี (หน้าเว็บ) · open shift ที่สร้าง → ส่ง offer ตาม §6.3

---

## 5. แลกกะ (หน้า 28b, 5b)

ลำดับ: ยื่น (ช่าง หรือ planner) → คู่แลกยอมรับ → ระบบตรวจ → อนุมัติอัตโนมัติ (ถ้าผ่านทุกกฎและสถานีเปิด) หรือรอผู้อนุมัติ → ลงตาราง

### 5.1 `POST /roster/requests/swaps/candidates`
**ใช้ทำอะไร:** ช่างเลือกวัน/กะของตัวเอง แล้วดูว่าแลกกับใครได้บ้าง (ตรวจกฎล่วงหน้าให้ทั้งสองฝ่าย)
```jsonc
// request
{ "staffId": 2001,                      // TECH: server บังคับเป็นตัวเอง
  "date": "2026-12-22",                 // กะของผู้ขอที่ต้องการแลก
  "targetDateFrom": "2026-12-20", "targetDateTo": "2026-12-28",
  "sameQualificationOnly": true }
// response.responseData
{ "items": [
  { "staffId": 2044, "shortName": "Chaiwat P.", "teamName": "C",
    "theirDate": "2026-12-24", "theirShiftCode": "D",
    "outcome": "PASS",                  // ผลตรวจรวมทั้งสองฝ่าย
    "checkResult": { } }
] }
```
**กติกา:** แสดงเฉพาะคนในสถานีเดียวกันที่มีเวรในช่วง และไม่ลา / ไม่อบรม · เรียง PASS ก่อน · ไม่เปิดเผยเหตุผล BLOCK ที่เป็นข้อมูลส่วนบุคคลของอีกฝ่ายต่อ TECH (แสดงเพียง "ไม่ผ่านกฎ") ★

### 5.2 `POST /roster/requests/swaps`
**สิทธิ์:** TECH สร้างให้ตัวเอง (`requester.staffId` = ตัวเอง) · PL / SM◐ สร้างแทนได้ (★ ตารางสิทธิ์หน้า 32d ให้เฉพาะช่าง แต่จอ 28b มีปุ่ม "+ สร้างการแลกกะ" สำหรับ planner) · กะของทั้งสองต้องอยู่ในตารางที่ publish แล้ว (409 `ROSTER_NOT_PUBLISHED`)

```jsonc
// request
{
  "dryRun": true,
  "stationCode": "BKK",
  "requester":    { "staffId": 2001, "date": "2026-12-22" },
  "counterparty": { "staffId": 2044, "date": "2026-12-24" },
  "reason": { "code": "FAMILY", "text": "ธุระครอบครัว" },
  "counterpartyPreAccepted": false        // PL สร้างแทนหลังคุยกับทั้งสองคนแล้ว → true ★
}
// response.responseData
{
  "request": { /* RosterRequest type SWAP · dryRun = ไม่มี requestId */ },
  "checkResult": { "outcome": "PASS", "items": [ ] },
  "beforeAfter": [
    { "staffId": 2001, "date": "2026-12-22", "before": "D", "after": "OFF" },
    { "staffId": 2001, "date": "2026-12-24", "before": "OFF", "after": "D" }
  ],
  "linkedMoves": [ { "staffId": 2105, "fromDate": "2026-12-22", "toDate": "2026-12-24", "reason": "OJT_FOLLOWS_MENTOR" } ],
  "autoApproveEligible": true
}
```
**กติกา**
- ตรวจด้วย rule engine เดียวกัน (ด่าน 1–6 สำหรับเที่ยวที่ assign ไว้ในกะนั้น + กฎชั่วโมงและพัก) ทั้งสองคน และทั้ง `linkedMoves`
- BLOCK → **บันทึกได้** เป็นคำขอที่ `ruleIssue = true` หรือไม่? → ร่างนี้: dryRun คืน BLOCK และ**ห้ามสร้าง** (422 `RULE_BLOCKED`) ยกเว้น PL / SM ★ (จอ 28 มีรายการ "แลกกะ … ติดกฎ hard · รอผู้เกี่ยวข้อง" แสดงว่าบันทึกได้ — รอยืนยัน)
- ถ้า mentor ย้าย OJT ย้ายตามอัตโนมัติ (soft rule · ถ้าย้ายไม่ได้ → WARN)
- สร้างแล้ว stage `AWAITING_COUNTERPARTY` · แจ้งคู่แลก (หน้าเว็บ + อีเมล · LINE เฟส 1) · คำขอหมดอายุเมื่อถึงเวลาเริ่มกะแรกที่แลก → `EXPIRED`

**Error:** 403 (TECH สร้างแทนคนอื่น) · 409 `ROSTER_NOT_PUBLISHED` / `FROZEN_PERIOD` · 422 `RULE_BLOCKED`

### 5.3 `POST /roster/requests/{id}/respond`
คู่แลกตอบ (จากหน้าเว็บงานของฉัน)
```jsonc
{ "rowVersion": 1, "decision": "ACCEPTED", "text": "" }   // ACCEPTED | DECLINED
// response.responseData: { "request": { }, "checkResult": { }, "autoApproved": true }
```
- เฉพาะ `counterparty.staffId` (403 อื่น) · stage ต้องเป็น `AWAITING_COUNTERPARTY` (409 `INVALID_STATE`)
- `DECLINED` → status `REJECTED`, reason จากคู่แลก
- `ACCEPTED` → ตรวจกฎใหม่ทันที แล้ว:
  - outcome `PASS` และ `swapAutoApprove = true` → status `AUTO_APPROVED` ลงตาราง (`approverId = null`, audit actor = `SYSTEM` พร้อม policy version) และแจ้งทั้งสองฝ่าย + หัวหน้ากะ
  - outcome `WARN` / `APPROVAL_REQUIRED` หรือสถานีปิดอนุมัติอัตโนมัติ → stage `AWAITING_APPROVAL` แจ้งผู้อนุมัติ
  - outcome `BLOCK` → คง `PENDING` + `ruleIssue = true` แจ้งผู้ขอ (ผู้ขอยกเลิกหรือ PL แก้)

### 5.4 `GET` / `PUT /roster/stations/{stationCode}/request-policy`
อ่าน / แก้ `StationRequestPolicy` (§1.3) · PUT ส่ง `rowVersion` + `reason` · สิทธิ์แก้ PL / SM◐ ★ (หรือเป็นของหน้า 06 ตั้งค่าสถานี) · audit `UPDATE_POLICY` · การเปลี่ยน `swapAutoApprove` มีผลกับคำขอที่ยื่นหลังเปลี่ยนเท่านั้น

---

## 6. Open shift (หน้า 28c, 5b)

### 6.1 `POST /roster/requests/open-shifts`
สร้างเอง (ปุ่ม "+ สร้าง open shift") · ระบบสร้างเองจากลา (§4.3) และจาก auto-roster (`AUTOROSTER_GAP`, ไฟล์ 02) ใช้ logic เดียวกัน
```jsonc
{
  "dryRun": false,
  "stationCode": "BKK", "date": "2027-01-09", "shiftCode": "N", "slots": 1,
  "requirement": { "role": "B1", "aircraftTypeCode": "A320" },
  "selectionMode": "PLANNER_PICK",          // ไม่ส่ง = ค่าของสถานี
  "closesAt": "2027-01-05T11:00:00Z",
  "offerNow": true,                          // ส่งให้คนที่ตรงทันที
  "linkedRequestId": 790,
  "reason": { "code": "LEAVE_COVER", "text": "" }
}
// response.responseData: { "request": { }, "candidateCount": 6 }
```
- `closesAt` ต้องก่อนเวลาเริ่มกะ (400) · ตรวจว่ากะนั้นยังขาดคนจริง ถ้าไม่ขาด → WARN `NO_SHORTAGE` (ต้องใส่เหตุผล)

### 6.2 `GET /roster/requests/{id}/candidates`
ใช้ทั้ง OPEN_SHIFT และ CALLOUT · server คำนวณสด
```jsonc
// query: ?includeIneligible=true
// response.responseData — OPEN_SHIFT
{
  "rankingBasis": ["NIGHT_SHIFTS_MONTH","OT_MONTH","REST_BEFORE"],   // ★ น้ำหนักจากกฎ soft ของสถานี
  "items": [
    { "staffId": 2044, "shortName": "Chaiwat P.", "teamName": "C",
      "rank": 1, "recommended": true,
      "fairness": { "nightShiftsMonth": 5, "otMonthMin": 0, "restBeforeMin": 2880 },
      "offerResponse": "INTERESTED",           // NONE | INTERESTED | DECLINED | NOT_OFFERED
      "availability": "AVAILABLE",             // AVAILABLE | ROTATED_AWAY | ON_LEAVE | IN_TRAINING
      "outcome": "PASS", "checkResult": { } },
    { "staffId": 3301, "shortName": "Montean T.", "availability": "ROTATED_AWAY", "currentStationCode": "HKT",
      "outcome": "WARN", "checkResult": { } }
  ]
}
```
```jsonc
// response.responseData — CALLOUT (เรียงตาม 4 แหล่ง แล้วตามกฎ soft ในแต่ละแหล่ง)
{
  "tiers": [
    { "sourceTier": 1, "code": "IN_SHIFT",    "searched": true, "found": 1, "note": { "code": "NO_B1_A320_IN_SHIFT" } },
    { "sourceTier": 2, "code": "EXTEND_SHIFT","searched": true, "found": 0, "note": { "code": "NO_SHIFT_ENDING_SOON" } },
    { "sourceTier": 3, "code": "OFF_DUTY",    "searched": true, "found": 2 },
    { "sourceTier": 4, "code": "NEARBY_STATION", "searched": true, "found": 1 }
  ],
  "items": [
    { "staffId": 2210, "shortName": "Wittaya K.", "role": "MECH", "sourceTier": 1, "action": "REASSIGN",
      "releasesFrom": { "flightId": 99120 }, "restSinceLastDutyMin": null, "outcome": "PASS", "checkResult": { } },
    { "staffId": 2044, "shortName": "Chaiwat P.", "role": "B1", "sourceTier": 3, "action": "CALL_IN",
      "volunteer": true, "restSinceLastDutyMin": 840, "travelMin": 37,
      "nextShiftImpact": { "date": "2026-12-17", "shiftCode": "D", "startAt": "2026-12-17T00:00:00Z", "restOkIfDoneBy": "2026-12-16T20:00:00Z" },
      "outcome": "WARN", "checkResult": { } },
    { "stationCode": "HKT", "role": "B1", "aircraftTypeCode": "A320", "count": 1, "sourceTier": 4,
      "action": "REQUEST_STATION", "note": { "code": "ONLY_IF_OVER_1_DAY" } }
  ]
}
```
**กติกา**
- ทุกคนในรายการผ่าน rule engine (ด่าน 0–6) · `includeIneligible=false` (ค่าเริ่มต้น) ซ่อน BLOCK
- แหล่ง ④ คืนเป็นจำนวนต่อสถานี ไม่ใช่รายชื่อ (ข้ามสถานีต้องขอหัวหน้าสถานีปลายทาง) ★
- `volunteer` (สมัครใจรับเรียก) ★ ต้องมีที่เก็บ "แจ้งวันว่าง" (ปุ่มในแอปช่างที่พักไว้) — เฟสแรกให้ถือว่าไม่มีข้อมูล
- ไม่มีเวรสแตนบาย จึงไม่มีแหล่ง STANDBY

### 6.3 `POST /roster/requests/{id}/offer`
```jsonc
{ "mode": "ALL_ELIGIBLE",          // ALL_ELIGIBLE | SELECTED | REMIND (ส่งเตือนเฉพาะคนที่ยังไม่ตอบ)
  "staffIds": [],                  // ใช้กับ SELECTED
  "channels": ["WEB","EMAIL"] }    // ไม่ส่ง = ตามตั้งค่าหน้า 36 (open shift: อีเมล + หน้าเว็บ · LINE เฟส 1)
// response: { "offeredCount": 6, "notificationIds": [ ] }
```
- เฉพาะ stage `OPEN` / `SELECTING` · ไม่ส่งให้คนที่ BLOCK · ส่ง REMIND ซ้ำได้ไม่เกิน 1 ครั้งต่อ 2 ชม. ★

### 6.4 `POST /roster/requests/{id}/claim` (ช่าง)
```jsonc
{ "decision": "INTERESTED" }       // INTERESTED | DECLINED | WITHDRAW
// response.responseData
{ "result": "INTEREST_RECORDED",   // INTEREST_RECORDED | ASSIGNED | DECLINED
  "checkResult": { }, "request": { /* มุมมองของช่าง */ } }
```
**กติกา**
- ผู้กดต้องอยู่ใน `offeredTo` หรือผ่านด่านของ open shift นั้น (403 `NOT_OFFERED`)
- **ตรวจกฎใหม่ ณ เวลากด** · BLOCK → 422 `RULE_BLOCKED`
- `PLANNER_PICK` (จอ 28c): บันทึกความสนใจ → stage `SELECTING` → planner เลือกด้วย §6.5
- `FIRST_VALID`: **คนแรกที่ผ่านกฎได้กะ** — การควบคุมพร้อมกัน:
  1. ใน transaction เดียว: lock แถว open shift (`SELECT … FOR UPDATE` หรือ conditional update `WHERE status='PENDING' AND filledCount < slots AND rowVersion = :v`)
  2. ตรวจกฎกับตารางล่าสุดภายใน lock
  3. ผ่าน → เขียน RosterEntry + `filledBy` + เพิ่ม `filledCount` · ครบ `slots` → status `APPROVED`, stage `FILLED`
  4. คนที่มาทีหลัง → 409 `OPEN_SHIFT_ALREADY_FILLED` (frontend แสดง "มีคนรับแล้ว")
  5. ลำดับยึดเวลาที่ server commit ไม่ใช่เวลาที่กดบนเครื่อง
- หลัง `closesAt` → 409 `REQUEST_EXPIRED`

### 6.5 `POST /roster/requests/{id}/assign`
planner เลือกคน (ปุ่ม "เลือก ชัยวัฒน์ ป.")
```jsonc
{ "rowVersion": 3, "staffId": 2044, "dryRun": false,
  "overrideReasons": [], "reason": { "code": "FAIRNESS", "text": "" } }
// response.responseData: { "request": { "status": "APPROVED", "stage": "FILLED" }, "checkResult": { }, "appliedRosterVersion": 4 }
```
- เลือกคนที่ไม่ได้กดสนใจได้ (ต้องมีเหตุผล) ★ · เลือกคนที่ไม่ใช่อันดับ 1 → บังคับ `reason` (soft rule ความเป็นธรรม = WARN)
- ผู้เลือกต้องไม่ใช่คนที่ได้กะ (`SELF_APPROVAL_NOT_ALLOWED`)
- คนอื่นที่สนใจได้รับแจ้ง "มีคนรับแล้ว" (หน้าเว็บ)

### 6.6 `POST /roster/requests/{id}/close`
```jsonc
// OPEN_SHIFT
{ "rowVersion": 3, "reason": { "code": "NO_TAKER", "text": "" }, "fallback": "CREATE_OT" }   // NONE | CREATE_OT | OPEN_URGENT_EVENT
// CALLOUT
{ "rowVersion": 7, "outcome": "RESOLVED", "closedAt": "2026-12-16T21:40:00Z", "reason": { "code": "AOG_RESOLVED", "text": "" } }
```
- OPEN_SHIFT ปิดเองหรือถึง `closesAt` โดยไม่มีคน → status `EXPIRED` + `suggestions: [CREATE_OT, OPEN_URGENT_EVENT]` + แจ้ง Planner (job ทุก 5 นาที ★)
- `fallback = CREATE_OT` → คืน `followUpRequestId` ของ OT ที่สร้างเป็น `PENDING`
- CALLOUT: ต้องปิดสถานะคนที่ถูกเรียกครบ (มาถึง / ปฏิเสธ / ปล่อย) · status `COMPLETED` ★ · OT ของคนที่ถูกเรียกคิดจากเวลาจริง (Human OS) แล้วเข้าคิวยืนยัน OT จริง

---

## 7. OT (หน้า 28d)

**นิยาม (§7.1, §12):**
- ชั่วโมงสุทธิ = duty − พัก (หัก 1 ชม. หลัง 5 ชม. · ม.27 · พักเกิน 2 ชม. ส่วนเกินนับเป็นเวลาทำงาน)
- **OT = ชั่วโมงสุทธิใน 7 วันที่เกิน 48** · ทำเกิน 8 ชม./วัน แต่รวมไม่เกิน 48 ชม./สัปดาห์ ไม่เป็น OT
- เพดาน (hard · ห้ามบันทึก): OT ใน 7 วัน ≤ 36 ชม. (ม.24–26) · duty ใน 7 วัน ≤ 72 ชม. (IFA C.6.3) · กะ ≤ 12 ชม. · ขยายกะ ≤ 16 ชม. ต้องอนุมัติ Senior Manager (IFA C.6.2) · พักระหว่างกะ ≥ 9 ชม. (IFA C.6.7) · OT ตั้งแต่ 2 ชม. ต้องพัก ≥ 20 นาทีก่อน
- **วางแผน (PLANNED)**: ขอล่วงหน้า (ยืดกะ / เรียกคนที่หยุดเข้ามา) · **ไม่คาดคิด (UNPLANNED)**: เกิดจากเหตุด่วน หรือเวลาจริงเกินแผน (จากระบบลงเวลา)
- ตัวเลขคำนวณใน rule engine ทั้งหมด · API คืนเป็นนาทีใน `params` / `metrics`

### 7.1 `POST /roster/requests/ot`
```jsonc
{
  "dryRun": true,
  "stationCode": "BKK",
  "planning": "PLANNED",
  "kind": "EXTEND_SHIFT",                       // EXTEND_SHIFT | CALL_IN_OFF_DUTY
  "staffId": 2300,
  "startAt": "2027-01-22T12:00:00Z", "endAt": "2027-01-22T16:00:00Z",
  "cause": { "flightId": 120334, "text": "B1 A350 · CRS XD ไม่มีคน 19–23" },
  "linkedRequestId": null,                      // auto-roster run / open shift ที่หมดอายุ
  "overrideReasons": []
}
// response.responseData
{ "request": { "type": "OT", "payload": { "metrics": { "otMonthBefore": 360, "otMonthAfter": 600,
      "ot7dNetOver48": 240, "ot7dCap": 2160, "duty7d": 3120, "duty7dCap": 4320,
      "nextShift": { "date": "2027-01-24", "shiftCode": "D", "startAt": "2027-01-24T00:00:00Z" },
      "restBeforeNextMin": 1920 } } },
  "checkResult": { "outcome": "APPROVAL_REQUIRED", "items": [ ] } }
```
**กติกา**
- OT ทุกรายการ (รวมที่ผ่านกฎ) ต้องมีผู้อนุมัติ ★ (ยังไม่ทราบว่า OT วางแผนบางแบบอนุมัติอัตโนมัติได้หรือไม่) · ผู้อนุมัติ = SM◐ · ขยายกะเกิน 12 ชม. → `approverRole = SENIOR_MANAGER`
- เพดาน 36 / 72 ชม. และพัก 9 ชม. = BLOCK (422) · OT ≥ 2 ชม. ไม่มีพัก 20 นาที → WARN (frontend เสนอใส่ช่วงพัก)
- คนที่ถูกขอ OT ได้รับแจ้ง (หน้าเว็บ + อีเมล) ★ ต้องให้ช่างยินยอมก่อนหรือไม่
- อนุมัติด้วย §3.4 → ลงตาราง (ยืดกะ / เพิ่มกะ) + `exportStatus = QUEUED`

### 7.2 OT จริงรอยืนยัน (จากระบบลงเวลา)
ระบบเทียบเวลาเข้า-ออกจริงจาก Human OS กับกะตามแผนทุกวัน ★ (รอบซิงก์) ถ้าเกินแผนสร้าง `RosterRequest` type OT · `planning = UNPLANNED` · `kind = ACTUAL_OVERRUN` · `origin = SYSTEM_ATTENDANCE` · ระบบเติม `cause` จากเที่ยวที่ดีเลย์ถ้าหาได้ ("XC118 ดีเลย์ 2 ชม.") · ในกล่องงานรวมแสดงเป็นกลุ่ม ("OT จริงรอยืนยัน 3 รายการ") โดย search ส่ง `groupBy: "OT_ACTUAL_BATCH"` ★ หรือ frontend รวมเอง

**`POST /roster/requests/ot/actuals/confirm`**
```jsonc
{
  "items": [
    { "requestId": 901, "rowVersion": 1, "decision": "CONFIRM", "reason": { "code": "FLIGHT_DELAY", "text": "XC118 ดีเลย์ 2 ชม." } },
    { "requestId": 903, "rowVersion": 1, "decision": "CONFIRM", "reason": { "code": "HANDOVER", "text": "ส่งมอบงาน defect" } },
    { "requestId": 904, "rowVersion": 1, "decision": "REJECT",  "reason": { "code": "ATTENDANCE_ERROR", "text": "" } }
  ]
}
// response.responseData
{ "results": [ { "requestId": 901, "ok": true }, { "requestId": 904, "ok": false, "errorCode": "OVERRIDE_REASON_REQUIRED" } ] }
```
- ผลรายรายการ (partial success) · ทุกรายการต้องมีเหตุผลก่อนส่ง HR (`"ต้องระบุก่อนส่ง HR"`) → ไม่มีเหตุผล = 400 รายรายการ
- OT จริงที่ทำให้เกิน 36 ชม. **บันทึกได้** (เกิดขึ้นแล้ว) แต่ติดธงข้อยกเว้นในไฟล์ HR (§14 "OT เกิน 36 ใน 7 วัน") — ไม่ใช่ BLOCK
- `REJECT` = ไม่ใช่ OT (เช่น ลงเวลาผิด) ★ ต้องแจ้ง HR แก้ที่ Human OS หรือไม่
- self-approval: ยืนยัน OT ของตัวเองไม่ได้

### 7.3 `POST /roster/requests/{id}/export-human-os`
`{ "force": false }` · ส่งรายการ OT ที่ `APPROVED` ไป Human OS (ปกติ job ส่งอัตโนมัติ ★ รอบ / รูปแบบรอ HR) · คืน `exportStatus`, `exportRef` · ไม่มีจำนวนเงิน · 409 `INVALID_STATE` ถ้ายังไม่อนุมัติ · 503 `UPSTREAM_UNAVAILABLE`
field ที่ OT record ต้องมีสำหรับรายงาน 33a-2 / ไฟล์ HR (ไฟล์ 06): staffId · date · minutes · planning · kind · cause · reason · approverId · decidedAt · exportStatus · flags (`OVER_36_IN_7D`, `REST_UNDER_9H`, `NO_REASON`, `PUBLIC_HOLIDAY`, `NIGHT_SHIFT`, `SPLIT_SHIFT`)

---

## 8. เหตุการณ์ด่วน AOG / call-out (หน้า 28e)

ขั้นตอน: เปิดเหตุ → เลือกคน (4 แหล่งตามลำดับ) → เรียก → รับทราบ (ภายใน 10 นาที ไม่งั้นโทร) → กำลังมา → มาถึง → จัดการผลต่อกะถัดไป → ปิดเหตุ

**สิทธิ์:** DE◐ ทำได้เฉพาะเวรตัวเองและกะถัดไป (ภายใน `dutyEngineerEditWindowHours`) นอกช่วงนี้ → 403 `OUTSIDE_DUTY_WINDOW` · SM◐ · PL · QA ดูอย่างเดียว

### 8.1 `POST /roster/requests/urgent-events`
```jsonc
{
  "stationCode": "BKK",
  "eventKind": "AOG",                          // AOG | CALLOUT | SICK_LEAVE | EMERGENCY_LEAVE | DELAY | OTHER
  "flightId": 99120, "registration": "HS-XXG", "bay": "108",
  "defectText": "bleed fault",
  "needs": [ { "role": "B1", "aircraftTypeCode": "A320", "count": 1 }, { "role": "MECH", "count": 1 } ],
  "responseTargetMin": 45,                     // ไม่ส่ง = ค่าสถานี
  "linkedRequestId": null,                     // เช่น ลาป่วยวันนี้
  "reason": { "code": "AOG", "text": "" }
}
// response.responseData: { "request": { "type": "CALLOUT", "stage": "OPENED", "priority": "URGENT" }, "candidatesPreview": { /* เหมือน §6.2 */ } }
```
- `SICK_LEAVE` / `EMERGENCY_LEAVE` ต้องมี `subjectStaffId` คนที่ขาด และ `needs` คำนวณจาก assignment ของคนนั้น
- AOG จากระบบ AOG (ถ้ามี feed) สร้างเหตุอัตโนมัติ ★ · เฟสแรก DE เปิดเอง
- แจ้ง: SM / Planner ของสถานี (หน้าเว็บ) · ปรากฏใน Ops Dashboard (ไฟล์ 01)

### 8.2 `POST /roster/requests/{id}/call`
```jsonc
{
  "dryRun": false,
  "callees": [
    { "staffId": 2210, "action": "REASSIGN", "releaseFromFlightId": 99118 },   // แหล่ง 1
    { "staffId": 2044, "action": "CALL_IN", "etaAt": "2026-12-16T19:55:00Z" }  // แหล่ง 3
    // { "stationCode": "HKT", "action": "REQUEST_STATION", "role": "B1", "aircraftTypeCode": "A320" } แหล่ง 4
  ],
  "overrideReasons": [ { "ruleCode": "REST_BEFORE_NEXT_SHIFT", "reasonCode": "AOG", "text": "จะเปลี่ยนกะ D ให้คนอื่น" } ],
  "skipTierReason": null                        // เลือกแหล่งที่ต่ำกว่าทั้งที่แหล่งก่อนหน้ามีคน → ต้องมีเหตุผล
}
// response.responseData
{ "request": { "stage": "CALLED" }, "callees": [ /* CalloutCallee */ ],
  "createdOtRequestIds": [905], "suggestions": [ { "suggestionId": "s-1", "kind": "REPLACE_NEXT_SHIFT" } ] }
```
**กติกา**
- ตรวจกฎต่อคน (ด่าน 0–6) · BLOCK → 422 · WARN ต้องมีเหตุผล (เช่นงานเลย 03:00 จะพักไม่พอก่อนกะ D)
- **ลำดับแหล่ง** บังคับเป็น soft: ข้ามแหล่งได้แต่ต้อง `skipTierReason` (บันทึก audit)
- `REASSIGN` → แก้ Assignment ระดับ ACTUAL ผ่านกลไกเปลี่ยนคน (ไฟล์ 01) + แจ้งคนที่ถูกย้ายและส่งมอบงาน
- `EXTEND_SHIFT` / `CALL_IN` → สร้าง OT `UNPLANNED` อัตโนมัติ (`linked` ไปเหตุนี้) สถานะ PENDING รอยืนยันตามเวลาจริง
- `REQUEST_STATION` → แจ้ง SM ของสถานีปลายทาง (หน้าเว็บ + อีเมล) ★ ขั้นตอนอนุมัติข้ามสถานี
- ถ้าคนที่ถูกเรียกมีกะถัดไปที่พักไม่พอ → ระบบสร้าง `suggestions.REPLACE_NEXT_SHIFT` (เสนอคนแทน) รอ DE ยืนยันด้วย §8.4

**แจ้งคนที่ถูกเรียก:** หน้าเว็บ (push ถ้าเปิดอยู่) + LINE (ช่วงนำร่อง: DE ส่งเองด้วยข้อความสำเร็จรูป §10 · เฟส 1 อัตโนมัติ) · `ackRequired = true`, `ackDueAt = calledAt + calloutAckEscalateMin (10 นาที)` · **ถ้าไม่รับทราบใน 10 นาที** → job ตั้ง `escalation.phoneDueAt` แจ้ง DE (หน้าเว็บ + เสียงเตือนบนหน้าจอ) ให้**โทรศัพท์** แล้ว DE บันทึก `PHONE_CALLED` ด้วย §8.3 · ระบบไม่โทรเอง ★ (ถ้าต้องโทรอัตโนมัติต้องมีระบบโทรศัพท์)

### 8.3 `POST /roster/requests/{id}/progress`
```jsonc
{ "staffId": 2044,
  "event": "ARRIVED",          // ACKNOWLEDGED | DECLINED | PHONE_CALLED | EN_ROUTE | ARRIVED | RELEASED
  "at": "2026-12-16T19:55:00Z",   // ไม่ส่ง = เวลา server
  "text": "" }
// response.responseData: { "callee": { /* CalloutCallee */ }, "request": { "stage": "ARRIVED" } }
```
- TECH ส่งได้เฉพาะของตัวเอง และเฉพาะ `ACKNOWLEDGED` / `DECLINED` (จากหน้าเว็บงานของฉัน · ใช้เหมือน §11.9)
- DE บันทึกแทนได้ทุก event (เช่น ช่างตอบทางโทรศัพท์) · `at` ย้อนหลังได้ไม่เกิน 12 ชม. ★
- `DECLINED` → ระบบเสนอคนถัดไปในรายการ (คืน `nextCandidate`)
- `ARRIVED` ทุกคนครบ `needs` → stage `ARRIVED` · เวลาตอบสนองจริง = `arrivedAt − openedAt` เทียบ `responseTargetMin` (ใช้ในรายงาน)

### 8.4 `POST /roster/requests/{id}/suggestions/{suggestionId}/apply`
```jsonc
{ "dryRun": false, "rowVersion": 7, "reason": { "code": "REST_PROTECTION", "text": "" }, "overrideReasons": [] }
// response.responseData: { "applied": true, "checkResult": { }, "createdRequestIds": [], "appliedRosterVersion": 5 }
```
- `REPLACE_NEXT_SHIFT`: ภายในช่วง 24 ชม. ของ DE → แก้ตารางทันที (แก้หน้างาน) · นอกช่วง → สร้าง SCHEDULE_CHANGE ส่ง Planner/SM แทน (คืน `createdRequestIds`)
- `CREATE_OT` / `OPEN_URGENT_EVENT` / `AUTO_OPEN_SHIFT` ใช้ endpoint เดียวกัน
- แจ้งคนที่ได้รับผล (ตารางแก้หลัง publish: อีเมล + ปฏิทิน + หน้าเว็บ · ต้องรับทราบ)

---

## 9. คำขอแก้ตาราง (duty engineer → Planner / หัวหน้าสถานี)

### 9.1 `POST /roster/requests/schedule-changes`
ใช้เมื่อ DE ต้องแก้วันที่อยู่นอกเวรตัวเอง + กะถัดไป (§13) · แสดงในหน้า 27 "คำขอแก้จาก duty engineer" และในกล่องงานรวม type `SCHEDULE_CHANGE`
```jsonc
{
  "dryRun": true,
  "stationCode": "BKK", "periodId": 55, "basedOnVersion": 3,
  "changes": [ { "staffId": 2044, "date": "2026-12-19", "toShiftCode": "OFF", "entryId": 70011, "rowVersion": 2 } ],
  "reason": { "code": "FATIGUE", "text": "ทำ AOG ข้ามคืน" },
  "linkedRequestId": 812
}
```
- ตรวจกฎทั้งชุดต่อคน (dryRun คืน CheckResult) · BLOCK ยังส่งได้ (ให้ planner หาทางแก้) แต่ `ruleIssue = true` ★
- อนุมัติด้วย §3.4 (PL / SM◐) → เวอร์ชันใหม่ของตาราง · ถ้า `basedOnVersion` เก่ากว่าเวอร์ชันปัจจุบันและช่องเดียวกันถูกแก้ → 409 `VERSION_CONFLICT`
- ช่วงห้ามแก้: PL อนุมัติเองไม่ได้ ต้อง SM (409 `FROZEN_PERIOD`)

---

## 10. ประวัติการแจ้ง และ "บันทึกว่าแจ้งแล้ว" (LINE ช่วงนำร่อง)

ช่องทางตามประเภทข้อความ (§10 + หน้า 36 · ค่าตั้งอยู่ไฟล์ 06):

| ข้อความ | อีเมล | ปฏิทิน | หน้าเว็บ | LINE | Duty engineer | ต้องรับทราบ |
|---|---|---|---|---|---|---|
| ตาราง publish | ✓ | ✓ | ✓ | เฟส 1 | — | ภายใน 3 วัน (ตามกำหนดรับทราบ) |
| ตารางแก้หลัง publish (คนที่ได้รับผล · รวมแลกกะ / open shift / OT ที่อนุมัติ) | ✓ | ✓ | ✓ | เฟส 1 | — | ภายใน 24 ชม. |
| เที่ยวที่ได้รับ / เปลี่ยน / สลับในวัน | — | — | ✓ | เฟส 1 | ✓ | ภายใน 30 นาที |
| open shift ที่รับได้ | ✓ | — | ✓ | เฟส 1 | — | ไม่ต้อง |
| เรียกด่วน (AOG / call-out) | — | — | ✓ | เฟส 1 | ✓ | ภายใน 10 นาที · ไม่ตอบ → โทร |
| คำขอรอฉันตอบ / อนุมัติ (แลกกะ · OT · คำขอแก้) | ✓ ★ | — | ✓ | — | — | ไม่ต้อง |

ช่วงนำร่อง: LINE ส่งเองโดย DE ใช้ข้อความสำเร็จรูป แล้วกด "บันทึกว่าแจ้งแล้ว" · เฟส 1: LINE Official Account ส่งอัตโนมัติรายคน ★ (IT, PDPA) · LINE Notify ปิดบริการแล้ว ห้ามใช้

### 10.1 `POST /roster/notifications/search`
```jsonc
{ "stationCode": "BKK", "dateFrom": "2026-12-16", "dateTo": "2026-12-16",
  "relatedEntity": { "entity": "RosterRequest", "entityId": 812 },   // ไม่บังคับ
  "recipientId": null, "channels": [], "statuses": ["SENT"],          // SENT = ยังไม่รับทราบ
  "ackOverdueOnly": false, "page": 1, "perPage": 50 }
// response.responseData.items[]: NotificationDelivery + { recipient: { staffId, shortName }, recordedByName? }
```
สิทธิ์: PL · SM◐ · DE◐ · HR ดู · ข้อความเต็มไม่คืนเลขใบอนุญาตหรือข้อมูลส่วนบุคคลอื่น

### 10.2 `POST /roster/notifications/render-message`
```jsonc
{ "template": "ASSIGNMENT_CHANGED",            // ASSIGNMENT_CHANGED | CALLOUT | FLIGHT_NOT_SERVICED | ROSTER_CHANGED
  "relatedEntity": { "entity": "Assignment", "entityId": 55012 },
  "recipientIds": [1002, 2077], "language": "th" }   // ไม่ส่ง = ตามภาษาผู้รับแต่ละคน
// response.responseData
{ "messages": [ { "recipientId": 1002, "language": "th",
    "text": "[BKK] เปลี่ยนคน 17 พ.ย.\n5J931/932 13:10–14:20 A320\nCS: Tanawat R. → Pongsak W.\nเหตุผล: ดีเลย์ทำให้เวลาทับ\nรับทราบ: <platform>/me" } ] }
```
ข้อความไม่มีเลขใบอนุญาตหรือข้อมูลส่วนบุคคลอื่น (PDPA) · เวลาเป็น LT ของสถานี · ลิงก์ไป 5b

### 10.3 `POST /roster/notifications/manual-deliveries`
```jsonc
{ "channel": "LINE", "template": "ASSIGNMENT_CHANGED",
  "relatedEntity": { "entity": "Assignment", "entityId": 55012 },
  "recipientIds": [1002, 2077], "sentAt": "2026-11-17T05:22:00Z", "text": "…" }
// response.responseData: { "deliveries": [ { "id": 7001, "mode": "MANUAL", "status": "SENT", "ackRequired": true, "ackDueAt": "…" } ] }
```
- `recordedBy` = ผู้กด · ไม่ได้ยืนยันว่าผู้รับได้รับจริง (แสดงเป็น "duty engineer แจ้ง LINE (บันทึกโดย …)")
- การรับทราบยังมาจากหน้าเว็บ (§11.9) หรือ DE บันทึกแทน · audit `NOTIFY_MANUAL`

---

## 11. หน้าเว็บ "งานของฉัน" (5b)

ผู้ใช้ = คนที่ login ด้วยบัญชีบริษัท (SSO) และมี `staffId` · ทุก endpoint `/roster/me/...` ใช้ `staffId` จาก token เท่านั้น (ไม่รับ staffId จาก client) · ไม่ต้องมีเมนูสิทธิ์ SAMS แบบหน้าอื่น ★ (ช่าง 121 คนต้องมีบัญชี SAMS หรือไม่) · ใช้บนมือถือผ่านเบราว์เซอร์ · เปิดจากลิงก์ในอีเมล / LINE

### 11.1 `GET /roster/me/work?date=2026-11-17`
รวมข้อมูลหน้าแรกในการเรียกครั้งเดียว (มือถือ · ลดจำนวน request) · `date` ไม่ส่ง = วันนี้ตาม LT ของ `currentStationCode`
```jsonc
{
  "me": { "staffId": 2001, "nameTh": "สมชาย ร.", "nameEn": "Somchai R.", "position": "CS", "teamName": "A",
          "stationCode": "BKK", "timezone": "Asia/Bangkok", "language": "th" },
  "today": { "date": "2026-11-17", "shiftCode": "D", "segments": [{ "start": "07:00", "end": "19:00" }], "isWorking": true },
  "pendingAcks": [
    { "kind": "ASSIGNMENT_CHANGE", "notificationId": 5501,
      "summary": { "code": "ASSIGNED_TO_YOU", "params": { "flight": "5J931/932", "startAt": "2026-11-17T06:10:00Z", "endAt": "2026-11-17T07:20:00Z", "aircraftTypeCode": "A320", "role": "CS" } },
      "changedBy": { "shortName": "Pongsak W.", "role": "SHIFT_LEAD" }, "changedAt": "2026-11-17T05:22:00Z",
      "reason": { "code": "DELAY_OVERLAP", "text": "ดีเลย์ทำให้เวลาทับ" }, "ackDueAt": "2026-11-17T05:52:00Z" },
    { "kind": "ROSTER_VERSION", "periodId": 56, "version": 1, "periodLabel": "2027-01", "dueAt": "2026-12-23T16:59:59Z",
      "canReportProblem": true }
  ],
  "flightsToday": [ /* MyFlight §11.2 */ ],
  "next7Days": [
    { "date": "2026-11-18", "shiftCode": "D", "type": "DAY" },
    { "date": "2026-11-23", "shiftCode": "T", "type": "TRAINING", "trainingStatus": "PENDING_CONFIRM" },
    { "date": "2026-11-24", "shiftCode": "S", "type": "SPLIT", "segments": [{ "start": "07:30", "end": "10:30" }, { "start": "15:30", "end": "21:00" }], "netMinutes": 450 }
  ],
  "week": { "dutyMinutes": 2880, "netMinutes": 2640, "ot7dNetOver48": 0, "ot7dCap": 2160 },
  "counts": { "openShiftsAvailable": 2, "myOpenRequests": 1, "unreadNotifications": 3 },
  "links": { "humanOsLeaveUrl": "https://humanos…/leave/new", "calendarSubscription": true },
  "dataFreshness": { "humanOsSyncedAt": "2026-11-16T23:00:00Z" }
}
```

### 11.2 `GET /roster/me/flights?from=2026-11-17&to=2026-11-23`
เที่ยวที่ฉันถูก assign (ระดับ CONFIRMED / ACTUAL · FORECAST แสดงเป็น "เบื้องต้น" ★)
```jsonc
// items[] = MyFlight
{ "flightId": 99001, "assignmentId": 55012, "role": "CS",
  "arrivalFlightNo": "5J931", "departureFlightNo": "5J932", "aircraftTypeCode": "A320", "registration": "RP-C…",
  "segmentKind": "FULL", "startAt": "…Z", "endAt": "…Z", "bay": "105",
  "sta": "…Z", "eta": "…Z", "std": "…Z", "etd": "…Z", "atd": null,
  "opsStatus": "ON_GROUND", "level": "ACTUAL",
  "changeTag": "ASSIGNED_TO_YOU",          // null | ASSIGNED_TO_YOU | TIME_CHANGED | NOT_SERVICED | REMOVED
  "acknowledgedAt": null,
  "teammates": [ { "shortName": "Nattawut T.", "role": "MECH" } ] }
```
- ช่วงไม่เกิน 31 วัน (400) · เฉพาะของตัวเอง · ไม่มีเลขใบอนุญาตของคนอื่น

### 11.3 `GET /roster/me/roster?from=2026-11-01&to=2026-11-30`
RosterEntry ของตัวเองจากเวอร์ชันที่ publish ล่าสุด + ชั่วโมง
```jsonc
{ "entries": [ { "date": "2026-11-18", "shiftCode": "D", "type": "DAY", "segments": [ ], "dutyMinutes": 720, "netMinutes": 660,
                 "leave": null, "trainingBlocks": [], "isOpenShift": false, "changedInVersion": 3 } ],
  "totals": { "dutyMinutes": 0, "netMinutes": 0, "otMinutes": 0, "nightShifts": 0 },
  "periods": [ { "periodId": 55, "publishedVersion": 3, "myAckStatus": "ACKNOWLEDGED" } ] }
```
ลารออนุมัติแสดงพร้อม `leave.status = "PENDING"` · ร่างที่ยังไม่ publish ไม่แสดงต่อช่าง

### 11.4 `POST /roster/me/roster-periods/{periodId}/acknowledge`
```jsonc
{ "version": 1 }
// response.responseData: { "periodId": 56, "version": 1, "status": "ACKNOWLEDGED", "ackAt": "…Z" }
```
- รับทราบได้เฉพาะเวอร์ชันที่ publish ล่าสุด (409 `VERSION_CONFLICT` + เวอร์ชันล่าสุด ถ้ามีเวอร์ชันใหม่กว่า) · กดซ้ำ = 200 (idempotent)
- รับทราบหลัง `dueAt` ได้ แต่บันทึกว่าช้า (ใช้วัดผล "การรับทราบตรงเวลา" §17)
- เวอร์ชันแก้หลัง publish: ต้องรับทราบใหม่เฉพาะคนที่ได้รับผล (ไฟล์ 02 สร้าง `RosterAcknowledgement` ให้)
- audit `ACKNOWLEDGE`

### 11.5 `POST /roster/me/roster-periods/{periodId}/problems`
```jsonc
{ "version": 1, "dates": ["2027-01-15"], "category": "LEAVE_MISSING", "text": "ลาที่อนุมัติแล้วไม่อยู่ในตาราง" }
// category: LEAVE_MISSING | TRAINING_WRONG | SHIFT_WRONG | HOURS_CONCERN | OTHER ★
```
- สถานะรับทราบเป็น `PROBLEM_REPORTED` (ยังนับว่ายังไม่รับทราบ ★) · แจ้ง Planner (หน้าเว็บ + อีเมล) · แสดงในหน้า 27 · Planner ตอบผ่านไฟล์ 02 ★ (ไม่เป็น RosterRequest)

### 11.6 `GET /roster/me/open-shifts`
open shift ที่ฉันได้รับ offer หรือผ่านด่าน และยังเปิดอยู่
```jsonc
{ "items": [ { "requestId": 835, "date": "2027-01-09", "shiftCode": "N", "segments": [ ], "requirement": { "role": "B1", "aircraftTypeCode": "A320" },
               "closesAt": "…Z", "selectionMode": "PLANNER_PICK", "myResponse": "NONE",
               "myCheck": { "outcome": "PASS", "items": [] },
               "impact": { "ot7dAfter": 0, "restBeforeMin": 2880 } } ] }
```
กดสนใจ / รับใช้ §6.4

### 11.7 แลกกะ / คำขอของฉัน (ใช้ endpoint เดิม)
- ขอแลกกะ: §5.1 → §5.2 (dryRun ก่อน แล้วยืนยัน) · ตอบคำขอแลกที่คนอื่นส่งมา: §5.3
- คำขอของฉัน: `POST /roster/requests/search` ด้วย `scope: "MINE"`
- ยกเลิก: §3.6
- ลา: ไม่มี endpoint · ปุ่ม "ขอลา ↗" เปิด `links.humanOsLeaveUrl`

### 11.8 `POST /roster/me/notifications/search`
```jsonc
{ "unreadOnly": false, "ackPendingOnly": false, "page": 1, "perPage": 30 }
// items[]: { id, template, payload, channel: "WEB", status, ackRequired, ackDueAt, createdAt, readAt, ackAt, relatedEntity }
```
`payload` เป็นรหัส + params (frontend แปล) · เก็บย้อนหลัง 90 วัน ★

### 11.9 `POST /roster/me/notifications/{id}/read` · `POST /roster/me/notifications/{id}/acknowledge`
- `read`: ไม่มี body · idempotent
- `acknowledge`: `{ "response": "ACK" }` (เรียกด่วนส่ง `"DECLINE"` ได้ + `text`) · ใช้กับ `ackRequired = true` เท่านั้น (409 `INVALID_STATE`)
  - การเปลี่ยนคน → `Assignment.acknowledgedAt` (ไฟล์ 01 ใช้ตัวเลข "ยังไม่รับทราบ")
  - เรียกด่วน → `CalloutCallee.ackAt` / `declinedAt` (เหมือน §8.3) และยกเลิกการเตือนโทร
- audit `ACKNOWLEDGE`

### 11.10 ปฏิทิน (ICS)
**`GET /roster/me/calendar-subscription`** → `{ "icsUrl": "https://<platform>/roster/calendar/9f3c…e1.ics", "createdAt": "…Z", "lastFetchedAt": "…Z", "includes": ["SHIFTS","TRAINING","FLIGHTS_CONFIRMED"] }` · สร้าง token ครั้งแรกเมื่อเรียก
**`POST /roster/me/calendar-subscription/rotate`** → token ใหม่ · token เดิมใช้ไม่ได้ทันที · body `{ "includes": ["SHIFTS","TRAINING"] }` (เลือกได้ ★)
**`GET /roster/calendar/{token}.ics`**
- ไม่ใช้ SSO (แอปปฏิทินส่ง header ไม่ได้) → token สุ่มยาว ≥ 32 byte · token ผิด / ถูกยกเลิก → 404 (ไม่บอกว่ามีหรือไม่)
- `Content-Type: text/calendar` · ไม่ใช้ envelope · ช่วง −30 ถึง +60 วัน · เฉพาะเวอร์ชันที่ publish · VEVENT ต่อกะ (กะหลายช่วง = หลาย VEVENT) + อบรม · เวลา UTC (`DTSTART:…Z`) · `UID` คงที่ต่อ entry เพื่อให้ปฏิทินอัปเดตแทนสร้างซ้ำ
- ไม่ใส่ชื่อคนอื่น เลขใบอนุญาต หรือทะเบียนเครื่อง ★ (PDPA)
- rate limit ต่อ token ★ · บันทึก `lastFetchedAt`
- ★ "ปฏิทิน" ในตาราง §10 หมายถึง ICS subscription หรือส่ง invite ทางอีเมล — ร่างนี้ใช้ ICS

### 11.11 `PUT /roster/me/preferences`
```jsonc
{ "language": "en" }               // th | en (เพิ่มภาษาได้โดยไม่แก้โค้ด)
// response.responseData: { "language": "en", "source": "USER" }   // USER | HUMAN_OS | BROWSER
```
- ค่าเริ่มต้นจาก Human OS หรือเบราว์เซอร์ · เก็บต่อผู้ใช้ · ใช้ทั้งหน้าจอ (ปุ่มในเมนูซ้าย) และ**ภาษาของการแจ้งเตือน**ที่ส่งถึงผู้ใช้
- `GET /roster/me` (ไฟล์ 06) คืน `preferences.language` ด้วย

---

## 12. รหัส error เพิ่มเติมในไฟล์นี้

ใช้ตาราง 00 §6 ทั้งหมด และเพิ่ม (ต้องเพิ่มใน 00 §6 เมื่อทบทวน):

| HTTP | errorCode | ความหมาย |
|---|---|---|
| 409 | `INVALID_STATE` | action ไม่สอดคล้องกับ status / stage ปัจจุบัน (เช่นอนุมัติแลกกะที่คู่แลกยังไม่ยอมรับ) |
| 409 | `REQUEST_EXPIRED` | เลยเวลาปิดรับ / กะเริ่มแล้ว |
| 409 | `OPEN_SHIFT_ALREADY_FILLED` | มีคนรับ open shift ครบแล้ว (FIRST_VALID) |
| 409 | `ROSTER_NOT_PUBLISHED` | แลกกะ / open shift บนตารางที่ยังไม่ publish |
| 403 | `NOT_OFFERED` | ช่างกดรับ open shift ที่ไม่ได้ส่งถึงตัวเองและไม่ผ่านด่าน |
| 403 | `OUTSIDE_DUTY_WINDOW` | duty engineer ทำรายการนอกเวรตัวเอง + กะถัดไป (24 ชม.) → ใช้คำขอแก้ตาราง |

## 13. Audit และงานเบื้องหลัง (สรุป)

| เหตุการณ์ | action ใน AuditLog | หมายเหตุ |
|---|---|---|
| สร้าง / ตอบ / อนุมัติ / ไม่อนุมัติ / ยกเลิกคำขอ | `CREATE` `RESPOND` `APPROVE` `AUTO_APPROVE` `REJECT` `CANCEL` | เก็บ CheckResult + ruleSetVersion ทุกครั้ง · AUTO_APPROVE เก็บเวอร์ชัน policy |
| offer / claim / assign / close open shift | `OFFER` `CLAIM` `ASSIGN` `CLOSE` `EXPIRE` | |
| เหตุด่วน | `OPEN_EVENT` `CALL` `PROGRESS` `SKIP_TIER` `CLOSE_EVENT` | `SKIP_TIER` เก็บเหตุผลข้ามแหล่ง |
| ลา | `SYNC_LEAVE` `AUTO_OPEN_SHIFT` `VIEW_PERSONAL` `SHARE_IMPACT` | |
| แจ้ง | `NOTIFY` `NOTIFY_MANUAL` `ESCALATE_PHONE` `ACKNOWLEDGE` | |
| ส่ง Human OS | `EXPORT_OT` | |

งานเบื้องหลัง: ซิงก์ลาจาก Human OS · หมดอายุ open shift / แลกกะ (ทุก 5 นาที ★) · เตือนโทรเมื่อไม่รับทราบเรียกด่วนใน 10 นาที (ทุก 1 นาที) · เตือน DE เมื่อการเปลี่ยนคนไม่รับทราบใน 30 นาที · สร้าง OT จริงจากระบบลงเวลา (รายวัน) · ส่ง OT ไป Human OS (★ รอบ)

---

## 14. ข้อขัดหรือส่วนเพิ่มเทียบกับ 00

1. `RosterRequest.status` ไม่มีสถานะสำหรับเหตุด่วนที่ปิดแล้ว → เสนอเพิ่ม `COMPLETED` (ทางเลือก: ใช้ `APPROVED` ซึ่งความหมายไม่ตรง)
2. เพิ่ม field `stage`, `priority`, `ruleIssue`, `dateFrom/dateTo`, `dueAt`, `approverRole`, `linked`, `origin`, `requestNo`, `rowVersion`, `source/sourceRef/syncedAt` ใน `RosterRequest`
3. 00 §4 เขียนว่า `APPROVAL_REQUIRED` → สถานะ `PENDING_APPROVAL` แต่ enum ของ `RosterRequest` ใช้ `PENDING` → ไฟล์นี้ใช้ `status = PENDING` + `stage = AWAITING_APPROVAL` (ควรแก้ 00 §4 ให้ตรงกัน)
4. `Notification` ใน 00 §7.8 ไม่มี `mode` (AUTO / MANUAL), `ackRequired`, `ackDueAt`, `escalatedAt`, `relatedEntity`, `language`, `recordedBy` → ใช้ `NotificationDelivery` (§1.3) เป็นส่วนขยาย
5. รหัส error ใหม่ 6 รหัส (§12)
6. `GET /roster/calendar/{token}.ics` ไม่ใช้ envelope และไม่ใช้ SSO (ข้อยกเว้นของ 00 §1.2 / §3.1 เพราะแอปปฏิทินอ่านได้แค่ไฟล์ ICS)

---

## 15. คำถามที่ยังเปิด (★ = ต้องได้คำตอบก่อนพัฒนาเฟสแรก)

**Human OS / HR**
- ★ Human OS ส่งเหตุการณ์ลาแบบ webhook ได้หรือต้องดึงเป็นรอบ · มี API ตรวจว่าผู้ใช้เป็นผู้อนุมัติลาของ leaveRef ไหม · ลิงก์ที่ฝังในหน้าอนุมัติลาใช้รูปแบบใด
- ★ open shift อัตโนมัติจากลา: สร้างทุกกะที่ลา หรือเฉพาะกะที่ความครอบคลุมต่ำกว่าที่ต้องการ (จอ 28a ทำเฉพาะกะที่ขาด)
- ★ OT อนุมัติที่ใด (Platform หรือ Human OS) · ใครเป็นผู้อนุมัติ OT วางแผนและผู้ยืนยัน OT จริง · ต้องให้ช่างยินยอมก่อนขอ OT หรือไม่
- ★ รูปแบบ / รอบการส่ง OT ไป Human OS · OT จริงที่ "ไม่ใช่ OT" (ลงเวลาผิด) ต้องแจ้งแก้ที่ Human OS หรือไม่
- ช่วงห้ามลาเป็นข้อมูลของ Human OS หรือ Platform · วันลาคงเหลือดึงสดหรือซิงก์
- ลาถูกยกเลิกหลังมีคนรับ open shift แล้ว: คืนกะให้คนลาหรือคงคนที่รับไว้
- กำหนดรับทราบตาราง (จอใช้ "ภายในวันที่ 23" / หน้า 36 ใช้ "ภายใน 3 วัน") · "แจ้งปัญหา" นับเป็นรับทราบแล้วหรือไม่

**Operations / Planning**
- ★ แลกกะทุกครั้งสร้างเวอร์ชันใหม่ของตาราง หรือรวมการแก้รายวันเป็นเวอร์ชันเดียว
- ★ Planner / หัวหน้าสถานีสร้างการแลกกะแทนช่างได้หรือไม่ (หน้า 32d ให้เฉพาะช่าง แต่จอ 28b มีปุ่ม) · ถ้าสร้างแทนยังต้องให้คู่แลกกดยอมรับไหม
- ★ คำขอแลกกะที่ติดกฎ hard บันทึกไว้ได้หรือไม่ (จอ 28 มี "ติดกฎ hard · รอผู้เกี่ยวข้อง")
- แลกกะแบบยกกะให้ (ไม่แลกกลับ) ต้องรองรับไหม
- ★ open shift: ค่าเริ่มต้น "planner เลือก" หรือ "คนแรกที่ผ่านกฎ" ต่อสถานี · น้ำหนักการเรียงความเป็นธรรม (กะดึก · OT · พักก่อนกะ) · planner เลือกคนที่ไม่ได้กดสนใจได้หรือไม่ · เวลาปิดรับเริ่มต้น
- ★ เวลาตอบสนองเหตุด่วน (45 นาที) ตั้งต่อสถานีหรือต่อลูกค้า / สัญญา
- ★ การขอคนจากสถานีใกล้เคียง: ใครอนุมัติ · ระบบแสดงรายชื่อหรือแค่จำนวน
- ★ ช่างต้องมีบัญชีและเมนูสิทธิ์ใน SAMS เดิมหรือใช้สิทธิ์ "ตัวเอง" จาก SSO อย่างเดียว
- ข้อมูล "สมัครใจรับเรียก / แจ้งวันว่าง" เก็บที่ใด (ปุ่มอยู่ในแอปช่างที่พักไว้)
- นิยาม "ด่วน" ในกล่องงาน (กระทบภายใน 24 ชม.?)
- เหตุ AOG สร้างอัตโนมัติจาก feed ของระบบ AOG ได้ไหม

**IT / PDPA**
- ★ LINE Official Account (เฟส 1) · ข้อความที่ส่งผ่าน LINE และ ICS ใส่อะไรได้บ้าง (ชื่อคนอื่น · ทะเบียนเครื่อง · เลขเที่ยวบิน)
- ★ "ปฏิทิน" = ICS subscription หรือ invite ทางอีเมล · อายุ token และการเพิกถอนเมื่อพ้นสภาพพนักงาน
- ต้องโทรอัตโนมัติ (ระบบโทรศัพท์) หรือให้ DE โทรเองแล้วบันทึก
- push notification บนเบราว์เซอร์มือถือ (Web Push) ใช้ในเฟสแรกหรือไม่
