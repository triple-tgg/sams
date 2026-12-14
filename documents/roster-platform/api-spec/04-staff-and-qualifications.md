# Roster Platform API · 04 บุคลากรและคุณสมบัติ (Certifying Staff · Mech Staff · ติดตามคุณสมบัติ)

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** `00-conventions-and-data-model.md` (envelope, `/roster/` path, `Staff`, `Qualification`, `CheckResult`, `AuditLog`, `Notification`, `DataIssue`, รหัส error)
**อ้างอิง:** ข้อกำหนดสำหรับนักพัฒนา v2 หัวข้อ 2, 3, 3.2, 4, 5.3, 12, 15, 16 · ต้นแบบหน้าจอ 13B, 14, 14a, 14b, 15, 4, 17B, 18, 35, 35a, 35b, 35c (+ เอกสารตัดสินใจ Mech Staff "ใช้แบบ B")

---

## 1. ขอบเขต

| เรื่อง | อยู่ในไฟล์นี้ | ไม่อยู่ในไฟล์นี้ (ไฟล์ที่เกี่ยวข้อง) |
|---|---|---|
| ภาพรวม type rating (headcount vs capability, B1/B2/มีทั้งคู่, ตามสังกัด/อยู่จริง, เทียบขั้นต่ำ, Excel) | ✓ | ขั้นต่ำมาจาก manning standard (`06`) และสมมติฐาน (`05`) |
| AMEL matrix + สรุปรายคน · รายชื่อเลือกคอลัมน์ · โปรไฟล์รายคน · สิทธิ์ลูกค้า | ✓ | |
| Qualification registry รายคน + "ตรวจสิทธิ์ ณ เวลาที่กำหนด" | ✓ | |
| Mech Staff (ทักษะพื้นฐาน + อบรมบังคับ) · Mech ที่มี AMEL | ✓ | |
| ติดตามคุณสมบัติ 4 แท็บ + ปุ่ม "แจ้งเจ้าของข้อมูล" | ✓ | |
| ตรวจคุณสมบัติด่าน 3–5 (`POST /roster/qualifications/check`) | ✓ (ตัวตรวจ) | การ assign ที่เรียกตัวตรวจนี้อยู่ใน `01` |
| ตารางเข้างาน / assign / ชั่วโมงสะสม (ข้อมูลต้นทาง) | อ่านเพื่อแสดงในโปรไฟล์ | `01`, `02` |
| สถานะเชื่อมต่อข้อมูล (DataIssue ทั้งหมด), Audit log, รายงานคุณสมบัติ (33) | | `06` |
| แผนย้ายถาวร / rotate | แสดงในโปรไฟล์และการ์ด | `05` |

**หลักที่ใช้ทั้งไฟล์**
1. **roster ไม่แก้คุณสมบัติ** ใบอนุญาต type rating authorization อบรม recency เป็นของ QA / Training / MRO (ข้อกำหนด §3) ทุก object มี `source`, `sourceRef`, `syncedAt` · endpoint ในไฟล์นี้**อ่านอย่างเดียว** ยกเว้น (ก) แจ้งเจ้าของข้อมูล (ข) ชุดคอลัมน์ของผู้ใช้ (ค) recency boost ที่ roster เป็นเจ้าของ · การเขียนใด ๆ ที่แตะ `Qualification` คืน HTTP 409 `READ_ONLY_SOURCE` (§6)
2. **headcount กับ capability แยกกัน** การ์ดนับคน 1 ครั้งตาม `Staff.position` (headcount) · ตารางแบบเครื่องนับคนได้หลายแถว และนับทั้ง B1 และ B2 ถ้ามีทั้งคู่ (capability) · `unique = b1 + b2 − both` (ข้อกำหนด §12)
3. **ระดับแบบเครื่อง × เครื่องยนต์** ทุกคุณสมบัติที่ผูกแบบเครื่องอ้าง `aircraftTypeCode` + `engineCode` (ข้อกำหนด §3) ใช้รหัสจาก master Aircraft-Engine Combination เดิมของ SAMS (`/master/aircraft-engine`)
4. **PDPA** ผู้ดูทั่วไปเห็น `shortName` · เลขใบอนุญาตและข้อมูลชั่วโมง/ลาเห็นตามบทบาท · การเปิดดูข้อมูลส่วนบุคคลบันทึก audit (§5)

---

## 2. Endpoint เดิมที่มีอยู่แล้ว: ใช้ต่อ / ขยาย / ไม่ใช้จากหน้า roster

ตรวจจาก `documents/api-spec/roster-certifying-staff.md`, `documents/api-spec/roster-engine-summary.md`, `lib/api/roster/certifyingStaff.ts`, `lib/api/roster/engineSummary.ts`, `lib/roster/useRosterData.ts`, `lib/api/qa/authorization/*`

| Endpoint เดิม | ใช้โดย (ปัจจุบัน) | การตัดสินใจ | สิ่งที่ต้องเปลี่ยน |
|---|---|---|---|
| `GET /roster/certifying-staff-summary` | การ์ด KPI หน้า Certifying Staff (`validCs`, `licenceHolders`, `rotateTransfer`, `noStation`) | **ขยาย** → การ์ด headcount ของ 13B | เพิ่ม query `stationCode`, `stationBasis`, `date`, `expiryWarningDays` · เพิ่ม field `headcount`, `rotatedOut[]`, `tabCounts` · field เดิมคงไว้ (§4.1) |
| `GET /roster/mech-staff-summary` | การ์ด KPI หน้า Mech Staff | **ขยาย** → การ์ด 17B | เพิ่ม query `stationCode` · field `total`, `noStation`, `ready`, `inOjt`, `expiring90`, `withAmel`, `readyAsCs` (§4.13) |
| `POST /roster/engine-summary` | หน้า `aircraft-type-summary` (doc เขียนว่า `GET` + query แต่โค้ดจริงใช้ `POST` + body `{station, search}` · ยึดตามโค้ด) | **ขยาย** → ตาราง capability ของ 13B (ใช้ endpoint เดียวกันทั้ง 2 หน้า) | เพิ่ม body `stationBasis`, `date`, `position`, `includeComparison` · เพิ่มต่อ engine: `capability`, `minimum`, `comparison` · ต่อ family: `familyGroupCode` · ระดับบน: `actionItems[]` (§4.2) |
| `POST /roster/certifying-staff/amel` | แท็บ AMEL หน้า Certifying Staff | **ขยาย** → 14 AMEL matrix | เพิ่ม filter `licenseCategory`, `familyGroupCodes[]`, `onlyWithTypeRating` · ต่อ cell: `category`, `status`, `validTo`, `authorized` · ต่อ row: `staffId`, `shortName`, `licenseCategories`, `homeStationCode`, `alerts[]` · ต่อคอลัมน์: `b1Count`, `b2Count` (§4.4) |
| `POST /roster/mech-staff/amel` | แท็บ AMEL หน้า Mech Staff | **ขยาย** → 18 Mech ที่มี AMEL | เหมือน `/certifying-staff/amel` + ต่อ row `promotionStatus` · ต่อ cell `authorized:false` = "ยังไม่ได้ auth." (§4.4) |
| `POST /roster/certifying-staff/aircraft-licence` | แท็บ Aircraft Licence | **ขยาย** → 15 สิทธิ์ลูกค้า | เพิ่ม filter `airlineCodes[]`, `positions[]`, `onlyWithAnyAuth` · ต่อ cell: `statusCode` (`VALID`/`EXPIRING`/`EXPIRED`/`PENDING`/`NO_TYPE_RATING`) คู่กับ `status` เดิม · ต่อ subtype: `authorizedCount` (§4.9) |
| `/master/staff-management/listdata`, `/master/staff-management/byid/{id}` (QA staff) และ `/authorization/monitoring-crs/listdata` | `useRosterStaff()` ดึง**ทุกหน้า**ฝั่ง browser (staff ≤ 20 หน้า, monitoring-crs ≤ 50 หน้า) แล้วคำนวณเองใน `lib/roster/manpower.ts` | **ไม่เรียกจากหน้าใหม่** · ให้ backend roster อ่านข้อมูลชุดเดียวกันแล้วคืนผลที่คำนวณแล้ว | หน้า Certifying/Mech ใหม่ใช้ endpoint ในไฟล์นี้แทน · `useRosterStaff()` ยังใช้ต่อได้ในหน้า manpower เดิมจนกว่าจะย้าย (`05`) |
| `/authorization/monitoring-crs/*` (logic) | หน้า QA Monitoring CRS | **ใช้ logic ซ้ำฝั่ง server** | `reasonCodes` (`SAMS_AUTH_*`, `CUSTOMER_AUTH_*`, `AUTH_SCOPE_MISMATCH`, `AIRLINE_NOT_IN_SCOPE`) เป็นฐานของ `ruleCode` ในด่าน 4–5 (§4.12) เพื่อให้ผลตรวจ roster ตรงกับหน้าของ QA |
| `/authorization/authority/*`, `/authorization/authority-license/upsert`, `/authorization/customer-auth/*` (รวม `upsert`) | หน้า QA (เจ้าของข้อมูล) | **ไม่ใช้จาก roster** · เป็นที่แก้ข้อมูลจริง | หน้า roster มีลิงก์ "เปิดใน QA" สำหรับผู้มีสิทธิ์เมนู QA เท่านั้น · roster ไม่เรียก `upsert` |
| `/staffs/{staffId}/trainings/dashboard` | หน้า QA Staff (อบรม) | **อ่านฝั่ง server** เป็นแหล่ง `source: "TRAINING"` | ★ ยืนยันว่าเป็นข้อมูลจาก Training/LMS จริงหรือสำเนาใน SAMS |

**ความเข้ากันได้ย้อนหลัง:** endpoint เดิมทั้ง 6 ตัวเพิ่ม field แบบ additive เท่านั้น · request เดิม (`search`, `station`, `aircraftType`, `page`, `pageSize`) และ response เดิม (`pagination{}`, `status: "true"|"false"|"pending"`) ยังใช้ได้ · หน้าเดิมไม่พังระหว่างเปลี่ยน (ดู §8 ข้อขัดแย้งกับข้อตกลง)

---

## 3. สรุป endpoint

ตัวย่อบทบาท (สมมติฐานชื่อรหัส · ยืนยันกับ `GET /roster/me` ใน `06`): `PLN` Planner · `SM` Station Manager · `SL` Shift Lead / Duty Engineer · `QA` · `HR` · `TRN` Training · `COM` Commercial · `EXE` Executive / ผู้ดู · `TEC` Technician · ◐ = เฉพาะสถานีที่ได้รับสิทธิ์ · "ตัวเอง" = `staffId` ของผู้เรียก

