# Roster Platform API · 07 สิ่งที่ backend ต้องรู้ก่อนเริ่ม

**ฉบับ:** 8 Dec 2026 · branch `feat/roster-platform` · **สถานะ spec:** v0.2 ร่างเพื่อทบทวน

หน้าจอตามแผนทั้ง 7 ขั้นทำเสร็จแล้วด้วยข้อมูลจำลอง ยังไม่มี endpoint ใหม่ตัวใดต่อกับ backend จริง

**ถ้า spec กับหน้าจอไม่ตรงกัน ให้ยึด spec (ไฟล์ 00–06)** แล้วแจ้ง frontend ให้แก้ ยกเว้นข้อใน §2 ซึ่งเป็นสิ่งที่ขอเพิ่มจาก spec

## 1. ลำดับที่เสนอ

| ลำดับ | ทำอะไร | ไฟล์ | ใช้กับหน้า |
|---|---|---|---|
| 1 | `GET /roster/me`, `GET /roster/stations`, `GET /roster/lookups/reason-codes`, `GET /roster/search` และรูปแบบ response / error | 00, 06 | ทุกหน้า ถ้าขาดชุดนี้ หน้าอื่นใช้ไม่ได้ |
| 2 | เที่ยวบินและการจัดคน | 01 | Today, Flight Roster |
| 3 | ตารางเข้างานและ publish | 02 | Work Schedule, Draft & Publish |
| 4 | คำขอและงานของฉัน | 03 | Requests & Events, My Work |
| 5 | กฎ กะ ทีม manning สถานี บทบาท | 06 | Settings, Roles & Access |
| 6 | บุคลากรและคุณสมบัติ | 04 | Certifying Staff, Mech Staff, Qualification Tracking |
| 7 | รายงานและ Audit log | 06 | Reports |
| 8 | Auto-roster และ Manpower Planning | 02, 05 | Auto-roster, Manpower Planning |

กฎ (rule engine) ต้องเริ่มพร้อมลำดับ 2 เพราะการเขียนข้อมูลเกือบทุกอย่างคืน `CheckResult` (ไฟล์ 00 §4)

## 2. ขอเพิ่มจาก spec

### 2.1 สิทธิ์ของแต่ละปุ่มใน Manpower (ไฟล์ 05)
หน้าจอแสดงปุ่มตามค่าที่ server ส่งมา คู่กับสิทธิ์เมนู **ถ้าไม่ส่ง ปุ่มจะไม่ขึ้นหรือหน้าจอทำงานผิด** และ server ยังต้องตรวจสิทธิ์ซ้ำทุก request

| Object | field | ค่า |
|---|---|---|
| ManpowerPlan | `allowedActions` | `EDIT` `SUBMIT` `APPROVE` `REJECT` `RECALCULATE` `NEW_DRAFT` |
| Scenario | `allowedActions` | `EDIT` `EVALUATE` `DECIDE` `APPROVE` `REJECT` `APPLY` `DELETE` `ARCHIVE` `EXPORT` |
| StaffTransfer | `allowedActions` | `EDIT` `SUBMIT` `CANCEL` `APPROVE` `REJECT` `HR_ORDER` `REVOKE_ORDER` |
| StaffTransfer | `approveAs` | บทบาทที่ผู้ใช้อนุมัติแทนได้: `LM_MANAGER`, `HR` |
| PlanLine | `canEdit`, `canName` | boolean |
| CellDetail | `canAdd`, `canNote` | boolean |
| AssumptionChange | `canConfirm` | boolean |
| AssumptionGroupDetail | `canReview` | boolean |
| AssumptionOverview | `canCreateNextYear` | boolean |
| PlanFileStatus | `canImport` | boolean |

### 2.2 field อื่น

| ไฟล์ | Object | field | ใช้ทำอะไร |
|---|---|---|---|
| 01 | SolverProposal apply, ลบ assignment | `checkResult` ใน response | แสดงผลตรวจตอน `dryRun` |
| 01 | ปฏิเสธ service proposal | response `{ row, proposal }` | spec ยังไม่ระบุ response |
| 01 | WeekView แบบ TIMELINE | `rows` (รายการเที่ยวต่อวัน) | spec ใช้ชื่อ `flights` ซ้ำกับจำนวนเที่ยว |
| 02 | ผลค้นหาการรับทราบ | `problemText` | ข้อความที่พนักงานแจ้งปัญหา |
| 02 | AutoRosterRun | `createdByName` | ชื่อคนที่สร้าง |
| 05 | Trend | `highlightPct` | เกณฑ์ไฮไลต์ |
| 05 | StationPlan | `shortageReason`, `totals.knownChangeNet`, `totals.transferNet` | ข้อความเตือนและช่องรวม |
| 05 | PlanFileStatus | `unfinishedImportId` | กลับมาทำ import ที่ค้าง |
| 05 | หลาย object | `importedByName`, `proposerName`, `proposedByName`, `decidedByName`, `authorName` | แสดงชื่อคน |
| 06 | ค่าตั้งสถานี, ประวัติการแจ้งเตือน | `master.stationManager`, `recipientName` | แสดงชื่อคน |