| # | Method | Path | วัตถุประสงค์ | หน้าจอ | บทบาท | สถานะ |
|---|---|---|---|---|---|---|
| 1 | GET | `/roster/certifying-staff-summary` | การ์ด headcount CS ตามสังกัด/อยู่จริง + rotate ออก | 13B, 14, 14a, 15 | PLN, SM◐, SL◐, QA, HR, TRN, EXE | ขยาย |
| 2 | POST | `/roster/engine-summary` | ตาราง capability ต่อแบบเครื่อง×เครื่องยนต์ (B1/B2/ทั้งคู่/ไม่ซ้ำ) + เทียบขั้นต่ำ + ต้องดำเนินการ | 13B, aircraft-type-summary | PLN, SM◐, SL◐, QA, HR, TRN, EXE | ขยาย |
| 3 | POST | `/roster/engine-summary/export` | ส่งออก Excel ภาพรวม type rating | 13B | ผู้มี `canExport` ของเมนู + บทบาทเดียวกับ #2 | ใหม่ |
| 4 | POST | `/roster/certifying-staff/amel` | AMEL matrix รายคน (CS) | 14 | PLN, SM◐, SL◐, QA, HR, TRN | ขยาย |
| 5 | POST | `/roster/mech-staff/amel` | Mech ที่มี AMEL + สถานะพร้อมเป็น CS | 18 | PLN, SM◐, SL◐, QA, HR, TRN | ขยาย |
| 6 | POST | `/roster/staff/search` | รายชื่อแบบเลือกคอลัมน์ (ID, AMEL, EASA, FAA, SAMS …) | 14a | PLN, SM◐, SL◐, QA, HR, TRN, EXE (ชื่อย่อ) | ใหม่ |
| 7 | GET | `/roster/me/column-sets/{screenKey}` | คอลัมน์ที่เลือกได้ + ชุดที่บันทึกไว้ของฉัน | 14a, 17B | ทุกบทบาทที่เข้าหน้าได้ | ใหม่ |
| 8 | PUT | `/roster/me/column-sets/{screenKey}` | บันทึกชุดคอลัมน์ "เป็นค่าของฉัน" | 14a, 17B | ทุกบทบาทที่เข้าหน้าได้ | ใหม่ |
| 9 | DELETE | `/roster/me/column-sets/{screenKey}` | กลับเป็นค่าเริ่มต้น | 14a, 17B | ทุกบทบาทที่เข้าหน้าได้ | ใหม่ |
| 10 | GET | `/roster/staff/{staffId}/profile` | หัวโปรไฟล์ + ภาพรวม (ใบอนุญาต, สิทธิ์ 3 ชั้นแบบย่อ, รอยืนยัน, แผนย้าย) · **audit** | 14b | PLN, SM◐, SL◐, QA, HR, TRN, TEC (ตัวเอง) | ใหม่ |
| 11 | GET | `/roster/staff/{staffId}/qualifications` | คุณสมบัติทั้งหมดแยก 3 ชั้น + ที่มา (+ ประวัติ) · **audit** | 14 (drawer), 14b, 4 | PLN, SM◐, SL◐, QA, HR, TRN, TEC (ตัวเอง) | ใหม่ |
| 12 | GET | `/roster/staff/{staffId}/schedule` | ตาราง N วัน + เที่ยวบินที่ assign ของวันที่เลือก | 14b | PLN, SM◐, SL◐, HR, TEC (ตัวเอง) | ใหม่ (read model ของ `01`/`02`) |
| 13 | GET | `/roster/staff/{staffId}/hours` | ชั่วโมงรวม (duty) / สุทธิ (net), สูงสุด 7 วัน, OT 6 เดือน, ความเป็นธรรม · **audit** | 14b | PLN, SM◐, HR, TEC (ตัวเอง) | ใหม่ |
| 14 | POST | `/roster/staff/{staffId}/history/search` | ประวัติล่าสุดของคน (ระบบงดสิทธิ์, ย้ายงาน, นำเข้า) | 14b | PLN, SM◐, SL◐, QA, HR | ใหม่ |
| 15 | POST | `/roster/customer-authorizations/airlines/search` | การ์ดต่อสายการบิน: มีสิทธิ์ / ขั้นต่ำ / ใกล้หมด / รออนุมัติ | 15 | PLN, SM◐, SL◐, QA, COM, EXE | ใหม่ |
| 16 | POST | `/roster/certifying-staff/aircraft-licence` | matrix สายการบิน × แบบเครื่อง × เครื่องยนต์ รายคน | 15 | PLN, SM◐, SL◐, QA, HR, TRN | ขยาย |
| 17 | GET | `/roster/customer-authorizations/airlines/{airlineCode}` | รายละเอียดสายการบิน: เทียบขั้นต่ำ, เงื่อนไขการได้สิทธิ์, ต้องติดตาม | 15 (drawer) | PLN, SM◐, SL◐, QA, COM | ใหม่ |
| 18 | POST | `/roster/customer-authorizations/airlines/{airlineCode}/export` | ส่งออกรายชื่อให้ลูกค้า · **audit** | 15 | PLN, QA (+ `canExport`) | ใหม่ |
| 19 | POST | `/roster/qualifications/check` | ตรวจด่าน 3–5 ณ เวลาที่กำหนด คืน `CheckResult` | 4, 14b, `01` assign, auto-roster | PLN, SM◐, SL◐, QA · เรียกภายในจาก rule engine | ใหม่ |
| 20 | POST | `/roster/mech-staff/skills` | Mech: familiarization ต่อแบบเครื่อง + ทักษะพื้นฐาน + อบรมบังคับ | 17B | PLN, SM◐, SL◐, QA, HR, TRN | ใหม่ |
| 21 | GET | `/roster/mech-staff-summary` | การ์ด Mech | 17B, 18 | PLN, SM◐, SL◐, QA, HR, TRN, EXE | ขยาย |
| 22 | GET | `/roster/mech-staff/shift-coverage` | Mech ต่อกะเทียบความต้องการสูงสุดพร้อมกัน | 17B | PLN, SM◐, SL◐ | ใหม่ |
| 23 | GET | `/roster/mech-staff/cs-candidates` | Mech ที่พร้อมเลื่อนเป็น CS ตามจุดที่ขาด | 18 | PLN, SM◐, QA | ใหม่ |
| 24 | POST | `/roster/qualification-tracking/summary` | ตัวเลขบนแท็บ + การ์ดของ 4 แท็บ | 35–35c, sidebar badge, 4 | PLN, SM◐, SL◐, QA, HR, TRN | ใหม่ |
| 25 | POST | `/roster/qualification-tracking/expiring/search` | ใกล้หมดอายุ / หมดแล้ว + ผลต่อตาราง | 35 | PLN, SM◐, SL◐, QA, HR, TRN | ใหม่ |
| 26 | POST | `/roster/qualification-tracking/recency/search` | ใกล้ขาด recency (ประมาณจาก assign) | 35a | PLN, SM◐, QA | ใหม่ |
| 27 | POST | `/roster/qualification-tracking/training-plan/search` | รอบอบรม + ชนช่วงพีค/ห้ามลา/ขาดคน + ข้อเสนอ | 35b | PLN, SM◐, TRN, HR | ใหม่ |
| 28 | POST | `/roster/qualification-tracking/pending/search` | รายการรอเจ้าของข้อมูลยืนยัน + ผลระหว่างรอ | 35c, 14b | PLN, SM◐, QA, HR, TRN | ใหม่ |
| 29 | POST | `/roster/qualification-notices` | **แจ้งเจ้าของข้อมูล** (แจ้ง QA / Training / HR, เสนอรายชื่อให้ QA) | 35–35c, 14b, 15, 18, 13B | PLN, SM◐, SL◐ | ใหม่ |
| 30 | POST | `/roster/qualification-notices/search` | ประวัติ/สถานะการแจ้ง (แจ้งแล้ว, แจ้งซ้ำ) | 35–35c, 14b | PLN, SM◐, SL◐, QA, HR, TRN | ใหม่ |
| 31 | POST | `/roster/recency-boosts` | ส่งคนให้ auto-roster เพิ่มน้ำหนักลงงานแบบเครื่องที่ใกล้ขาด recency | 35a | PLN | ใหม่ |
| 32 | DELETE | `/roster/recency-boosts/{boostId}` | ยกเลิก boost | 35a | PLN | ใหม่ |

**รวม 32 รายการ:** ขยายจากของเดิม 6 (`#1, #2, #4, #5, #16, #21`) · ใหม่ 26

> ไม่มี `POST/PUT/DELETE /roster/qualifications*` · ปุ่ม "+ เพิ่ม / ต่ออายุ" ในต้นแบบหน้า 4 ไม่ทำใน roster (ดู §4.11 และ §8)

---

## 4. รายละเอียด endpoint

### 4.0 Object ที่ใช้ซ้ำในไฟล์นี้

```ts
// ข้อมูลคนแบบย่อ (ใช้ในทุกตาราง) · เป็น projection ของ Staff (00 §7.2)
StaffRef {
  staffId; employeeNo;                 // employeeNo เช่น "0083", "E1077", "C0031"
  displayName;                         // = nameEn/nameTh หรือ shortName ตามสิทธิ์ผู้ดู (§5)
  shortName;                           // "Chantit L." เสมอ
  position: "CS" | "MECH"; jobTitleCode?: "ACS"|"SE"|"MM"|"ACI"|"LM004"|"LM005"|"LM006"|string;
  licenseCategories: ("B1"|"B2")[]; licenseSubcategory?: "B1.1"|"B2"|"CAT_A"|string;
  homeStationCode: string | null;      // null = ไม่มีสถานี (HR)
  currentStationCode: string | null;   // อยู่จริงในวันที่ถาม (rotate)
  isRotating: boolean; status: "ACTIVE"|"INACTIVE";
}

// สถานะแสดงผลต่อ cell (คำนวณจาก Qualification.status + expiryWarningDays)
QualCellStatus = "VALID" | "EXPIRING" | "EXPIRED" | "PENDING" | "NONE" | "NO_TYPE_RATING";

// ป้ายที่มา (ทุก block ที่มาจากระบบอื่น)
SourceStamp { source: "QA"|"TRAINING"|"HUMAN_OS"|"MRO"|"PLATFORM"; syncedAt: string; isStale: boolean }  // isStale = เกิน 24 ชม.

// เทียบขั้นต่ำ
ComparisonStatus = "ENOUGH" | "TIGHT" | "SHORT" | "NO_MINIMUM";
```

ทุก response ของตาราง/การ์ดคืน `sources: SourceStamp[]` ระดับบนสุด เพื่อแสดง "ข้อมูลจาก QA · HR · Training · ซิงก์ล่าสุด 17 พ.ย. 06:00"

---

### 4.1 `GET /roster/certifying-staff-summary` (ขยาย)

**วัตถุประสงค์:** การ์ด headcount บน 13B (และการ์ดเดิมของหน้า Certifying Staff) · นับคนละ 1 ครั้งตามตำแหน่งหลัก รวมข้ามสถานีได้
**บทบาท:** PLN, QA, HR, TRN, EXE ทุกสถานี · SM◐, SL◐ เฉพาะสถานีของตัวเอง (`stationCode` อื่น → 403 `FORBIDDEN`) · ไม่ส่ง `stationCode` = ทุกสถานีที่ผู้ใช้มีสิทธิ์

**Query**
| param | ค่า | ค่าเริ่มต้น |
|---|---|---|
| `stationCode` | `BKK` หรือว่าง = ทุกสถานี | ว่าง |
| `stationBasis` | `HOME` (ตามสังกัด) · `ACTUAL` (อยู่จริงในวันที่) | `ACTUAL` |
| `date` | `YYYY-MM-DD` (LT ของสถานี) | วันนี้ |
| `expiryWarningDays` | จำนวนวัน | ค่าจากสมมติฐาน "เกณฑ์แจ้งเตือน" (`05`) เช่น 90 |

**Response**
```jsonc
{
  "message": "success", "error": "", "errorCode": "",
  "responseData": {
    // ── field เดิม (คงไว้) ──
    "validCs": 26, "licenceHolders": 45, "rotateTransfer": 3, "noStation": 0,
    // ── ใหม่ ──
    "stationCode": "BKK", "stationBasis": "ACTUAL", "date": "2026-11-17",
    "headcount": {
      "home": 33,              // CS ที่ homeStationCode = BKK (รวมคนที่ rotate ออก)
      "actual": 30,            // อยู่ BKK วันที่ date = home − rotatedOut + rotatedIn − onLeaveFullDay
      "rotatedOut": 3, "rotatedIn": 0, "onLeave": 0,
      "fullyQualified": 26,    // ผ่านครบทุกชั้นของด่าน 4 (ใบอนุญาต + type rating + company auth + อบรมบังคับ + recency) อย่างน้อย 1 แบบเครื่อง ณ date
      "fullyQualifiedOf": 30,  // ตัวหาร = ตาม stationBasis
      "expiring": 5            // คน (ไม่ซ้ำ) ที่มีใบอนุญาต / authorization / อบรม หมดใน expiryWarningDays
    },
    "rotatedOut": [            // "CS ของ BKK ที่ rotate อยู่"
      { "staff": { "staffId": 104, "employeeNo": "0104", "shortName": "Montean T.", "...": "StaffRef" },
        "toStationCode": "HKT", "until": "2026-12-31",           // null = ไม่มีวันสิ้นสุด
        "typeLabels": [ { "aircraftTypeCode": "A320", "engineCode": "LEAP-1A" } ] }
    ],
    "tabCounts": { "amelHolders": 45, "customerAuthHolders": 71, "dataIssues": 5 },  // dataIssues = DataIssue OPEN ที่ source QA/HUMAN_OS ของ CS (06)
    "sources": [ { "source": "QA", "syncedAt": "2026-11-16T23:00:00Z", "isStale": false },
                 { "source": "HUMAN_OS", "syncedAt": "2026-11-16T23:00:00Z", "isStale": false } ]
  }
}
```
**กฎ**
- headcount นับเฉพาะ `position = "CS"` · Mech ที่มี AMEL ไม่นับ (นับใน `/mech-staff-summary`)
- `rotatedOut/rotatedIn` มาจาก rotate ที่มีผลในวันที่ `date` (`05`) · `onLeave` = ลาที่อนุมัติทั้งวันจาก Human OS
- `stationBasis=HOME` → `fullyQualifiedOf = home` · `ACTUAL` → `= actual`
- field เดิม `validCs` = `fullyQualified` ของทุกสถานีเมื่อไม่ส่ง `stationCode` (ความหมายเดิม: SAMS CRS ยังไม่หมดอายุ) ★ ยืนยันว่าเปลี่ยนนิยามได้ (§9 Q5)

---

### 4.2 `POST /roster/engine-summary` (ขยาย)

**วัตถุประสงค์:** ตาราง "จำนวนคนที่ทำแบบเครื่องนี้ได้" ของ 13B (capability) และหน้า aircraft-type-summary เดิม (endpoint เดียว)
**บทบาท:** เหมือน §4.1

**Request**
```jsonc
{
  // ── เดิม ──
  "station": "BKK",            // "" = ทุกสถานี (คงชื่อเดิม · alias "stationCode" ใช้ได้)
  "search": "",
  // ── ใหม่ (optional ทั้งหมด · ไม่ส่ง = พฤติกรรมเดิม) ──
  "stationBasis": "ACTUAL",    // HOME | ACTUAL
  "date": "2026-11-17",
  "position": "CS",            // CS | MECH | ALL · ค่าเริ่มต้น CS
  "includeComparison": true,   // คืน minimum + comparison + actionItems
  "familyGroupCodes": ["A320_FAMILY", "B737"]   // filter กลุ่มตระกูล
}
```
**Response** (เพิ่มเฉพาะ field ใหม่ · field เดิม `kpiSummary`, `families[].summary`, `engines[].licensedCount/certifyingCount/status/statusLabel/coveragePercentage/combinations` คงไว้)
```jsonc
{
  "message": "success",
  "responseData": {
    "kpiSummary": { "...": "เดิม" },
    "stationCode": "BKK", "stationBasis": "ACTUAL", "date": "2026-11-17",
    "familyGroups": [ { "code": "A320_FAMILY", "name": "A320 family", "sortOrder": 1 },
                      { "code": "B737", "name": "Boeing 737", "sortOrder": 2 },
                      { "code": "WIDEBODY", "name": "Widebody", "sortOrder": 3 } ],
    "families": [
      {
        "familyCode": "A320", "familyName": "Airbus A320",
        "familyGroupCode": "A320_FAMILY",                       // ใหม่
        "summary": { "licensedCount": 12, "certifyingCount": 9 },
        "engines": [
          {
            "engineCode": "CFM56", "engineName": "CFM56-5B",
            "licensedCount": 8, "certifyingCount": 7, "status": "ADEQUATE", "statusLabel": "Adequate",
            "coveragePercentage": 88, "combinations": [ "...เดิม" ],
            // ── ใหม่ ──
            "capability": {
              "b1": 7,              // คน position=CS ที่ใช้ B1 กับ type×engine นี้ได้ ณ date (นิยาม §4.2 กฎ 1)
              "b2": 5,
              "both": 3,            // มีทั้ง B1 และ B2 ของ type×engine นี้
              "unique": 9,          // = b1 + b2 − both  (server คำนวณ · frontend ไม่คำนวณเอง)
              "customerAuth": 7,    // คนใน unique ที่มี customer authorization อย่างน้อย 1 สายการบินสำหรับ type×engine นี้
              "mechWithAmel": 1,    // Mech ที่มี type rating นี้แต่ยังไม่มี company auth (ไม่นับใน b1/b2)
              "expiring": 3         // คนใน unique ที่มีรายการหมดใน expiryWarningDays
            },
            "minimum": {            // null เมื่อสถานีไม่ได้ตั้งขั้นต่ำของแบบนี้
              "b1": 5, "b2": 3, "combined": 8,                 // combined = คนรวมเมื่อต้องใช้ B1 + B2 พร้อมกัน
              "source": "MANNING_STANDARD", "ref": "BKK · max ต่อช่วงงาน"   // ★ §9 Q2
            },
            "comparison": { "b1": "ENOUGH", "b2": "ENOUGH", "combined": "TIGHT" }
          }
        ]
      }
    ],
    "actionItems": [               // "ต้องดำเนินการ · BKK" · frontend สร้างข้อความจาก code + params
      { "code": "TYPE_SHORT", "aircraftTypeCode": "A320", "engineCode": "LEAP-1A",
        "params": { "actual": 3, "minimum": 4, "homeCount": 4, "mechWithAmel": 1 },
        "relatedStaff": [ { "staffId": 104, "shortName": "Montean T.", "reason": "ROTATED_OUT", "toStationCode": "HKT", "until": "2026-12-31" } ] },
      { "code": "NO_B2", "aircraftTypeCode": "B737", "engineCode": "LEAP-1B",
        "params": { "b2": 0, "minimumB2": 1 },
        "relatedStaff": [ { "staffId": 250, "shortName": "Chuchai Y.", "reason": "MECH_HAS_TYPE_RATING" } ],
        "suggestedNotice": { "ownerRole": "QA", "topic": "PROPOSE_COMPANY_AUTH" } },   // ปุ่มนี้เรียก #29
      { "code": "TYPE_TIGHT", "aircraftTypeCode": "A321", "engineCode": "CFM56",
        "params": { "rotatedOutCount": 3 } }
    ],
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ**
1. **นับ capability** (ข้อกำหนด §12): คนหนึ่งนับได้หลายแถว · ถ้ามี B1 และ B2 ของ type×engine เดียวกัน นับทั้งใน `b1` และ `b2` และใน `both` · `b1/b2` นับเฉพาะคนที่ **ด่าน 4 ผ่าน** สำหรับ type×engine และ category นั้น ณ `date` (ใบอนุญาต + type rating + company auth + อบรมบังคับ + Active; recency ไม่ตัด แต่เตือน) ★ §9 Q3
2. ขอบเขตคน: `stationBasis=HOME` → `homeStationCode = station` · `ACTUAL` → อยู่จริงในวันที่ (rotate เข้า/ออก, ลาทั้งวันไม่นับ) · `station=""` → รวมทุกสถานีที่ผู้ใช้มีสิทธิ์ (คนนับครั้งเดียว)
3. `comparison`: `SHORT` เมื่อ actual < minimum · `TIGHT` เมื่อ 0 ≤ actual − minimum ≤ `tightMargin` · `ENOUGH` เมื่อเกิน · `tightMargin` มาจากสมมติฐาน "เกณฑ์แจ้งเตือน" (ค่าเริ่มต้น 1 · ตรงกับตัวอย่าง 4/3 ตึง, 7/5 พอ) · `combined` เทียบ `unique` กับ `minimum.combined`
4. `minimum` ทุกสถานี (`station=""`) = ผลรวมขั้นต่ำของแต่ละสถานี ★ §9 Q2
5. ต้องส่ง `includeComparison=true` เพื่อคำนวณ `minimum`/`actionItems` (หน้า aircraft-type-summary เดิมไม่ต้องจ่ายต้นทุนนี้)
6. ค่า `status/statusLabel` เดิมคงสูตรเดิม (เพื่อหน้าเดิม) · หน้าใหม่ใช้ `comparison` แทน และไม่แสดง `statusLabel` (API ไม่ควรส่งข้อความแปล · 00 §2)

**Error:** 400 `VALIDATION_FAILED` (`stationBasis` ผิด) · 403 `FORBIDDEN` · 503 `UPSTREAM_UNAVAILABLE` (QA/Human OS ซิงก์ไม่ได้ → คืนข้อมูลล่าสุดได้พร้อม `isStale: true` แทน 503 ถ้ามี cache)

---

### 4.3 `POST /roster/engine-summary/export` (ใหม่)

**วัตถุประสงค์:** ปุ่ม "ส่งออก Excel" ของ 13B
**บทบาท:** บทบาทเดียวกับ §4.2 และต้องมี `canExport` ของเมนู `CERTIFYING_STAFF`
**Request:** body เดียวกับ §4.2 + `{ "lang": "th" | "en", "sheets": ["HEADCOUNT", "CAPABILITY", "ACTIONS", "ROTATED_OUT"] }`
**Response:** ไฟล์ `.xlsx` (`Content-Disposition: attachment; filename="type-rating-BKK-2026-11-17.xlsx"`) · error ยังเป็น envelope JSON
**กฎ:** ชื่อคนในไฟล์ใช้ระดับการเห็นเดียวกับหน้าจอ (§5) · หัวไฟล์ระบุสถานี, basis, วันที่, เวลาซิงก์แต่ละแหล่ง · ปี ค.ศ./พ.ศ. ตาม `lang`
**Audit:** `action: "EXPORT"`, `entity: "TypeRatingOverview"`, `after: { filter, sheets, rowCount }`

---

### 4.4 `POST /roster/certifying-staff/amel` และ `POST /roster/mech-staff/amel` (ขยาย)

**วัตถุประสงค์:** 14 AMEL matrix (CS) และ 18 Mech ที่มี AMEL · ทั้งสองใช้ shape เดียวกัน ต่างกันที่ `position` ของคนในผลลัพธ์
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐ · EXE ไม่เห็นหน้านี้ (มีเลขใบอนุญาต) ★ §9 Q8

**Request** (เดิม + ใหม่)
```jsonc
{
  "search": "", "station": "", "aircraftType": "", "page": 1, "pageSize": 50,   // เดิม
  "licenseCategory": "ALL",            // ใหม่: B1 | B2 | ALL  ("ประเภท: B1 + B2")
  "familyGroupCodes": ["A320_FAMILY", "B737"],   // ใหม่: "ตระกูลเครื่อง"
  "onlyWithTypeRating": true,          // ใหม่: "เฉพาะคนที่มี type rating"
  "expiryWarningDays": 90,             // ใหม่
  "promotionStatus": null              // ใหม่ เฉพาะ /mech-staff/amel: READY_FOR_CS | NEEDS_TRAINING | PENDING_QA_ASSESSMENT | NO_TYPE_RATING | CAT_A
}
```
**Response** (เพิ่มจากของเดิมใน `roster-certifying-staff.md` §2)
```jsonc
{
  "message": "success",
  "responseData": {
    "columns": {
      "fixedColumns": [ "...เดิม" ],
      "groups": [
        { "id": "A320", "aircraft": "A320", "familyGroupCode": "A320_FAMILY",
          "columns": [
            { "id": "A320-CFM56", "label": "CFM56", "code": "CFM56", "engine": "CFM56", "width": 140,
              "aircraftTypeCode": "A320", "engineCode": "CFM56",       // ใหม่ (รหัส master)
              "b1Count": 12, "b2Count": 5 }                            // ใหม่: แถว "จำนวนคน (ทั้งหมด)" นับตาม filter ทั้งชุด ไม่ใช่เฉพาะหน้า
          ] }
      ]
    },
    "rows": [
      {
        "id": "staff-083", "staffNo": "0083", "name": "Chantit Leksongneon", "position": "ACS",
        "aircraftType": "B1.1", "station": "BKK",                         // เดิม
        "staffId": 83, "shortName": "Chantit L.",                           // ใหม่
        "licenseCategories": ["B1"], "homeStationCode": "BKK", "currentStationCode": "BKK",
        "alerts": [                                                         // ใหม่: ป้ายใต้ชื่อ
          { "code": "TRAINING_EXPIRING", "trainingCode": "HF", "validTo": "2026-11-28" },
          { "code": "DUPLICATE_SOURCE_ROWS", "params": { "rows": 2 } }       // "ข้อมูลซ้ำ 2 แถว" → DataIssue
        ],
        "promotionStatus": null,                                            // เฉพาะ mech: "READY_FOR_CS" ...
        "qualifications": {
          "A320-CFM56": {
            "qualified": true, "licenceNo": "TCAR-66.B1.1-3604", "issueDate": "2019-03-01", "expiryDate": "2029-03-31",  // เดิม
            "category": "B1",                 // ใหม่: "B1" | "B2" | "B1+B2" | "CAT_A"
            "status": "VALID",                // ใหม่: QualCellStatus
            "validTo": "2029-03-31",          // ใหม่: วันที่ใกล้สุดของ type rating / company auth ที่ทำให้ cell นี้ใช้ได้
            "authorized": true,               // ใหม่: มี company authorization แล้ว · Mech = false → "ยังไม่ได้ auth."
            "qualificationIds": [5012, 7781]  // ใหม่: อ้าง Qualification.id (ใช้เปิด drawer / แจ้งเจ้าของ)
          }
        }
      }
    ],
    "pagination": { "page": 1, "pageSize": 50, "totalRecords": 45, "totalPages": 1 },
    "maskedFields": [],                   // เช่น ["licenceNo"] เมื่อบทบาทไม่มีสิทธิ์เห็นเลขใบอนุญาต (§5)
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ**
- `/certifying-staff/amel` คืนเฉพาะ `position = CS` · `/mech-staff/amel` คืนเฉพาะ `position = MECH` ที่มี AMEL (B1.1, B2, Cat A)
- `qualified` เดิม = `status in (VALID, EXPIRING)` เพื่อหน้าเดิม
- `promotionStatus` (Mech): `READY_FOR_CS` มี type rating ที่ยังมีผล + อบรมบังคับครบ รอแค่ company auth · `NEEDS_TRAINING` ขาดอบรมบังคับ · `PENDING_QA_ASSESSMENT` QA รับเรื่องแล้ว · `NO_TYPE_RATING` · `CAT_A`
- ชื่อในแถว: ตาม §5 (`name` เป็นชื่อเต็มเฉพาะบทบาทที่เห็นชื่อเต็ม · ไม่งั้นส่ง `shortName` ใน `name`)
- `search` จับเลขใบอนุญาตแบบไม่สนขีด/จุด (เหมือน §4.5)
- **Audit:** เปิดตารางที่มีเลขใบอนุญาตบันทึก `action: "VIEW_PERSONAL_LIST"` ครั้งละ request (ไม่บันทึกรายคน) `after: { screen: "AMEL_MATRIX", filter, staffCount }`

**Per-person drawer ของหน้า 14** ใช้ §4.7 (`GET /roster/staff/{staffId}/qualifications?view=SUMMARY`)

---

### 4.5 `POST /roster/staff/search` (ใหม่)

**วัตถุประสงค์:** 14a รายชื่อ CS/Mech แบบเลือกคอลัมน์ · ค้นหาเลขใบอนุญาต
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐ · EXE ได้เฉพาะคอลัมน์ไม่ล็อกและชื่อย่อ

**Request**
```jsonc
{
  "stationCode": "",                    // ว่าง = ทุกสถานีที่มีสิทธิ์
  "stationBasis": "HOME",
  "positions": ["CS"],                  // CS | MECH
  "q": "66B1",                          // ค้นหา ID / ชื่อ / เลขใบอนุญาต (normalize)
  "columns": ["employeeNo", "name", "position", "stationCode", "amelNo", "easaNo", "faaNo", "samsAuthNo", "typeRatings"],
  "page": 1, "perPage": 50,
  "sort": [{ "field": "employeeNo", "dir": "asc" }]
}
```
**Response**
```jsonc
{
  "message": "success", "page": 1, "perPage": 50, "total": 5, "totalAll": 71,   // totalAll = ก่อนกรอง q ("พบ 5 จาก 71 คน")
  "responseData": {
    "columns": [                          // คอลัมน์ที่ได้จริงหลังตัดสิทธิ์ (ลำดับตาม request)
      { "key": "employeeNo", "source": "HUMAN_OS", "restricted": false },
      { "key": "amelNo", "source": "QA", "restricted": true }
    ],
    "rows": [
      {
        "staff": { "staffId": 77, "employeeNo": "0077", "displayName": "ธนากร ส.", "shortName": "ธนากร ส.", "position": "CS", "homeStationCode": "BKK", "...": "StaffRef" },
        "values": {
          "amelNo":     { "value": "TCAR-66.B1.1-1077", "validTo": "2029-08-31", "status": "VALID" },
          "easaNo":     null,
          "faaNo":      { "value": "A&P 3412xxx", "validTo": null, "status": "VALID" },
          "samsAuthNo": { "value": null, "status": "PENDING" },          // "รอ QA ออก"
          "typeRatings": [ { "aircraftTypeCode": "B737", "engineCode": "CFM56-7B", "category": "B1" } ],
          "customerAuths": [ { "airlineCode": "XC", "aircraftTypeCode": "B737" } ],
          "nearestExpiry": { "date": "2026-12-18", "kind": "TRAINING", "code": "HF" }
        },
        "matchedOn": ["amelNo"]           // ไฮไลต์คำที่ตรง
      }
    ],
    "maskedColumns": ["easaNo"],          // คอลัมน์ที่ขอแต่ไม่มีสิทธิ์ (frontend แสดง 🔒)
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ**
- คอลัมน์ที่เลือกได้: `employeeNo`, `name`, `position`, `stationCode` (HR) · `amelNo`, `easaNo`, `faaNo`, `samsAuthNo` (QA · **ล็อก**) · `typeRatings`, `customerAuths` (QA) · `nearestExpiry` (QA · Training)
- คอลัมน์ล็อกส่งได้เฉพาะบทบาทที่มีสิทธิ์ "เลขใบอนุญาต / company authorization" (PLN, SM◐, SL◐, QA, HR, TRN) · บทบาทอื่นได้ `maskedColumns` แทน ไม่ error
- `q` normalize ทั้งสองฝั่ง: ตัดอักขระที่ไม่ใช่ตัวอักษร/ตัวเลข + ไม่สนตัวพิมพ์ ("66B1" ตรงกับ "TCAR-66.B1.1-1015") · **ค้นในคอลัมน์ล็อกเฉพาะเมื่อผู้ใช้มีสิทธิ์เห็น** (กันการเดาเลขผ่านการค้นหา)
- **Audit:** `VIEW_PERSONAL_LIST` เมื่อมีคอลัมน์ล็อกในผล `after: { screen: "STAFF_LIST", columns, q, staffCount }`

---

### 4.6 `GET | PUT | DELETE /roster/me/column-sets/{screenKey}` (ใหม่)

**วัตถุประสงค์:** "เลือกคอลัมน์ ▾" + "บันทึกเป็นค่าของฉัน" + "ค่าเริ่มต้น" · `screenKey`: `CS_LIST` (14a), `MECH_SKILLS` (17B), `CS_AMEL` (ซ่อนกลุ่มแบบเครื่อง · สมมติฐาน)
**บทบาท:** ผู้ใช้ทุกคนที่มี `canView` ของเมนูหน้านั้น · เก็บต่อผู้ใช้ (`PLATFORM` เป็นเจ้าของ)

```jsonc
// GET → responseData
{
  "screenKey": "CS_LIST",
  "available": [
    { "key": "employeeNo", "source": "HUMAN_OS", "restricted": false, "permitted": true, "default": true },
    { "key": "amelNo", "source": "QA", "restricted": true, "permitted": true, "default": true },
    { "key": "faaNo", "source": "QA", "restricted": true, "permitted": false, "default": false }
  ],
  "selected": ["employeeNo", "name", "position", "stationCode", "amelNo", "typeRatings"],
  "isDefault": false, "rowVersion": 3
}
// PUT body
{ "selected": ["employeeNo", "name", "amelNo", "samsAuthNo", "typeRatings"], "rowVersion": 3 }
// DELETE → คืน GET ของค่าเริ่มต้น
```
**กฎ:** `selected` ที่ไม่อยู่ใน `available` → 400 `VALIDATION_FAILED` · คอลัมน์ `permitted:false` บันทึกได้แต่ตอนค้นหาจะถูก mask (สิทธิ์อาจเปลี่ยนภายหลัง) · `rowVersion` ไม่ตรง → 409 `VERSION_CONFLICT` · ไม่บันทึก audit (ไม่ใช่ข้อมูลส่วนบุคคลของผู้อื่น)

---

### 4.7 `GET /roster/staff/{staffId}/qualifications` (ใหม่)

**วัตถุประสงค์:** แหล่งเดียวของ "คุณสมบัติรายคน" ใช้ 3 ที่: drawer สรุปรายคนหน้า 14 (`view=SUMMARY`), แท็บคุณสมบัติของ 14b, Qualification Registry หน้า 4 (`include=history`)
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐ (คนที่ home หรือ current station อยู่ในสถานีของตน) · TEC เฉพาะตัวเอง · อื่น 403

**Query:** `view=FULL|SUMMARY` (ค่าเริ่มต้น FULL) · `include=history` · `asOf=2026-12-17T00:00:00Z` (สถานะ ณ เวลานั้น · ค่าเริ่มต้นตอนนี้) · `expiryWarningDays`

**Response**
```jsonc
{
  "message": "success",
  "responseData": {
    "staff": { "staffId": 77, "employeeNo": "E1077", "displayName": "ธนากร ส.", "position": "CS", "licenseCategories": ["B1"], "homeStationCode": "BKK", "...": "StaffRef" },
    "overall": {
      "status": "RESTRICTED",           // FULLY_QUALIFIED | RESTRICTED | NOT_QUALIFIED
      "crsSuspendedFrom": "2026-12-18", // "งดเซ็น CRS ตั้งแต่ 18 ธ.ค."
      "blockingQualificationIds": [9001]
    },
    "licences": [                        // "ใบอนุญาตและเลขอนุมัติ" (🔒)
      { "scheme": "AMEL", "number": "TCAR-66.B1.1-1077", "category": "B1", "subcategory": "B1.1", "validTo": "2029-08-31", "status": "VALID", "qualificationId": 5001 },
      { "scheme": "EASA", "number": null, "status": "NONE" },
      { "scheme": "FAA",  "number": "A&P 3412xxx", "validTo": null, "status": "VALID", "qualificationId": 5002 },
      { "scheme": "SAMS", "number": "SAMS-CRS-0477", "validTo": "2027-06-30", "status": "VALID", "qualificationId": 5003 }
    ],
    "layers": [                          // "สิทธิ์ที่ใช้จัดงาน" ① ② ③ (ตรงกับด่าน 3, 5, 4)
      { "layer": "ORG_APPROVAL", "gate": 3, "items": [
          { "qualification": { "id": 3001, "kind": "ORG_APPROVAL", "aircraftTypeCode": "B737", "validTo": null, "status": "VALID",
                               "source": "QA", "sourceRef": "CAAT-145-BKK", "syncedAt": "2026-12-16T23:00:00Z" },
            "label": { "regulator": "CAAT", "approval": "Part-145", "stationCode": "BKK" } } ] },
      { "layer": "CUSTOMER", "gate": 5, "items": [
          { "qualification": { "id": 6101, "kind": "CUSTOMER_AUTH", "airlineCode": "XC", "aircraftTypeCode": "B737", "engineCode": null, "validTo": "2027-10-31", "status": "VALID", "source": "QA", "sourceRef": "XC-AUTH-22", "syncedAt": "..." } },
          { "qualification": { "id": 6102, "kind": "CUSTOMER_AUTH", "airlineCode": "MAS", "aircraftTypeCode": "B737-800", "validTo": "2027-02-28", "status": "EXPIRING", "...": "" } },
          { "qualification": null, "missing": { "airlineCode": "DRK", "aircraftTypeCode": "A319" } }      // "ไม่มี" · เฉพาะลูกค้าของสถานีที่คนนี้อยู่
      ] },
      { "layer": "PERSON", "gate": 4, "items": [
          { "qualification": { "id": 7001, "kind": "COMPANY_AUTH", "aircraftTypeCode": "B737", "engineCode": "CFM56-7B", "category": "B1", "validTo": "2027-06-30", "status": "VALID", "source": "QA", "...": "" } },
          { "qualification": { "id": 9001, "kind": "TRAINING", "trainingCode": "HF_RECURRENT", "validTo": "2026-12-18", "status": "EXPIRED", "source": "TRAINING", "...": "" },
            "renewal": { "status": "NOT_REGISTERED" } },
          { "qualification": { "id": 9101, "kind": "RECENCY", "aircraftTypeCode": "B737", "engineCode": "LEAP-1B", "status": "EXPIRING", "source": "PLATFORM", "...": "" },
            "recency": { "monthsWorked": 7, "windowMonths": 24, "thresholdMonths": 6, "basis": "ROSTER_ASSIGNMENTS", "estimated": true } }
      ] }
    ],
    "typeRatings": [                     // "Type rating และเครื่องยนต์"
      { "aircraftTypeCode": "A320", "engines": ["CFM56", "V2500", "LEAP-1A", "PW1100G"], "category": "B1", "since": "2019-03-01",
        "differences": [ { "code": "NEO", "since": "2022-05-01" } ], "status": "VALID", "qualificationIds": [5101] }
    ],
    "pending": [                         // "รอเจ้าของข้อมูลยืนยัน" (ไม่นับสิทธิ์จนยืนยัน)
      { "pendingId": 411, "label": { "kind": "AIRSIDE_PASS", "stationCode": "BKK" }, "origin": "EXCEL_IMPORT", "ownerRole": "HR", "waitingDays": 21, "effect": "USES_PREVIOUS_DATA" }
    ],
    "confirmations": [ { "source": "QA", "confirmedAt": "2026-11-12T03:00:00Z" }, { "source": "HUMAN_OS", "confirmedAt": "2026-11-01T00:00:00Z" } ],
    "history": [                         // เฉพาะ include=history: ทุกเวอร์ชันของ Qualification (จาก sync)
      { "qualificationId": 9001, "changedAt": "2025-12-18T00:00:00Z", "field": "validTo", "oldValue": "2025-12-18", "newValue": "2026-12-18", "source": "TRAINING", "sourceRef": "LMS-88121" }
    ],
    "ownerLinks": [ { "ownerRole": "QA", "menuCode": "QA_AUTHORITY_AUTH", "href": "/qa/authorization/authority?staffId=77" } ],   // แสดงเฉพาะผู้ที่มีสิทธิ์เมนูนั้น (สมมติฐาน path)
    "readOnly": true,
    "maskedFields": [],
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ**
- `view=SUMMARY` คืน `staff`, `overall`, `licences`, `typeRatings`, `layers` (ไม่มี `history`, `pending` เหลือแค่จำนวน) สำหรับ drawer หน้า 14
- `layers[CUSTOMER].missing` คืนเฉพาะสายการบิน×แบบเครื่องที่สถานีของคนนี้ให้บริการ (จากสัญญา/ตารางบิน) เพื่อไม่ให้รายการยาวเกิน
- **recency** ใช้ `basis: "ROSTER_ASSIGNMENTS"`, `estimated: true` จนกว่าจะเชื่อม MRO (§4.14.3)
- `readOnly: true` เสมอ · ไม่มีปุ่มแก้
- **Audit:** ทุกครั้ง `action: "VIEW_PERSONAL"`, `entity: "Staff"`, `entityId: staffId`, `after: { screen, view, include }` · TEC ดูของตัวเองไม่บันทึก ★ §9 Q9

---

### 4.8 `GET /roster/staff/{staffId}/profile` (ใหม่)

**วัตถุประสงค์:** หัวโปรไฟล์ 14b + แท็บ "ภาพรวม" (ใช้ร่วมกับ §4.7, §4.9a–c สำหรับแท็บอื่น) · หน้าเดียวกันสำหรับ CS และ Mech
**บทบาท:** เหมือน §4.7

**Response**
```jsonc
{
  "message": "success",
  "responseData": {
    "staff": { "staffId": 77, "employeeNo": "E1077", "displayName": "ธนากร ส.", "nameTh": "ธนากร ส…", "nameEn": null,
               "position": "CS", "licenseCategories": ["B1"], "homeStationCode": "BKK", "currentStationCode": "BKK",
               "team": { "teamId": 11, "name": "A" }, "employmentStart": "2019-03", "employmentType": "PERMANENT",
               "source": "HUMAN_OS", "sourceRef": "EMP-1077", "syncedAt": "..." },
    "alerts": [
      { "code": "CRS_SUSPENDED", "from": "2026-12-18", "qualificationId": 9001 },
      { "code": "TRANSFER_PLANNED", "toStationCode": "HKT", "effectiveDate": "2027-03-01", "status": "PENDING_APPROVAL", "planId": 55 }
    ],
    "qualificationSummary": { "...": "= §4.7 view=SUMMARY (ฝังมาเพื่อลด request)" },
    "pendingConfirmations": [ "...เหมือน §4.7 pending" ],
    "transferPlan": {                     // แผนย้ายถาวร (เจ้าของ: 05) · null ถ้าไม่มี
      "planId": 55, "fromStationCode": "BKK", "toStationCode": "HKT", "effectiveDate": "2027-03-01",
      "status": "PENDING_APPROVAL", "approvers": ["LM_MANAGER", "HR"],
      "readiness": [                      // "สิ่งที่ต้องพร้อมก่อนเริ่มงานที่ HKT" · ระบบตรวจจากแบบเครื่องและลูกค้าของสถานีใหม่
        { "code": "STATION_AUTH", "stationCode": "HKT", "status": "WAITING_OWNER", "ownerRole": "QA" },
        { "code": "AIRSIDE_PASS", "stationCode": "HKT", "status": "SUBMITTED", "ownerRole": "HR" },
        { "code": "CUSTOMER_AUTH", "airlineCode": "MAS", "aircraftTypeCode": "B737", "status": "OK" },
        { "code": "TYPE_RATING", "aircraftTypeCode": "B737", "status": "OK" },
        { "code": "TRAINING", "trainingCode": "HF_RECURRENT", "status": "MUST_RENEW_BEFORE" },
        { "code": "TEAM_AND_PATTERN", "status": "WAITING_OWNER", "ownerRole": "STATION_MANAGER" }
      ],
      "onEffect": { "futureAssignmentsAfterDate": 0, "carryOverCounters": ["NIGHT_SHIFTS", "HOLIDAYS"], "personalExceptionsToReview": 0 }
    },
    "allowedActions": ["NOTIFY_OWNER", "VIEW_AUDIT", "VIEW_HOURS", "VIEW_SCHEDULE"],   // ใช้ซ่อน/แสดงปุ่ม
    "maskedFields": [],
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ:** `allowedActions` คำนวณจากบทบาท × สถานี · `VIEW_AUDIT` → เปิดหน้า Audit (`06`) กรอง `entity=Staff&entityId=77` · `NOTIFY_OWNER` → เรียก #29
**Audit:** `VIEW_PERSONAL` `after: { screen: "PROFILE", tab: "OVERVIEW" }` (1 รายการ แม้ฝัง §4.7)
**Error:** 404 `NOT_FOUND` · 403 `FORBIDDEN` (SM/SL ต่างสถานี, TEC คนอื่น)

### 4.9a `GET /roster/staff/{staffId}/schedule` (ใหม่ · read model)

**วัตถุประสงค์:** "ตาราง 14 วัน" และ "เที่ยวบินวันนี้" ใน 14b · **อ่านจาก `RosterEntry` (`02`) และ `Assignment` (`01`)** ไม่มีข้อมูลของตัวเอง ถ้า `02` มี `POST /roster/roster-entries/search` ที่กรอง `staffId` ได้ ให้ใช้ตัวนั้นแทน `days[]`
**บทบาท:** PLN, HR ทุกสถานี · SM◐, SL◐ · TEC ตัวเอง
**Query:** `from=2026-12-17&to=2026-12-30&flightsDate=2026-12-17`
```jsonc
{
  "responseData": {
    "days": [ { "date": "2026-12-17", "shiftCode": "D", "canCertify": true, "isRotate": false, "hasPersonalException": false },
              { "date": "2026-12-18", "shiftCode": "D", "canCertify": false } ],   // canCertify=false → กรอบแดง "ทำงานได้แต่ไม่เซ็น CRS"
    "pattern": { "teamName": "A", "summary": { "D": 2, "N": 2, "OFF": 4 } },
    "flights": [ { "flightId": 9912, "sta": "2026-12-17T05:40:00Z", "flightNo": "MH710", "registration": "9M-XXB", "aircraftTypeCode": "B737", "role": "B1", "workType": "FULL_CRS", "level": "CONFIRMED" } ]
  }
}
```

### 4.9b `GET /roster/staff/{staffId}/hours` (ใหม่)

**วัตถุประสงค์:** "ชั่วโมงและความเป็นธรรม" ใน 14b · แสดง **duty (รวมพัก) คู่กับ net (หักพัก)** ตามข้อกำหนด §7.1 และ §12
**บทบาท:** PLN, HR ทุกสถานี · SM◐ · TEC ตัวเอง · SL/QA/TRN ไม่เห็น (ข้อมูลส่วนบุคคล) ★ §9 Q8
**Query:** `month=2026-12`
```jsonc
{
  "responseData": {
    "month": "2026-12",
    "monthTotals": { "dutyMin": 5880, "netMin": 5400, "plannedDutyMin": 5760, "actualUntil": "2026-12-17", "breakRule": "ONE_HOUR_AFTER_5H" },
    "max7Days": { "dutyMin": 2880, "netMin": 2640, "limitDutyMin": 4320, "limitNetMin": 2880, "windowEnd": "2026-12-14", "otMin": 0 },
    "ot6Months": { "totalMin": 4260, "maxMonth": { "month": "2026-07", "otMin": 1080 } },
    "fairness": { "nightShiftsVsStationAvg": -1.4, "windowMonths": 6, "publicHolidaysWorked": 2, "year": 2026 },
    "leaveBalance": { "annualLeaveDays": 9, "source": "HUMAN_OS", "syncedAt": "..." },
    "actualSource": { "source": "HUMAN_OS", "syncedAt": "..." }    // เวลาจริงมาจากระบบลงเวลา
  }
}
```
**กฎ:** ใช้ตัวคำนวณชั่วโมงเดียวกับรายงาน OT (`06` · 33a-2) และสรุปตาราง (`02` · 25e) · หน่วยนาที (00 §2) · ไม่มีจำนวนเงิน
**Audit:** `VIEW_PERSONAL` `after: { screen: "PROFILE", tab: "HOURS", month }`

### 4.9c `POST /roster/staff/{staffId}/history/search` (ใหม่)

**วัตถุประสงค์:** "ประวัติล่าสุด" ใน 14b · เหตุการณ์ที่อ่านง่าย (ไม่ใช่ audit ดิบ)
**บทบาท:** PLN, QA, HR ทุกสถานี · SM◐, SL◐
```jsonc
// request
{ "page": 1, "perPage": 20, "types": ["QUALIFICATION_EFFECT", "ASSIGNMENT_CHANGE", "IMPORT", "TRANSFER"] }
// responseData[]
[
  { "at": "2026-12-15T01:00:00Z", "type": "QUALIFICATION_EFFECT", "code": "CRS_SUSPENDED", "params": { "from": "2026-12-18", "trainingCode": "HF_RECURRENT" }, "actor": { "kind": "SYSTEM" }, "source": "TRAINING" },
  { "at": "2026-12-15T01:05:00Z", "type": "ASSIGNMENT_CHANGE", "code": "REASSIGNED_TO", "params": { "date": "2026-12-18", "role": "B1", "aircraftTypeCode": "B737", "toStaffShortName": "Mark L." }, "actor": { "kind": "USER", "role": "PLANNER" }, "auditId": 88123 },
  { "at": "2026-12-01T03:00:00Z", "type": "IMPORT", "code": "EXCEL_IMPORTED_PENDING", "params": { "items": ["AIRSIDE_PASS", "AIRSIDE_DRIVING"] }, "actor": { "kind": "SYSTEM" } }
]
```
**กฎ:** ดึงจาก `AuditLog` + เหตุการณ์ซิงก์ · ลิงก์ `auditId` ไปหน้า Audit (`06`) เฉพาะผู้มีสิทธิ์ Audit

---

### 4.10 สิทธิ์ลูกค้า (หน้า 15)

#### 4.10.1 `POST /roster/customer-authorizations/airlines/search` (ใหม่)
**วัตถุประสงค์:** การ์ดสายการบินด้านบน (ABL 8 คน · ขั้นต่ำ 4 · หมดอายุใน 90 วัน 2 · รออนุมัติ 2)
**บทบาท:** PLN, QA, COM, EXE ทุกสถานี · SM◐, SL◐ (EXE/COM เห็นเฉพาะตัวเลข ไม่มีรายชื่อ)
```jsonc
// request
{ "stationCode": "BKK", "stationBasis": "ACTUAL", "date": "2026-11-17", "airlineCodes": [], "expiryWarningDays": 90, "page": 1, "perPage": 50 }
// responseData[]
[
  { "airlineCode": "ABL", "airlineName": "Air Busan",
    "authorizedCount": 8,             // คน (ไม่ซ้ำ) ที่มี customer auth ที่ใช้ได้อย่างน้อย 1 แบบของ ABL
    "minimum": 4,                      // ขั้นต่ำตามสัญญา (Commercial) · null = ไม่ได้ระบุ
    "comparison": "ENOUGH",            // ใช้กฎ §4.2 ข้อ 3
    "expiringCount": 2, "expiredCount": 0, "pendingCount": 2,
    "worstType": { "aircraftTypeCode": "A321", "engineCode": "CFM56", "authorized": 4, "minimum": 4, "comparison": "TIGHT" },
    "source": "QA", "syncedAt": "..." }
]
```
**กฎ:** เรียงสายการบินที่แย่ที่สุดก่อน (SHORT → TIGHT → มีหมดอายุ) · การ์ด "+15 สายการบินอื่น" = ผลที่เหลือในหน้าถัดไป

#### 4.10.2 `POST /roster/certifying-staff/aircraft-licence` (ขยาย)
**วัตถุประสงค์:** matrix สายการบิน × แบบเครื่อง × เครื่องยนต์ รายคน (หน้า 15 ตารางหลัก)
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐
**Request ใหม่ (additive):** `airlineCodes: string[]` ("สายการบิน: 4 จาก 19"), `positions: ["ACS","SE","MM","ACI"]`, `onlyWithAnyAuth: boolean`, `stationBasis`, `expiryWarningDays`
**Response ใหม่ (additive):**
```jsonc
{
  "columns": { "airlines": [ { "airlineId": "ABL", "airlineCode": "ABL", "airlineName": "AIR BUSAN",
      "aircraftTypes": [ { "typeId": "A319", "typeName": "A319",
          "subtypes": [ { "id": "ABL_A319_CFM56", "label": "A319 (CFM56)", "engine": "CFM56", "width": 140,
                          "aircraftTypeCode": "A319", "engineCode": "CFM56",
                          "authorizedCount": 8 } ] } ] } ] },          // ใหม่: แถว "มีสิทธิ์ (คน)"
  "rows": [ { "id": "staff-163", "staffId": 163, "shortName": "Chawit C.", "jobTitleCode": "MM",
      "authorizations": { "ABL": { "ABL_A319_CFM56": {
          "status": "true", "authNo": "ABL-AUTH-019", "expiryDate": "2026-12-05",   // เดิม
          "statusCode": "EXPIRING",                                                 // ใหม่: QualCellStatus
          "qualificationId": 6120 } } } } ],
  "positionLegend": [ { "code": "ACS", "name": "Aircraft Certifying Staff" } ]     // ใหม่: tooltip ตำแหน่ง
}
```
**กฎ:** `statusCode = "NO_TYPE_RATING"` เมื่อมี customer auth แต่ไม่มี type rating ที่ตรง (สร้าง DataIssue `CUSTOMER_AUTH_WITHOUT_TYPE_RATING` ด้วย · `06`) และ**ไม่นับ** ใน `authorizedCount` · `status` เดิม map: VALID/EXPIRING → `"true"`, PENDING → `"pending"`, อื่น → `"false"`
**Audit:** `VIEW_PERSONAL_LIST` (มีเลข auth) เหมือน §4.4

#### 4.10.3 `GET /roster/customer-authorizations/airlines/{airlineCode}` (ใหม่)
**วัตถุประสงค์:** drawer สายการบิน (เทียบขั้นต่ำตามสัญญา · เงื่อนไขการได้สิทธิ์ · ต้องติดตาม)
**บทบาท:** PLN, QA, COM ทุกสถานี · SM◐, SL◐ · (`followUps` ซ่อนจาก COM)
**Query:** `stationCode=BKK&date=2026-11-17`
```jsonc
{
  "responseData": {
    "airline": { "airlineCode": "ABL", "airlineName": "Air Busan", "serviceScope": "LINE_MAINTENANCE", "stationCode": "BKK",
                 "contract": { "contractRef": "…", "validTo": null, "source": "COMMERCIAL", "syncedAt": "..." } },   // วันสิ้นสุดสัญญา: ★ ทะเบียนสัญญา
    "headline": [ { "code": "TYPE_TIGHT", "params": { "aircraftTypeCode": "A321", "authorized": 4, "minimum": 4 } },
                  { "code": "PENDING_CUSTOMER_APPROVAL", "params": { "count": 2 } } ],
    "byType": [ { "aircraftTypeCode": "A318", "engineCode": "CFM56", "authorized": 3, "minimum": 2, "comparison": "ENOUGH" },
                { "aircraftTypeCode": "A321", "engineCode": "CFM56", "authorized": 4, "minimum": 4, "comparison": "TIGHT" } ],
    "requirements": {                // "เงื่อนไขการได้สิทธิ์ของ ABL" (QA เป็นเจ้าของ · ข้อความอิสระ)
      "prerequisites": [ { "code": "TYPE_RATING", "params": { "family": "A320_FAMILY" } }, { "code": "COMPANY_CRS" } ],
      "training": "ABL procedures & MEL familiarization",
      "assessment": "ABL Quality exam · pass 80%",
      "renewalMonths": 24, "renewalNoticeDays": 60,
      "source": "QA", "syncedAt": "..."
    },
    "followUps": [                   // "ต้องติดตาม"
      { "staff": { "staffId": 163, "shortName": "Chawit C.", "employeeNo": "0163" }, "code": "EXPIRING_NOT_REGISTERED", "aircraftTypeCode": "A319", "date": "2026-12-05", "qualificationId": 6120 },
      { "staff": { "staffId": 104, "shortName": "Montean T." }, "code": "EXPIRING_REGISTERED", "aircraftTypeCode": "A321", "date": "2026-12-30", "trainingDate": "2026-12-12" },
      { "staff": { "staffId": 60, "shortName": "Jiroj J." }, "code": "PENDING_CUSTOMER_APPROVAL", "aircraftTypeCode": "A321", "submittedAt": "2026-11-03" }
    ],
    "lastConfirmedByCustomerAt": "2026-11-05",
    "sources": [ "SourceStamp" ]
  }
}
```

#### 4.10.4 `POST /roster/customer-authorizations/airlines/{airlineCode}/export` (ใหม่)
**วัตถุประสงค์:** "ส่งออกรายชื่อให้ลูกค้า" (xlsx/pdf) · **บทบาท:** PLN, QA + `canExport`
**Request:** `{ "stationCode": "BKK", "format": "XLSX" | "PDF", "lang": "en", "include": ["NAME", "EMPLOYEE_NO", "AUTH_NO", "TYPES", "EXPIRY"] }`
**กฎ:** ส่งเฉพาะคนที่ลูกค้ารายนี้ออกสิทธิ์ให้ (ลูกค้าเห็นคนของตัวเองเท่านั้น) · ไม่มีข้อมูลชั่วโมง/ลา · ชื่อเต็มได้เพราะเป็นข้อมูลที่ลูกค้าออกเอง ★ §9 Q10
**Audit:** `action: "EXPORT"`, `entity: "CustomerAuthorizationList"`, `entityId: "ABL"`, `after: { staffIds, include }`

---

### 4.11 Qualification Registry (หน้า 4)

หน้า 4 เป็น**มุมมองรายคน**ที่ใช้ข้อมูลจาก §4.7 (`include=history`) + §4.12 (ตรวจ ณ เวลาที่กำหนด) + §4.14.5 (`pending`) + ตัวเลขหัวหน้าจาก §4.14.1 · **ไม่มี endpoint เขียน**

| ปุ่มในต้นแบบ | ใน roster | endpoint |
|---|---|---|
| "+ เพิ่ม / ต่ออายุ" | **ไม่ทำ** (ขัดกับหลักข้อมูลมีเจ้าของเดียว) → แทนด้วย "แจ้งเจ้าของให้เพิ่ม/ต่ออายุ" + ลิงก์ "เปิดในระบบ QA/Training" สำหรับผู้มีสิทธิ์เมนูนั้น | #29 |
| "ตรวจสิทธิ์ ณ เวลาที่กำหนด" (เครื่อง · Station · วันเวลา) | ตรวจด่าน 3–5 | #19 |
| "ประวัติย้อนหลัง" | | #11 `include=history` |
| "รอ Quality ยืนยัน 7 รายการ" · "นำเข้าจาก Excel 612 / 640" | ตัวเลข | #24 |

ถ้ามี client ใดเรียก `POST|PUT|DELETE /roster/qualifications[/{id}]` backend ต้องคืน
```jsonc
// HTTP 409
{ "message": "error", "errorCode": "READ_ONLY_SOURCE", "error": "Qualification is owned by QA",
  "responseData": { "source": "QA", "sourceRef": "SAMS-CRS-0477", "ownerRole": "QA", "noticeEndpoint": "/roster/qualification-notices" } }
```

---

### 4.12 `POST /roster/qualifications/check` (ใหม่ · ด่าน 3–5)

**วัตถุประสงค์:** ตัวตรวจคุณสมบัติตัวเดียวของระบบ (ข้อกำหนด §5.3 ด่าน 3 ① organization approval · ด่าน 4 ③ บุคคล · ด่าน 5 ② ลูกค้า) · rule engine ของ assign/auto-roster/สลับคน/เหตุด่วน (`01`, `02`, `03`) เรียกตัวนี้ภายใน · หน้าจอเรียกตรงสำหรับ "ตรวจสิทธิ์ ณ เวลาที่กำหนด" (4), โปรไฟล์ (14b), และรายชื่อผู้สมัครแทน (9b)
**บทบาท:** PLN, QA ทุกสถานี · SM◐, SL◐ (ตาม `stationCode` ของงาน) · ไม่บันทึกข้อมูลใด ๆ (ไม่ต้อง `dryRun`)

**Request**
```jsonc
{
  "staffIds": [77, 1077],                // 1–200 คน
  "role": "B1",                          // B1 | B2 | MECH | CS_AS_MECH
  "at": "2026-12-18T05:20:00Z",          // เวลาที่ใช้ตรวจวันหมดอายุ
  "gates": [3, 4, 5],                    // ค่าเริ่มต้นทั้ง 3
  // ระบุงาน: แบบใดแบบหนึ่ง
  "segmentId": 55012,                    // (ก) ช่วงงานจริง → server อ่าน flight, station, types, engine, airline, registration เอง
  "context": {                           // (ข) สมมติ (หน้า 4: เครื่อง · Station · วันเวลา)
    "stationCode": "BKK", "airlineCode": "XC",
    "aircraftTypeCodes": ["B737"], "engineCode": "CFM56-7B",
    "registration": "HS-XCD",             // ใช้หา "ประเทศจดทะเบียน" สำหรับด่าน 3
    "workType": "FULL_CRS"
  }
}
```
**Response**
```jsonc
{
  "message": "success",
  "responseData": {
    "results": [
      {
        "staffId": 77,
        "checkResult": {                  // CheckResult (00 §4)
          "outcome": "BLOCK",
          "ruleSetVersion": "BKK-2026.11-v3",
          "checkedAt": "2026-11-17T05:20:00Z",
          "items": [
            { "gate": 3, "ruleCode": "ORG_APPROVAL_OK", "severity": "INFO", "staffId": 77,
              "params": { "regulator": "CAAT", "approval": "Part-145", "stationCode": "BKK", "aircraftTypeCode": "B737", "qualificationId": 3001 },
              "source": "QA", "canOverrideWithReason": false },
            { "gate": 5, "ruleCode": "CUSTOMER_AUTH_OK", "severity": "INFO", "staffId": 77,
              "params": { "airlineCode": "XC", "aircraftTypeCode": "B737", "validTo": "2027-10-31", "qualificationId": 6101 },
              "source": "QA", "canOverrideWithReason": false },
            { "gate": 4, "ruleCode": "MANDATORY_TRAINING_EXPIRED", "severity": "BLOCK", "staffId": 77,
              "params": { "trainingCode": "HF_RECURRENT", "validTo": "2026-12-18", "qualificationId": 9001 },
              "source": "TRAINING", "canOverrideWithReason": false }
          ]
        },
        "evaluated": { "aircraftTypeCodes": ["B737"], "coveredTypeCodes": ["B737"] }   // หลายแบบต่อเที่ยว
      }
    ]
  }
}
```

**ruleCode ของด่าน 3–5** (`severity` ค่าเริ่มต้น · ค่าจริงมาจาก `Rule` ที่ QA เป็นเจ้าของ · ข้อความ frontend สร้างจาก code + params)

| gate | ruleCode | severity | ที่มา / map จาก monitoring-crs |
|---|---|---|---|
| 3 | `ORG_APPROVAL_TYPE_NOT_APPROVED` | BLOCK | แบบเครื่องไม่อยู่ใน approval ของสถานี |
| 3 | `ORG_APPROVAL_STATION_NOT_APPROVED` | BLOCK | |
| 3 | `ORG_APPROVAL_REGISTRY_NOT_COVERED` | BLOCK | ประเทศจดทะเบียน / หน่วยงานกำกับไม่ครอบคลุม (เช่น JCAB) |
| 4 | `STAFF_INACTIVE` | BLOCK | `STAFF_INACTIVE` |
| 4 | `LICENSE_CATEGORY_MISMATCH` | BLOCK | ตำแหน่ง B2 แต่ถือ B1 อย่างเดียว ฯลฯ |
| 4 | `LICENSE_EXPIRED` | BLOCK | |
| 4 | `TYPE_RATING_MISSING` / `TYPE_RATING_ENGINE_MISSING` | BLOCK | แบบเครื่องตรงแต่เครื่องยนต์ไม่ตรง แยก code |
| 4 | `COMPANY_AUTH_MISSING` / `COMPANY_AUTH_EXPIRED` / `COMPANY_AUTH_NOT_CRS` | BLOCK | `SAMS_AUTH_NOT_ISSUED` / `SAMS_AUTH_EXPIRED` / `SAMS_AUTH_NOT_CRS` |
| 4 | `COMPANY_AUTH_EXPIRY_MISSING` | WARN | `SAMS_AUTH_EXPIRY_MISSING` |
| 4 | `MANDATORY_TRAINING_EXPIRED` | BLOCK | HF, EWIS, FTS (CDCCL) … |
| 4 | `RECENCY_INSUFFICIENT` | WARN (`params.estimated=true`) · BLOCK เมื่อ `basis=MRO_SIGNOFF` ★ | |
| 4 | `MECH_BASIC_SKILL_MISSING` / `MECH_TRAINING_EXPIRED` | BLOCK | role MECH / CS_AS_MECH (Mech ตรวจเฉพาะทักษะพื้นฐาน + อบรมบังคับ) |
| 4 | `QUALIFICATION_PENDING_CONFIRMATION` | INFO | รายการที่ยังรอยืนยัน "ถือว่ายังไม่ผ่าน" แต่บอกให้รู้ว่ามีเรื่องรออยู่ |
| 4 | `QUALIFICATION_EXPIRING` | INFO | หมดภายใน `expiryWarningDays` |
| 5 | `CUSTOMER_AUTH_MISSING` / `_EXPIRED` / `_PENDING` / `_SUSPENDED` / `_NOT_APPROVED` | BLOCK | `CUSTOMER_AUTH_*` เดียวกัน |
| 5 | `CUSTOMER_AUTH_DATA_MISSING` | WARN (ต้องมีเหตุผล) | สายการบินไม่มีข้อมูล customer auth ใน QA เลย (ข้อกำหนด §5.3) · `AIRLINE_NOT_IN_SCOPE` |
| 4/5 | `PARTIAL_TYPE_COVERAGE` | WARN | ตารางบินระบุหลายแบบ ผ่านบางแบบ (ครบทุกแบบ = ผ่าน) |
| 4/5 | `*_OK` | INFO | หลักฐานว่าผ่าน (ใช้แสดง ①②③ "ผ่าน" ในหน้า 4) |

**กฎ**
- `outcome` = severity สูงสุดของ items (ตาม 00 §4) · คืนผลครบทุกด่านที่ขอ แม้ด่านแรกไม่ผ่าน (หน้า 4 ต้องแสดงครบ 3 ชั้น)
- `CS_AS_MECH` ตรวจเหมือน Mech · role `B1/B2` กับคน `position=MECH` → `COMPANY_AUTH_MISSING` (Mech ลงช่อง CS ไม่ได้)
- แหล่งข้อมูล = ค่าล่าสุดที่ซิงก์แล้ว · ถ้าแหล่งใดเกิน 24 ชม. เพิ่ม item `SOURCE_STALE` (INFO, `params.source`)
- ผลตรวจถูกบันทึกใน audit **เฉพาะเมื่อ** ถูกเรียกจาก write (assign ฯลฯ) ตาม 00 §3.3 · การเรียกตรงจากหน้าจอไม่บันทึก
**Error:** 400 `VALIDATION_FAILED` (ไม่มีทั้ง `segmentId` และ `context`, staffIds > 200) · 404 `NOT_FOUND` (segment) · 403 `FORBIDDEN`

---

### 4.13 Mech Staff (หน้า 17B, 18)

#### 4.13.1 `GET /roster/mech-staff-summary` (ขยาย)
**บทบาท:** PLN, QA, HR, TRN, EXE ทุกสถานี · SM◐, SL◐ · **Query ใหม่:** `stationCode`, `expiryWarningDays`
```jsonc
{
  "responseData": {
    "licenceHolders": 9, "rotateTransfer": 1, "noStation": 5,          // เดิม
    "total": 55,                 // MECH ทั้งหมด (headcount)
    "ready": 44,                 // อบรมบังคับ + ทักษะพื้นฐาน + บัตรผ่านครบ
    "inOjt": 6,                  // ต้องจัดคู่ mentor
    "expiring": 8,               // อบรม · บัตร · task auth ใน expiryWarningDays
    "withAmel": 9, "readyAsCs": 3,
    "tabCounts": { "skills": 55, "amel": 9, "dataIssues": 2 },
    "sources": [ "SourceStamp" ]
  }
}
```

#### 4.13.2 `POST /roster/mech-staff/skills` (ใหม่)
**วัตถุประสงค์:** ตาราง 17B (แบบ B ที่ตัดสินแล้ว): familiarization ต่อแบบเครื่อง + **ทักษะพื้นฐาน 1 คอลัมน์** (แสดงเฉพาะที่ขาด) + **อบรมบังคับ 1 คอลัมน์** (แสดงรายการที่หมดเร็วที่สุด) · ไม่แสดง task authorization รายบุคคลและบัตรผ่านสนามบินในตาราง (ตกลงกับ QA)
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐
```jsonc
// request
{ "stationCode": "BKK", "stationBasis": "ACTUAL", "q": "", "jobTitleCodes": [],
  "quickFilters": ["HAS_AMEL", "OJT", "EXPIRING"],        // ชิป "มี AMEL 9 · OJT 6 · ใกล้หมดอายุ 8"
  "familiarizationTypes": ["A320", "B737", "A350", "B787"],
  "expiryWarningDays": 90, "page": 1, "perPage": 50 }
// response
{
  "page": 1, "perPage": 50, "total": 55,
  "responseData": {
    "columns": { "familiarization": [ { "aircraftTypeCode": "A320", "capableCount": 31 }, { "aircraftTypeCode": "B737", "capableCount": 18 } ],
                 "basicSkills": { "completeCount": 47 }, "mandatoryTraining": { "completeCount": 46 }, "amel": { "count": 9 } },
    "rows": [
      { "staff": { "staffId": 149, "employeeNo": "0149", "shortName": "Jeerawatchr T.", "jobTitleCode": "LM004", "homeStationCode": "BKK", "...": "StaffRef" },
        "tags": [ { "code": "CS_AND_MECH" } ],                        // "CS + Mech", "ROTATED_FROM" {stationCode}, "NO_STATION", "OJT" {mentorShortName}
        "amel": { "subcategory": "B1.1", "family": "A320_FAMILY", "promotionStatus": "NEEDS_TRAINING" },
        "familiarization": { "A320": { "status": "VALID" }, "B737": { "status": "NONE" } },
        "basicSkills": { "status": "COMPLETE", "missing": [] },        // INCOMPLETE → missing: [{ "code": "WHEEL_BRAKE" }] · OJT → { "status": "OJT", "progress": { "done": 3, "total": 5 } }
        "mandatoryTraining": { "status": "EXPIRED", "earliest": { "trainingCode": "HF", "validTo": "2026-10-31" } }
      }
    ],
    "sources": [ "SourceStamp" ]
  }
}
```
**กฎ:** `capableCount` นับแบบ capability (คนเดียวนับได้หลายแบบ) · ทักษะพื้นฐาน = รายการ checklist ที่ Training กำหนด (★ §9 Q6 แหล่งข้อมูล) · Mech ทุกคนทำ Towing/Marshalling ได้ (ไม่มีคอลัมน์) · คอลัมน์ที่แสดงใช้ชุดคอลัมน์ `MECH_SKILLS` (§4.6)

#### 4.13.3 `GET /roster/mech-staff/shift-coverage` (ใหม่)
**วัตถุประสงค์:** แถบ "Mech ต่อกะ เทียบ manning · BKK · สัปดาห์นี้"
**บทบาท:** PLN ทุกสถานี · SM◐, SL◐ · **Query:** `stationCode`, `weekStart=2026-11-16`
```jsonc
{ "responseData": { "stationCode": "BKK", "weekStart": "2026-11-16",
  "shifts": [
    { "shiftCode": "D", "available": 9, "peakConcurrentDemand": 7, "status": "ENOUGH" },
    { "shiftCode": "N", "available": 6, "peakConcurrentDemand": 7, "status": "SHORT",
      "peakWindow": { "start": "20:00", "end": "23:00", "date": "2026-11-18" },
      "breakdown": [ { "workType": "TOWING", "mech": 2 }, { "workType": "FULL_CRS", "mech": 5 } ],
      "csAsMechPossible": true } ] } }
```
**กฎ:** demand = ผลรวม `WorkSegment.requirement.mech` ที่ทับกันสูงสุดในกะ (ตัวคำนวณเดียวกับ Manpower → สรุปรายชั่วโมงใน `05`) · available = Mech ที่มีกะนั้นในตาราง publish ล่าสุด (ค่าต่ำสุดของสัปดาห์)

#### 4.13.4 `GET /roster/mech-staff/cs-candidates` (ใหม่)
**วัตถุประสงค์:** หน้า 18 แผงขวา "พร้อมเลื่อนเป็น CS ตามจุดที่ขาด" + "สถานะของกลุ่มนี้"
**บทบาท:** PLN, QA ทุกสถานี · SM◐ · **Query:** `stationCode`, `date`
```jsonc
{ "responseData": {
    "gaps": [
      { "aircraftTypeCode": "A320neo", "engineCode": "PW1100G", "csComparison": { "actual": 2, "minimum": 3, "status": "SHORT" },
        "candidates": [ { "staffId": 182, "shortName": "Chakkrit K.", "promotionStatus": "READY_FOR_CS", "missing": ["COMPANY_AUTH"] },
                        { "staffId": 150, "shortName": "Harit S.", "promotionStatus": "READY_FOR_CS", "missing": ["COMPANY_AUTH"] } ] },
      { "aircraftTypeCode": "A320neo", "engineCode": "LEAP-1A", "csComparison": { "actual": 5, "minimum": 4, "status": "TIGHT" },
        "candidates": [ { "staffId": 149, "shortName": "Jeerawatchr T.", "promotionStatus": "NEEDS_TRAINING", "missing": ["HF_RECURRENT"] } ] }
    ],
    "statusCounts": { "READY_FOR_CS": 3, "NEEDS_TRAINING": 1, "PENDING_QA_ASSESSMENT": 1, "NO_TYPE_RATING": 3, "CAT_A": 1 } } }
```
**กฎ:** gap มาจาก `comparison` ของ §4.2 (`TIGHT`/`SHORT`) · ปุ่ม "ส่งรายชื่อให้ QA พิจารณา" = #29 `topic: "PROPOSE_COMPANY_AUTH"` (ไม่ออก authorization เอง)

---

### 4.14 ติดตามคุณสมบัติ (หน้า 35, 35a, 35b, 35c)

ทุก search ของกลุ่มนี้รับ filter ร่วม: `{ "stationCode": "", "positions": ["CS", "MECH"], "page": 1, "perPage": 50 }` · ทุกแถวมี `noticeState` จาก #30 (`{ lastNoticeId, lastNotifiedAt, ownerRole }` หรือ null) เพื่อแสดง "แจ้งแล้ว / แจ้งซ้ำ"
**บทบาท (ทุกแท็บ):** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐ · ปุ่มแจ้งเจ้าของ: PLN, SM◐, SL◐ เท่านั้น (เจ้าของข้อมูลเองไม่ต้องแจ้งตัวเอง)

#### 4.14.1 `POST /roster/qualification-tracking/summary`
```jsonc
// request: filter ร่วม (ไม่มี paging) + "expiryWarningDays": 90
// responseData
{
  "tabs": { "expiring": 8, "recency": 5, "trainingPlan": 9, "pending": 7 },        // badge ของแท็บและ sidebar "ติดตามคุณสมบัติ 4"(= จำนวนแท็บที่มีงาน) ★
  "expiringCards": { "expired": 2, "expiredNotRenewed": 2, "within30": 2, "within30AffectingRoster": 1, "within31to90": 4, "within31to90Registered": 1,
                     "shiftsAfterExpiry": 6 },        // "กะที่จัดไว้หลังวันหมด 6 กะ · ระบบงดใช้สิทธิ์นั้นแล้ว"
  "recencyCards": { "nearLapse": 5, "horizonMonths": 3, "lapsed": 0, "riskiestType": { "aircraftTypeCode": "B787" }, "boosted": 3, "basis": "ROSTER_ASSIGNMENTS", "mroConnected": false },
  "trainingCards": { "sessions": 9, "fromDate": "2027-01-01", "toDate": "2027-06-30", "staffDaysOut": 214, "clashes": 2, "notRegistered": 3 },
  "pendingCards": { "total": 7, "over14Days": 2, "fromExcel": 5, "fromLms": 2 },
  "registry": { "pendingQaConfirmation": 7, "import": { "imported": 612, "total": 640 } },   // หัวหน้า 4
  "sources": [ "SourceStamp" ]
}
```

#### 4.14.2 `POST /roster/qualification-tracking/expiring/search` (35)
**Request เพิ่ม:** `"buckets": ["EXPIRED", "WITHIN_30", "WITHIN_31_90"]`, `"kinds": ["CUSTOMER_AUTH", "COMPANY_AUTH", "TRAINING", "AIRSIDE_PASS", "LICENSE"]`
```jsonc
// responseData[] (เรียง bucket แล้ววันหมด)
[
  { "bucket": "WITHIN_30",
    "staff": { "staffId": 77, "shortName": "ธนากร ส.", "currentStationCode": "BKK" },
    "qualification": { "id": 9001, "kind": "TRAINING", "trainingCode": "HF_RECURRENT", "validTo": "2026-12-18", "status": "EXPIRING", "source": "TRAINING", "sourceRef": "LMS-88121", "syncedAt": "..." },
    "ownerRoles": ["TRAINING"],                      // "QA · ABL" → ["QA"], "customerOwner": "ABL"
    "renewal": { "status": "NOT_REGISTERED" },       // NOT_REGISTERED | REGISTERED {sessionDate} | SUBMITTED | NOT_RENEWING | PENDING_ASSESSMENT
    "rosterImpact": {                                 // "ผลต่อตาราง"
      "code": "SHIFTS_AFTER_EXPIRY",                  // NONE | SHIFTS_AFTER_EXPIRY | NOT_COUNTED_FOR_CUSTOMER | CUSTOMER_BELOW_MINIMUM | TYPE_TIGHT
      "params": { "shifts": 6, "role": "B1", "aircraftTypeCode": "B737", "firstDate": "2026-12-18" },
      "usageSuspendedFrom": "2026-12-18"              // ระบบงดใช้สิทธิ์อัตโนมัติ (ด่าน 4/5 จะ BLOCK หลังวันนี้)
    },
    "suggestedNotice": { "ownerRole": "TRAINING", "topic": "REQUEST_TRAINING_ENROLMENT" },   // null เมื่อไม่ต้องทำอะไร ("—")
    "noticeState": null }
]
```
**กฎ:** `rosterImpact` คำนวณจาก RosterEntry/Assignment ที่ publish หรือ assign แล้วหลัง `validTo` และจาก §4.2/§4.10.1 (สถานี/ลูกค้าต่ำกว่าขั้นต่ำ) · roster ไม่แก้วันหมดอายุ

#### 4.14.3 `POST /roster/qualification-tracking/recency/search` (35a)
```jsonc
// responseData[]
[
  { "staff": { "staffId": 310, "shortName": "ปิยะพงษ์ ม.", "currentStationCode": "BKK" },
    "aircraftTypeCode": "B787", "engineCode": null,
    "lastWorkedMonth": "2026-06", "monthsWorked": 6, "windowMonths": 24, "thresholdMonths": 6,
    "status": "NEAR_LAPSE",                     // NEAR_LAPSE | WATCH | LAPSED | OK
    "lapseMonth": "2027-01",                    // เดือนที่จะต่ำกว่าเกณฑ์ถ้าไม่ได้ลงงาน
    "basis": "ROSTER_ASSIGNMENTS", "estimated": true, "historyStartsAt": "2026-03-01",
    "suggestion": { "code": "ASSIGN_TYPE_WITHIN_DAYS", "params": { "days": 30, "minShifts": 1 } },   // หรือ ROTATE_TO_STATION {stationCode, shifts}, NONE
    "boost": { "boostId": 31, "until": "2027-01-31" },     // "ส่ง auto-roster แล้ว"
    "noticeState": null }
]
```
**กฎ (ประมาณ recency)** ★ §9 Q4
- ยังไม่เชื่อม MRO → นับ "เดือนที่ทำงานจริงบนแบบเครื่อง" = เดือนที่มี `Assignment` ระดับ `ACTUAL` (หรือ `CONFIRMED` ถ้ายังไม่มี ACTUAL) role B1/B2 บน type นั้น ภายใน `windowMonths` ย้อนหลัง
- เกณฑ์ (`thresholdMonths`, `windowMonths`, `horizonMonths`) อ่านจากสมมติฐาน "เกณฑ์แจ้งเตือน" (`05`) ที่ QA กำหนด
- ก่อน go-live ไม่มีข้อมูล → `historyStartsAt` และ `status` ไม่เกิน `WATCH` จนกว่าจะมีข้อมูลครบ window หรือมี seed จาก Excel ของ QA
- เมื่อเชื่อม MRO: `basis: "MRO_SIGNOFF"`, `estimated: false` และ `Qualification(kind=RECENCY, source=MRO)` แทน `PLATFORM`

#### 4.14.4 `POST /roster/qualification-tracking/training-plan/search` (35b)
**Request เพิ่ม:** `"from": "2027-01-01", "to": "2027-06-30"`
```jsonc
// responseData[]
[
  { "session": { "sessionId": "LMS-S-2291", "courseCode": "HF_RECURRENT", "courseKind": "RECURRENT",   // RECURRENT | TYPE | CUSTOMER
                 "startDate": "2026-12-28", "endDate": "2026-12-29", "stationCode": "BKK",
                 "source": "TRAINING", "syncedAt": "..." },
    "attendees": [ { "staffId": 77, "shortName": "ธนากร ส.", "bookingStatus": "CONFIRMED" } ], "attendeeCount": 4,
    "staffDaysOut": 8,
    "clash": { "code": "LEAVE_BLACKOUT", "params": { "name": "New Year", "from": "2026-12-28", "to": "2027-01-03" } },  // PEAK_PERIOD | LEAVE_BLACKOUT | STATION_SHORTAGE | null
    "suggestion": { "code": "MOVE_TO_SESSION", "params": { "sessionId": "LMS-S-2301", "startDate": "2027-01-06" } },    // หรือ AUTH_LEAD_TIME {days:14}, REGISTER_BY {month:"2027-07"}
    "noticeState": null }
]
// + responseData ระดับบน (เมื่อขอ "includeUnregistered": true)
// "unregistered": [ { "staffId": 60, "qualificationId": 9301, "validTo": "2027-02-02", "nextSessionStart": "2027-03-10" } ]
```
**กฎ:** Training เป็นเจ้าของตารางหลักสูตร · roster **ตรวจชน** กับ (ก) ช่วงห้ามลา/วันหยุด (`06` หน้า Holidays) (ข) ช่วงพีคจากสมมติฐาน (`05`) (ค) วันที่สถานีขาดคนตาม §4.2/`05` · คนไปอบรมหักจากกำลังคนตามช่วงวันที่จริง (ข้อมูลเดียวกับ `RosterEntry.trainingBlocks`) · การ**จอง**อบรมอยู่ใน `02` (planner จองได้: รอยืนยัน → ยืนยันแล้ว) · ปุ่ม "ขอเลื่อนรอบ" = #29 `topic: "TRAINING_SESSION_CLASH"`

#### 4.14.5 `POST /roster/qualification-tracking/pending/search` (35c)
```jsonc
// responseData[]
[
  { "pendingId": 411,                                   // = DataIssue.id หรือ Qualification.id (status PENDING) · ★ ใช้ id ชุดเดียวกับหน้า "สถานะเชื่อมต่อข้อมูล" (06)
    "refType": "DATA_ISSUE",                            // DATA_ISSUE | QUALIFICATION
    "staff": { "staffId": 77, "shortName": "ธนากร ส.", "currentStationCode": "BKK" },   // null ได้ ("0010 · ไม่มีชื่อ") → ส่ง employeeNo
    "item": { "kind": "AIRSIDE_PASS", "stationCode": "BKK" },
    "origin": "EXCEL_IMPORT",                           // EXCEL_IMPORT | LMS | QA
    "ownerRole": "HR", "waitingDays": 21, "since": "2026-11-26",
    "effectWhilePending": "USES_PREVIOUS_DATA",         // USES_PREVIOUS_DATA | VALID_UNTIL_EXPIRY | TREATED_AS_NOT_PASSED | COUNTED_AS_MECH | NOT_COUNTED | CANNOT_SCHEDULE
    "noticeState": { "lastNoticeId": 912, "lastNotifiedAt": "2026-12-01T02:00:00Z", "ownerRole": "HR" } }
]
```
**กฎ:** roster **ยืนยันแทนไม่ได้** · เมื่อเจ้าของยืนยันและซิงก์รอบถัดไป ระบบนับสิทธิ์ทันที และรายการหายจากแท็บ · `effectWhilePending` คือพฤติกรรมของตัวตรวจ §4.12 ระหว่างรอ

---

### 4.15 แจ้งเจ้าของข้อมูล

#### 4.15.1 `POST /roster/qualification-notices` (ใหม่)
**วัตถุประสงค์:** ปุ่มเดียวที่ roster ทำได้กับข้อมูลคุณสมบัติ: "แจ้ง QA", "แจ้ง Training", "เตือน HR", "แจ้ง Training ให้ลงอบรม HF" (14b), "ส่งรายชื่อให้ QA พิจารณา" (18), "เสนอ QA ออก authorization" (13B), "ขอเลื่อนรอบอบรม" (35b)
**บทบาท:** PLN ทุกสถานี · SM◐, SL◐ (ตามสถานีของคนในรายการ) · อื่น 403

**Request**
```jsonc
{
  "ownerRole": "TRAINING",                  // QA | TRAINING | HR
  "topic": "REQUEST_TRAINING_ENROLMENT",    // EXPIRING | EXPIRED_NOT_RENEWED | REQUEST_TRAINING_ENROLMENT | PENDING_CONFIRMATION
                                            // | PROPOSE_COMPANY_AUTH | TRAINING_SESSION_CLASH | DATA_MISMATCH | REQUEST_ADD_OR_RENEW
  "targets": [                              // 1–50 รายการ
    { "refType": "QUALIFICATION", "refId": 9001, "staffId": 77 },
    { "refType": "DATA_ISSUE", "refId": 411, "staffId": 77 },
    { "refType": "TRAINING_SESSION", "refId": "LMS-S-2291" },
    { "refType": "STAFF", "staffId": 182, "params": { "aircraftTypeCode": "A320neo", "engineCode": "PW1100G" } }   // เสนอ company auth
  ],
  "message": "Please enroll in HF recurrent before 18 Dec · 6 B737 CRS shifts affected",   // ข้อความอิสระ (optional)
  "attachImpact": true,                     // แนบผลกระทบต่อตาราง (rosterImpact) ให้เจ้าของเห็น
  "force": false                            // "แจ้งซ้ำ" ภายในช่วงกันซ้ำ
}
```
**Response**
```jsonc
{
  "message": "success",
  "responseData": {
    "noticeId": 913, "status": "SENT",            // SENT | ALREADY_NOTIFIED
    "alreadyNotifiedAt": null,                    // มีค่าเมื่อ ALREADY_NOTIFIED (ไม่ส่งซ้ำ)
    "recipients": { "ownerRole": "TRAINING", "channel": ["EMAIL", "WEB"], "count": 2 },   // ไม่เปิดเผยชื่อผู้รับ
    "notificationIds": [70211, 70212],            // Notification (00 §7.8)
    "dataIssueIds": [411]                         // DataIssue ที่เปลี่ยนเป็น NOTIFIED / สร้างใหม่
  }
}
```
**กฎ**
- ไม่เปลี่ยน `Qualification` ใด ๆ · สร้าง `Notification` ถึงกล่องของเจ้าของ (กลุ่มบทบาท `ownerRole` ของ**สถานีหรือส่วนกลาง** ตามที่ตั้งใน `06` หน้า 36) และสร้าง/อัปเดต `DataIssue` (status `NOTIFIED`)
- กันซ้ำ: target + topic เดียวกันภายใน 24 ชม. → `ALREADY_NOTIFIED` (HTTP 200) เว้นแต่ `force: true`
- `topic` ต้องเข้ากับ `ownerRole` (`PROPOSE_COMPANY_AUTH` → QA เท่านั้น ฯลฯ) ไม่งั้น 400 `VALIDATION_FAILED`
- รองรับ `"dryRun": true` เพื่อแสดงตัวอย่างข้อความและผู้รับก่อนกดส่ง
**Audit:** `action: "NOTIFY_OWNER"`, `entity: "Qualification"|"DataIssue"|"Staff"`, `after: { topic, ownerRole, targets }`
**Error:** 403 `FORBIDDEN` · 404 `NOT_FOUND` (ref) · 400 `VALIDATION_FAILED`

#### 4.15.2 `POST /roster/qualification-notices/search` (ใหม่)
**วัตถุประสงค์:** สถานะการแจ้ง (แสดงในแถว, ใน 14b, และสำหรับ QA/TRN/HR ดูว่ามีอะไรถูกขอ)
**บทบาท:** PLN, QA, HR, TRN ทุกสถานี · SM◐, SL◐
```jsonc
// request
{ "staffId": 77, "refType": null, "refId": null, "ownerRole": null, "status": ["SENT", "ACKNOWLEDGED"], "page": 1, "perPage": 20 }
// responseData[]
[ { "noticeId": 913, "topic": "REQUEST_TRAINING_ENROLMENT", "ownerRole": "TRAINING", "targets": [ "..." ],
    "sentAt": "2026-12-15T01:10:00Z", "sentBy": { "staffId": 12, "role": "PLANNER" },
    "status": "SENT", "acknowledgedAt": null, "resolvedBySyncAt": null } ]   // RESOLVED เมื่อซิงก์พบว่าเจ้าของแก้แล้ว
```

### 4.16 Recency boost (roster เป็นเจ้าของ)

#### `POST /roster/recency-boosts` · `DELETE /roster/recency-boosts/{boostId}` (ใหม่)
**วัตถุประสงค์:** "ส่งให้ auto-roster · เพิ่มน้ำหนักให้ได้ลงงาน" (35a) · เป็นข้อมูลของ `PLATFORM` ใช้เป็น input ของ soft rule "รักษา recency" ใน auto-roster (`02`)
**บทบาท:** PLN ทุกสถานี · SM◐ (สมมติฐาน)
```jsonc
// POST body
{ "staffId": 310, "aircraftTypeCode": "B787", "engineCode": null, "until": "2027-01-31",
  "reason": { "code": "RECENCY", "text": "6/24 months" } }
// responseData
{ "boostId": 31, "staffId": 310, "aircraftTypeCode": "B787", "until": "2027-01-31", "source": "PLATFORM", "rowVersion": 1 }
```
**กฎ:** 1 คน × 1 type มี boost ที่ active ได้ 1 รายการ (ซ้ำ → 409 `VERSION_CONFLICT` พร้อมรายการเดิม) · ระบบสร้างอัตโนมัติได้เมื่อ `status=NEAR_LAPSE` ถ้าเปิดค่าในตั้งค่า auto-roster (`02`) · boost ไม่ใช่กฎ hard: auto-roster ยังตรวจทุกด่าน
**Audit:** create/delete ตามปกติ

---

## 5. PDPA: การปิดบังข้อมูลตามบทบาทและการบันทึกการเปิดดู

### 5.1 ระดับการเห็นต่อกลุ่ม field

| กลุ่ม field | ตัวอย่าง | PLN | SM◐ | SL◐ | QA | HR | TRN | COM | EXE | TEC (ตัวเอง) |
|---|---|---|---|---|---|---|---|---|---|---|
| ชื่อเต็ม (`nameTh`, `nameEn`) | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ชื่อย่อ | ชื่อย่อ | ✓ |
| รหัสพนักงาน, ตำแหน่ง, สถานี | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| เลขใบอนุญาต / company auth (🔒) | AMEL, EASA, FAA, SAMS No. | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ |
| type rating / customer auth (ไม่มีเลข) | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | จำนวนเท่านั้น | จำนวนเท่านั้น | ✓ |
| ชั่วโมง, OT, ความเป็นธรรม, วันลาคงเหลือ | §4.9b | ✓ | ✓ | — | — | ✓ | — | — | — | ✓ |
| เหตุผลการลา, ข้อยกเว้นรายคน | | ✓ | ✓ | — | — | ✓ | — | — | — | ✓ |

ที่มา: หน้า 32d (บทบาท & สิทธิ์) "ดูคุณสมบัติและสิทธิ์" / "เลขใบอนุญาต / company authorization" · ★ ตารางทั้งหมดรอ IT/HR/QA ยืนยัน (§9 Q8)

### 5.2 วิธีปิดบังใน response
- field ที่ไม่มีสิทธิ์ส่งเป็น `null` และชื่อ field อยู่ใน `maskedFields` (หรือ `maskedColumns` ใน §4.5) · frontend แสดง 🔒 ไม่ใช่ "—" (เพื่อไม่ให้ผู้ใช้เข้าใจว่า "ไม่มี")
- `displayName` = ชื่อเต็มหรือ `shortName` ตามสิทธิ์ · `shortName` ส่งเสมอ
- export ใช้กฎเดียวกับหน้าจอ · พอร์ทัลลูกค้า (ถ้ามีในอนาคต) ไม่เห็นชื่อช่าง
- ค้นหาไม่ค้นใน field ที่ผู้ใช้ไม่มีสิทธิ์เห็น (§4.5)

### 5.3 Audit การเปิดดู
| endpoint | action | ระดับ |
|---|---|---|
| #10 profile, #11 qualifications, #13 hours | `VIEW_PERSONAL` | ต่อคน ต่อ request |
| #4, #5, #6 (มีคอลัมน์ล็อก), #16 | `VIEW_PERSONAL_LIST` | ต่อ request (ไม่แตกรายคน) พร้อม `staffCount` และ filter |
| #3, #18 | `EXPORT` | ต่อไฟล์ พร้อมรายการ `staffIds` |
| #29 | `NOTIFY_OWNER` | ต่อการส่ง |

`AuditLog` (00 §7.8): `{ actorId, actorRole, stationCode, entity: "Staff", entityId, action, after: { screen, tab, fields } }` · ★ ผู้ใช้ดูข้อมูลตัวเองไม่บันทึก (§9 Q9)

---

## 6. Error codes ที่ใช้ในไฟล์นี้

| HTTP | errorCode | เมื่อ |
|---|---|---|
| 400 | `VALIDATION_FAILED` | `stationBasis`/`columns`/`topic` ไม่ถูกต้อง, `staffIds` > 200, ไม่มี `segmentId` และ `context` |
| 403 | `FORBIDDEN` | บทบาท × สถานีไม่พอ (SM/SL ดูคนต่างสถานี, TEC ดูคนอื่น, COM ขอรายชื่อ) |
| 404 | `NOT_FOUND` | staff / segment / airline / notice ไม่พบ |
| 409 | `READ_ONLY_SOURCE` | **ทุกความพยายามเขียน Qualification / Staff** (roster ไม่เป็นเจ้าของ) · `responseData` บอก `source`, `ownerRole`, `noticeEndpoint` |
| 409 | `VERSION_CONFLICT` | column-set `rowVersion` ไม่ตรง · boost ซ้ำ |
| 503 | `UPSTREAM_UNAVAILABLE` | QA / Human OS / Training ใช้ไม่ได้และไม่มี cache · ถ้ามี cache ให้คืน 200 + `SourceStamp.isStale = true` แทน |

`RULE_BLOCKED` / `OVERRIDE_REASON_REQUIRED` ไม่เกิดในไฟล์นี้ (#19 คืนผลตรวจใน 200 เสมอ · การบันทึกที่ติดกฎอยู่ใน `01`)

---

## 7. การคำนวณที่ต้องตรงกันทุกหน้า (สำหรับ backend)

| ตัวเลข | นิยาม | ใช้ที่ |
|---|---|---|
| headcount CS | `position=CS` นับครั้งเดียว ตาม `stationBasis` | #1, การ์ด Manpower (`05`) |
| `b1`, `b2`, `both`, `unique` | §4.2 กฎ 1 · `unique = b1 + b2 − both` | #2, #4 (`b1Count/b2Count`), Manpower (`05`) |
| `fullyQualified` | ด่าน 4 ผ่านอย่างน้อย 1 type ณ `date` | #1 |
| `comparison` | §4.2 กฎ 3 (`tightMargin`) | #2, #15, #17, #23 |
| expiring | `validTo` ภายใน `expiryWarningDays` (สมมติฐาน `05`) | ทุกหน้า |
| recency (ประมาณ) | §4.14.3 | #11, #19, #26 |

ทุกตัวเลขบนหน้าควรมีปุ่ม ⓘ ลิงก์ไปหน้า "คำศัพท์และวิธีนับ" (37 · `06`)

---

## 8. ข้อขัดแย้งกับข้อตกลง (00) และการตัดสินใจ

| # | เรื่อง | ข้อตกลง 00 | ของเดิม/ต้นแบบ | ตัดสินใจในไฟล์นี้ |
|---|---|---|---|---|
| C1 | paging ของ endpoint เดิม | `page`, `perPage`, `total` ระดับบน | `pageSize` + `responseData.pagination{}` | endpoint เดิม 4 ตัว (#4, #5, #16 และ #2 ไม่มี paging) **คงรูปแบบเดิม** เพื่อไม่ทำหน้าเดิมพัง · endpoint ใหม่ใช้แบบ 00 · ★ เสนอให้ backend รับ `perPage` เป็น alias ของ `pageSize` |
| C2 | `message` | `"success"` | ของเดิมบาง endpoint ส่ง `"Success"` | frontend เทียบแบบไม่สนตัวพิมพ์ (ของเดิม) · endpoint ใหม่ส่ง `"success"` |
| C3 | ชื่อ filter สถานี | `stationCode` | `station` | endpoint เดิมรับทั้ง `station` และ `stationCode` |
| C4 | ข้อความแปลใน response | API ส่งรหัสเท่านั้น | `engine-summary.statusLabel`, `fixedColumns[].label` | คงไว้เพื่อหน้าเดิม · หน้าใหม่ไม่ใช้ field ที่เป็นข้อความ |
| C5 | ค่า status แบบ string `"true"/"false"/"pending"` | enum | `aircraft-licence` | เพิ่ม `statusCode` ขนานกัน (§4.10.2) |
| C6 | Method ของ engine-summary | — | doc: `GET`, โค้ด: `POST` | ยึด `POST` ตามโค้ดที่ใช้อยู่ · ต้องแก้ `documents/api-spec/roster-engine-summary.md` |
| C7 | ต้นแบบหน้า 4 มีปุ่ม "+ เพิ่ม / ต่ออายุ" | roster อ่านอย่างเดียว (§3.4) | ต้นแบบ | ไม่ทำ → แจ้งเจ้าของ (#29) + ลิงก์ระบบเจ้าของ (§4.11) |
| C8 | Export response | 00 ไม่ได้กำหนด | — | ไฟล์ stream + `Content-Disposition` · error เป็น envelope · ★ เสนอให้เพิ่มใน 00 |
| C9 | ลำดับด่าน | ข้อกำหนด §5.3: 3 = ① องค์กร, 4 = ③ บุคคล, 5 = ② ลูกค้า | เลขวงกลม ①②③ ในหน้า 4/14b ต่างจากเลขด่าน | API ใช้ `gate` 3/4/5 ตามข้อกำหนด และ `layer` (`ORG_APPROVAL`/`PERSON`/`CUSTOMER`) · หน้าจอแสดง ①②③ จาก `layer` |

---

## 9. Open questions (★ = ต้องได้คำตอบก่อนพัฒนาเฟสแรก)

| # | ★ | ถึง | คำถาม |
|---|---|---|---|
| Q1 | ★ | QA | QA มีข้อมูล **B1 / B2 รายคนต่อแบบเครื่อง×เครื่องยนต์** หรือไม่ (ข้อกำหนด §12) · ถ้ามีแค่ category ระดับใบอนุญาต การนับ `b1/b2/both` ต่อแบบจะไม่ถูก · ตอนนี้ `AmelQualification` ไม่มี `category` |
| Q2 | ★ | Planning / QA | "ขั้นต่ำ" ต่อแบบเครื่องต่อสถานีมาจากไหน: max ของ manning standard ต่อช่วงงาน, ค่าที่ Planner ตั้งในสมมติฐาน (`05`), หรือสัญญาลูกค้า · `combined` (B1 + B2 พร้อมกัน) คิดอย่างไร · "ทุกสถานี" = ผลรวมหรือไม่ |
| Q3 | ★ | QA | `b1/b2` ใน 13B ควรนับ "ผ่านด่าน 4 ครบ" (รวม company auth + อบรม) หรือแค่ "มี type rating" · ต้นแบบเรียก "จำนวนคนที่ทำแบบเครื่องนี้ได้" จึงเสนอแบบแรก |
| Q4 | ★ | QA | เกณฑ์ recency (6 เดือนใน 24 เดือน?) · ระหว่างยังไม่เชื่อม MRO ให้ recency ที่ประมาณจาก assign เป็น WARN (เสนอ) หรือ BLOCK · มี Excel ประวัติย้อนหลังให้ seed หรือไม่ · ★ MRO มี API sign-off เมื่อไร |
| Q5 | | ทีม frontend/backend | เปลี่ยนนิยาม `validCs` เดิมเป็น `fullyQualified` ได้ไหม หรือเพิ่ม field ใหม่อย่างเดียว |
| Q6 | ★ | Training / QA | ทักษะพื้นฐานของ Mech และ familiarization ต่อแบบเครื่องบันทึกรายคนที่ไหน มีอายุหรือไม่ (คำถาม Mech ข้อ 4–5) · บัตรผ่านเขตการบิน/ใบขับขี่เขตการบินเก็บที่ไหน (ข้อ 6) |
| Q7 | | HR | รหัสตำแหน่ง LM004/LM005/LM006 และ ACS/SE/MM/ACI · ชื่อเต็มมาจาก Human OS หรือ master SAMS |
| Q8 | ★ | IT / HR / QA (PDPA) | ยืนยันตาราง §5.1 โดยเฉพาะ EXE เห็นชื่อย่อ, SL เห็นเลขใบอนุญาต, ใครเห็นชั่วโมง/OT ของคนอื่น |
| Q9 | | IT (PDPA) | การดูข้อมูลของตัวเองต้องบันทึก audit หรือไม่ · ระยะเก็บ audit การเปิดดู |
| Q10 | | QA / ฝ่ายกฎหมาย | ส่งออกรายชื่อให้ลูกค้าใส่ชื่อเต็มและเลขใบอนุญาตได้หรือไม่ (ลูกค้าเป็นผู้ออกสิทธิ์) |
| Q11 | ★ | QA / IT | roster backend อ่านข้อมูล QA (ตาราง authorization ใน SAMS เดียวกัน) ตรง หรือผ่านการซิงก์ · `syncedAt` ของ QA หมายถึงอะไรเมื่ออยู่ระบบเดียวกัน (เสนอ = `updatedAt` ล่าสุดของ record) |
| Q12 | | QA / Training / HR | ผู้รับ "แจ้งเจ้าของข้อมูล" คือใคร (กล่องกลางของฝ่าย หรือคนในสถานี) · ต้องมีสถานะ "รับทราบ" จากเจ้าของหรือไม่ |
| Q13 | | Commercial | ขั้นต่ำต่อสายการบิน (การ์ดหน้า 15) และวันสิ้นสุดสัญญามาจากทะเบียนสัญญาหรือไม่ |
| Q14 | | Training | API ตารางรอบอบรม (LMS) มี session id, ผู้ลงทะเบียน, สถานี หรือไม่ · `/staffs/{id}/trainings/dashboard` เป็นข้อมูล LMS จริงหรือไม่ |
| Q15 | | ผู้ใช้ / PO | หน้า `aircraft-type-summary` เดิมยังต้องมีแยก หรือรวมเข้าแท็บภาพรวม 13B (ใช้ endpoint เดียวกันแล้ว) |
| Q16 | | Planning | badge "ติดตามคุณสมบัติ 4" ใน sidebar หมายถึงจำนวนอะไร (จำนวนแท็บที่มีงาน, หรือรายการที่ต้องทำของผู้ใช้) |

---

## 10. ส่วนที่หน้าเว็บใช้ต่างจากสเปก (ขั้น 5)

backend ควรทำตามตารางนี้ หรือแจ้งให้แก้หน้าเว็บ

| เรื่อง | ที่หน้าเว็บใช้ |
|---|---|
| Export (C8) | คืนลิงก์ `{ fileUrl, fileName }` ไม่ใช่ stream |
| `cs-candidates` | แต่ละคนมี `noticeState` เพื่อแสดงว่าแจ้ง QA แล้วหรือยัง |
| แผนอบรม (training plan) | `responseData` = `{ items, unregistered }` |
| แจ้งเจ้าของข้อมูล `dryRun` | ได้ status `PREVIEW` |
| alert `CRS_SUSPENDED` ในโปรไฟล์ | มี `trainingCode` และ `renewal` เพิ่ม |
| readiness ของการย้ายสถานี | ค่าที่ใช้แสดงอยู่ใน `params` |
| รายการรอยืนยัน (pending) | มี `refType` |
| `airlineDetail.followUps` | เป็น `null` ได้ เมื่อผู้ใช้ไม่มีสิทธิ์เห็นชื่อ |
| ประวัติคุณสมบัติ (history) | แต่ละแถวมี `item` |