## 3. จุดที่ยังไม่ตรงกัน (ต้องตกลงร่วมกัน)

| เรื่อง | spec | หน้าจอตอนนี้ |
|---|---|---|
| `SHIFT_PATTERN.ROTATION` | OBJECT | ENUM พร้อม `options` → ขอให้ตกลงรายการค่า |
| ตัวเลือกของกฎการนับ (05 §11.2) | ระบุค่าเริ่มต้นอย่างเดียว เช่น `COUNT.ROTATE` = `HEADCOUNT_HOME_READINESS_DEST` | ต้องมี `options` ให้ผู้ใช้เลือก → ขอให้ตกลงรายการค่า |
| ค่าใน `DEMAND.CONTRACT_EVENT` | OBJECT แต่ไม่ระบุ field | ใช้ `{ airline, from, flights }` → ขอให้ยืนยัน |
| ผลกระทบของการแก้สมมติฐาน (05 §11.5) | บางแถวส่ง `stationGroup` แทน `stationCode` | อ่าน `stationCode` อย่างเดียว → ขอให้ส่งทีละสถานี |
| `params.stations` ของป้ายเตือน (05 §11.3) | array | ข้อความเดียว เช่น `"HDY, KBV"` → frontend ต้องรองรับ array |
| งานนานของ Manpower | `jobId` + `GET /roster/manpower-jobs/{jobId}` | อ่านสถานะจาก plan / scenario / import เอง ทุก 2.5 วินาที → ขอให้ resource เหล่านี้มีสถานะด้วย |
| ปฏิทินส่วนตัว | มี 2 ชุด: `/roster/calendar-feeds/me` (02) และ `/roster/me/calendar-subscription` (03) | ใช้ทั้งสองชุด → เสนอรวมเหลือชุดเดียว |
| รหัสกฎในผลตรวจ | ไม่มีรายการรวมทุกรหัส | มีข้อความของบางรหัสที่ spec ไม่ได้ระบุ → ขอรายการ `ruleCode` และ `params` จาก backend |

การเทียบนี้ตรวจรายชื่อ endpoint และชื่อ field ทุกโมดูล **ยังไม่ได้เทียบโครงสร้างซ้อนทุกชั้น** โครงสร้างที่หน้าจออ่านจริงอยู่ใน `lib/api/roster-platform/<โมดูล>/types.ts`

## 4. ยังไม่ต้องรีบทำ

หน้าจอยังไม่เรียก endpoint เหล่านี้

- 01: `GET /roster/stream` (ใช้ polling แทน)
- 02: `POST /roster/periods/{periodId}/human-os/push` และ `push-status`
- 03: `GET /roster/requests/counters`, `GET` / `PUT` `/roster/stations/{stationCode}/request-policy`, `GET /roster/me/flights`
- 04: `POST /roster/qualification-notices/search`
- 05: `POST /roster/staff-transfers/search`, `GET .../readiness`, `POST /roster/manpower-assumption-changes/search`, `GET /roster/manpower-jobs/{jobId}`
- 06: `POST /roster/manning-standards/resolve`, `POST /roster/commercial-contracts/search`

ส่วน `POST /roster/integrations/human-os/leave-events` (03) Human OS เป็นผู้เรียก ไม่เกี่ยวกับหน้าจอ

## 5. คำถามที่ต้องตอบก่อน

ข้อที่มี ★ ในท้ายแต่ละไฟล์ต้องได้คำตอบก่อนพัฒนา ข้อที่กระทบมากที่สุด:

1. **OT นับอย่างไร** และ 7 วันเป็นแบบ rolling หรือสัปดาห์ปฏิทิน (02 Q-3) · ถาม HR
2. **กำหนดเวลาของรอบตาราง** ทำร่าง อนุมัติ publish รับทราบ และระบบบังคับหรือแค่เตือน (02 Q-23) · ถาม HR / Planning
3. **Human OS** รับ-ส่งข้อมูลผ่าน API หรือไฟล์ (02 Q-20, 03) · ถาม HR / IT
4. **ข้อมูล B1 / B2 รายคนต่อแบบเครื่องและเครื่องยนต์** มีหรือไม่ (04 Q1) · ถาม QA
5. **บทบาทเพิ่ม** `LM_MANAGER`, `SENIOR_MANAGER`, `COMPLIANCE`, `IT_ADMIN` มีใน SSO หรือไม่ (00 §3.1) · ถาม IT
