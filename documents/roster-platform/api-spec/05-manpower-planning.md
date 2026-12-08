# Roster Platform API · 05 Manpower Planning

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** `00-conventions-and-data-model.md` (envelope, เวลา, สิทธิ์, CheckResult, `rowVersion`, รหัส error) · ข้อที่ต่างจากข้อตกลงเขียนเหตุผลไว้ในหัวข้อนั้น
**อ้างอิงข้อกำหนด:** ข้อกำหนดสำหรับนักพัฒนา v2 §4 (สิทธิ์), §5.1 (สถานะเที่ยวบิน), §8 (หลายประเทศ), §9 (Manpower Planning), §12 (วิธีนับ), §17 (ขอบเขตเฟส)

---

## 1. ขอบเขต

โมดูลนี้ตอบคำถาม "ต้องมีช่างกี่คน มีพอหรือไม่ และจะปิดช่องว่างอย่างไร" ระดับเดือน / ปี ไม่ใช่การจัดคนรายวัน (รายวันอยู่ใน `01` และ `02`)

| รวม | ไม่รวม |
|---|---|
| สรุปต้องมี / มีอยู่ ต่อสถานี × ตำแหน่ง (CS / Mech) | งบประมาณและค่าใช้จ่าย (§9: ไม่มีในระบบ · ส่งออก Excel ให้ HR / การเงินคิดเอง) |
| แนวโน้มเที่ยวบินเทียบกำลังคน | การแก้ตัวเลขใน Production Plan (ต้องแก้ในไฟล์แล้วนำเข้าใหม่) |
| นำเข้า Production Plan รายสัปดาห์ + เทียบระบบ AOG | การแก้ข้อมูลพนักงาน / สถานีสังกัดใน Human OS (อ่านอย่างเดียว · §3.4) |
| สถานการณ์ what-if (≤ 4 ทางเลือก) + บันทึกการตัดสินใจ + เงื่อนไขทบทวน | การสร้างรหัสกะ / shift pattern (หน้าตั้งค่า · `06`) |
| แผนกำลังคนทุกสถานีรายเดือน และสถานีเดียวหลายปี (2027–2029) | Manning standard (อ่านจาก `01` / `06`) |
| รายการแผน: รับคน · type course · rotate · ย้ายถาวร + หมายเหตุระบุชื่อ | |
| ขั้นตอนย้ายถาวร Planner → LM Manager + HR → คำสั่ง HR (ล็อก) | |
| สมมติฐาน 6 กลุ่ม (มีเจ้าของ มีวันที่มีผล มีเวอร์ชัน) | |
| ส่งออก Excel | |

> **เฟส:** §17 จัด "Manpower Planning เต็ม" ไว้ **ภายหลัง** เฟสแรก ★ ต้องตกลงว่าเฟสแรกทำส่วนไหน (เสนอ: สรุป + สมมติฐาน + นำเข้า Production Plan ก่อน · what-if และขั้นตอนย้ายถาวรทีหลัง)

### 1.1 หน้าจอที่เกี่ยวข้อง
| รหัส | หน้าจอ | หัวข้อในไฟล์นี้ |
|---|---|---|
| 21 | สรุป (ต้องมี vs มีอยู่ · CS / Mech · ทุกสถานี) | §5 |
| 21a | สถานการณ์ what-if (4 ทางเลือก · กะสองช่วง · บันทึกการตัดสินใจ) | §8 |
| 21b | แนวโน้ม (เที่ยวบินเทียบ CS / Mech) | §6 |
| 21c | นำเข้า Production Plan | §7 |
| 22B | แผนกำลังคนทุกสถานีรายเดือน + หมายเหตุระบุชื่อ + ย้ายถาวร | §9 |
| 22 | แผนสถานีเดียว (เลือกปี / หลายปี) | §9 |
| 23-1 … 23-6 | สมมติฐาน 6 กลุ่ม | §11 |

---

## 2. สรุป endpoint

บทบาทย่อ: **PL** Planner · **SM** Station Manager (◐ = เฉพาะสถานีตัวเอง) · **HR** · **TR** Training · **QA** · **CO** Commercial · **EX** Executive · **LMM** LM Manager (ดู ★ Q1)

| # | Method | Path | Purpose | Screens | Roles |
|---|---|---|---|---|---|
| **แผนและการคำนวณ** |||||
| 1 | POST | `/roster/manpower-plans/search` | รายการแผนตามปี / เวอร์ชัน / สถานะ | 21, 22, 22B, 23 | PL, SM◐, HR, TR, QA, CO, EX, LMM ดู |
| 2 | GET | `/roster/manpower-plans/{planId}` | หัวแผน: เวอร์ชัน สถานะ input ที่ใช้ ความสดของการคำนวณ | ทุกหน้า | เหมือน #1 |
| 3 | POST | `/roster/manpower-plans` | สร้างแผนร่างใหม่ (ปีใหม่ / คัดลอกจากเวอร์ชันก่อน) | 22, 22B | PL |
| 4 | POST | `/roster/manpower-plans/{planId}/submit` | ส่งแผนขออนุมัติ | 22, 22B | PL |
| 5 | POST | `/roster/manpower-plans/{planId}/approve` · `/reject` | อนุมัติ / ไม่อนุมัติแผน | 22, 22B | LMM (★ Q2) |
| 6 | POST | `/roster/manpower-plans/{planId}/recalculate` | คำนวณแผนใหม่ (async) | 22, 22B, 23 | PL |
| 7 | GET | `/roster/manpower-jobs/{jobId}` | สถานะงาน async | ทุกหน้า | ผู้สร้างงาน + PL |
| **สรุป (21)** |||||
| 8 | GET | `/roster/manpower-plans/{planId}/summary` | ต้องมี / มีอยู่ / ส่วนต่าง CS / Mech + ที่มาของตัวเลข + 12 เดือน + ทุกสถานี | 21 | ทุกบทบาทที่ดูได้ · SM◐ |
| 9 | GET | `/roster/manpower-plans/{planId}/hourly-demand` | ความต้องการพร้อมกันรายชั่วโมงเทียบคนในกะ | 21 | เหมือน #8 |
| 10 | GET | `/roster/manpower-plans/{planId}/gap-actions` | แนวทางปิดช่องว่างที่ระบบเสนอ | 21 | เหมือน #8 |
| **แนวโน้ม (21b)** |||||
| 11 | GET | `/roster/manpower-trend` | เที่ยวบิน vs CS / Mech รายเดือน + % เปลี่ยน + สรุปอัตโนมัติ | 21b | PL, SM◐, CO, EX, HR |
| 12 | GET | `/roster/manpower-trend/customers` | ลูกค้าที่ทำให้ตัวเลขเปลี่ยน (ทั้งช่วง หรือเดือนเดียว) | 21b | เหมือน #11 |
| **Production Plan (21c)** |||||
| 13 | GET | `/roster/production-plans/template` | ดาวน์โหลดแม่แบบไฟล์ | 21c | PL, CO |
| 14 | POST | `/roster/production-plans/imports` | อัปโหลดไฟล์ → เริ่มตรวจ (async) | 21c | PL |
| 15 | GET | `/roster/production-plans/imports/{importId}` | ผลตรวจรูปแบบ + สิ่งที่เปลี่ยน + เทียบ AOG | 21c | PL |
| 16 | POST | `/roster/production-plans/imports/{importId}/rows/search` | ดูแถวข้อมูลในไฟล์ (อ่านอย่างเดียว) | 21c | PL |
| 17 | POST | `/roster/production-plans/imports/{importId}/confirm` | ยืนยันนำเข้า → เป็นฉบับใช้งาน + คำนวณแผนใหม่ | 21c | PL |
| 18 | DELETE | `/roster/production-plans/imports/{importId}` | ยกเลิกการนำเข้าที่ยังไม่ยืนยัน | 21c | PL |
| 19 | POST | `/roster/production-plans/search` | ประวัติฉบับ | 21c | PL, CO, EX |
| 20 | GET | `/roster/production-plans/{versionId}` | รายละเอียดฉบับ + diff กับฉบับก่อน | 21c | PL, CO, EX |
| 21 | GET | `/roster/production-plans/{versionId}/file` | ดาวน์โหลดไฟล์ต้นฉบับ | 21c | PL, CO |
| 22 | GET | `/roster/production-plans/status` | ฉบับปัจจุบัน · อายุ (เตือน > 7 วัน) · จำนวนรายการต่าง AOG > 10% | 21, 21b, 21c | ทุกบทบาทที่ดูได้ |
| **สถานการณ์ what-if (21a)** |||||
| 23 | POST | `/roster/manpower-scenarios/search` | รายการสถานการณ์ | 21a | PL, SM◐, LMM, EX |
| 24 | GET | `/roster/manpower-scenarios/{scenarioId}` | สถานการณ์ + ทางเลือก + ผลประเมิน + การตัดสินใจ | 21a | เหมือน #23 |
| 25 | POST | `/roster/manpower-scenarios` | สร้างสถานการณ์ | 21a | PL |
| 26 | PUT | `/roster/manpower-scenarios/{scenarioId}` | แก้สถานการณ์ (เฉพาะ DRAFT / SAVED) | 21a | PL |
| 27 | DELETE · POST | `/roster/manpower-scenarios/{scenarioId}` · `/{scenarioId}/archive` | ลบ (soft · เฉพาะที่ยังไม่ตัดสินใจ) / เก็บเข้าคลัง | 21a | PL |
| 28 | POST · PUT · DELETE | `/roster/manpower-scenarios/{scenarioId}/options[/{optionId}]` | เพิ่ม / แก้ / ลบทางเลือก (≤ 4) | 21a | PL |
| 29 | POST | `/roster/manpower-scenarios/{scenarioId}/evaluate` | ประเมินทุกทางเลือก + ทางเลือกที่แนะนำ (async) | 21a | PL |
| 30 | GET | `/roster/manpower-scenarios/{scenarioId}/timeline` | ข้อมูลกราฟ 24 ชม.: เครื่องบนพื้น + ช่วงกะของแต่ละทางเลือก | 21a | เหมือน #23 |
| 31 | POST | `/roster/manpower-scenarios/{scenarioId}/decide` | บันทึกการตัดสินใจ + เหตุผล + เงื่อนไขทบทวน → ส่งอนุมัติ | 21a | PL |
| 32 | POST | `/roster/manpower-scenarios/{scenarioId}/approve` · `/reject` | อนุมัติการตัดสินใจ | 21a | LMM |
| 33 | POST | `/roster/manpower-scenarios/{scenarioId}/apply` | ใช้ทางเลือกที่อนุมัติกับแผน (สร้างเวอร์ชันแผนใหม่) | 21a | PL |
| 34 | GET | `/roster/manpower-scenarios/{scenarioId}/export` | ส่งออกให้ผู้บริหาร (XLSX / PDF) | 21a | PL, LMM, EX |
| **แผนกำลังคน (22B · 22)** |||||
| 35 | GET | `/roster/manpower-plans/{planId}/overview` | ตารางทุกสถานีรายเดือน + รวมองค์กร | 22B | PL, SM◐, HR, LMM, EX |
| 36 | GET | `/roster/manpower-plans/{planId}/stations/{stationCode}` | แผนสถานีเดียว: แถวคำนวณ + แถวแผน + KPI (1 ปีหรือหลายปี) | 22 | เหมือน #35 |
| 37 | GET | `/roster/manpower-plans/{planId}/cells` | รายละเอียดช่องที่เลือก: รายการแผน + หมายเหตุระบุชื่อ | 22B, 22 | เหมือน #35 |
| 38 | POST | `/roster/manpower-plans/{planId}/lines` | เพิ่มรายการแผน (รับคน / type course / rotate) · รองรับ `dryRun` | 22B, 22 | PL |
| 39 | PUT · DELETE | `/roster/manpower-plans/{planId}/lines/{lineId}` | แก้ / ลบรายการแผน | 22B, 22 | PL |
| 40 | POST · PUT · DELETE | `/roster/manpower-plans/{planId}/lines/{lineId}/assignees[/{assigneeId}]` | ระบุชื่อคนในรายการแผน | 22B, 22 | PL · HR (เฉพาะ HIRE) |
| 41 | POST · PUT · DELETE | `/roster/manpower-plans/{planId}/lines/{lineId}/notes[/{noteId}]` | หมายเหตุของรายการ | 22B, 22 | PL, HR, TR (ของตัวเอง) |
| 42 | GET | `/roster/manpower-plans/{planId}/stations/{stationCode}/lead-times` | ต้องเริ่มดำเนินการเมื่อไร (จาก lead time) | 22 | เหมือน #35 |
| 43 | GET | `/roster/manpower-plans/{planId}/stations/{stationCode}/rotate-suggestions` | ข้อเสนอ rotate จากสถานีอื่น | 22 | PL, SM◐ |
| 44 | POST | `/roster/manpower-plans/{planId}/rotate-suggestions/{suggestionId}/dismiss` | "ไม่ใช้" ข้อเสนอ | 22 | PL |
| 45 | GET | `/roster/manpower-plans/{planId}/export` | ส่งออกแผน (Excel) | 22, 22B | PL, SM◐, HR, LMM, EX |
| **ย้ายถาวร (22B)** |||||
| 46 | POST | `/roster/staff-transfers/search` | รายการคำขอย้ายถาวร | 22B | PL, SM◐, HR, LMM |
| 47 | GET | `/roster/staff-transfers/{transferId}` | รายละเอียด + ประวัติอนุมัติ + ความพร้อมที่สถานีใหม่ | 22B | เหมือน #46 |
| 48 | POST | `/roster/staff-transfers` | สร้างแผนย้าย (สร้างรายการแผน TRANSFER คู่ให้อัตโนมัติ) · `dryRun` | 22B | PL |
| 49 | PUT | `/roster/staff-transfers/{transferId}` | แก้ (เฉพาะ PLANNED / REJECTED) | 22B | PL |
| 50 | POST | `/roster/staff-transfers/{transferId}/submit` · `/cancel` | ส่งอนุมัติ / ยกเลิก | 22B | PL |
| 51 | POST | `/roster/staff-transfers/{transferId}/approve` · `/reject` | อนุมัติตามบทบาท (LMM, HR) | 22B | LMM, HR |
| 52 | POST | `/roster/staff-transfers/{transferId}/hr-order` | บันทึกคำสั่ง HR → ล็อก | 22B | HR |
| 53 | POST | `/roster/staff-transfers/{transferId}/revoke-order` | ยกเลิกคำสั่ง HR (ปลดล็อก) | 22B | HR |
| 54 | GET | `/roster/staff-transfers/{transferId}/readiness` | ตรวจความพร้อมที่สถานีใหม่ (CheckResult) | 22B | PL, HR, LMM, SM◐ |
| **สมมติฐาน (23-1 … 23-6)** |||||
| 55 | GET | `/roster/manpower-assumptions` | ภาพรวม 6 กลุ่ม (จำนวน เจ้าของ ป้ายเตือน) ของชุดสมมติฐานปีแผน | 23 | PL, SM◐, HR, TR, QA, CO, EX |
| 56 | GET | `/roster/manpower-assumptions/groups/{group}` | ค่าทั้งหมดในกลุ่ม (+ ค่าจริง + เจ้าของ) | 23-1 … 23-6 | เหมือน #55 |
| 57 | POST | `/roster/manpower-assumptions/changes` | เสนอแก้ค่า (`dryRun` = ดูผลกระทบ) | 23-x | PL · เจ้าของค่า |
| 58 | POST | `/roster/manpower-assumption-changes/search` | รายการคำขอแก้ที่รอยืนยัน / ประวัติ | 23-x | เหมือน #55 |
| 59 | POST | `/roster/manpower-assumption-changes/{changeId}/confirm` · `/reject` | เจ้าของค่ายืนยัน / ปฏิเสธ | 23-x | บทบาทเจ้าของค่า |
| 60 | POST | `/roster/manpower-assumptions/groups/{group}/review` | ยืนยันว่ากลุ่มยังใช้ได้ (รีเซ็ตเตือน "ไม่ได้ทบทวน") | 23-x | เจ้าของกลุ่ม |
| 61 | POST | `/roster/manpower-assumption-sets` | สร้างชุดสมมติฐานปีใหม่ (คัดลอกจากปีก่อน) | 23 | PL |

**รวม 61 รายการ** (นับ endpoint ที่มีหลาย method / action คู่ เช่น approve · reject เป็น 1 แถว · ถ้านับแยกทุก method + path ได้ประมาณ 75)

---

## 3. สิทธิ์ (สรุป §4 ของข้อกำหนด)

| งาน | PL | SM | HR | TR / QA | CO | EX | LMM |
|---|---|---|---|---|---|---|---|
| ดูสรุป แนวโน้ม แผน | ดู ทุกสถานี | ดู ◐ | ดู | ดู (สมมติฐาน + type course) | ดู แนวโน้ม | ดู | ดู |
| นำเข้า Production Plan | แก้ | — | — | — | ดูประวัติ | ดูประวัติ | — |
| สถานการณ์ what-if | แก้ | ดู ◐ | — | — | — | ดู / ส่งออก | อนุมัติการตัดสินใจ |
| รายการแผน (รับ / type course / rotate) | แก้ | ดู ◐ | ระบุชื่อคนรับใหม่ + หมายเหตุ | หมายเหตุ (TR) | — | ดู | ดู |
| แผนย้ายถาวร | สร้าง / ส่ง | ดู ◐ | **อนุมัติ + ออกคำสั่ง** | — | — | ดู | **อนุมัติ** |
| สมมติฐาน | แก้ค่าของ Planning · เสนอแก้ค่าของคนอื่น | ดู | ยืนยันค่าของ HR | ยืนยันค่าของ TR / QA | ยืนยันค่าของ Commercial | ดู | — |

- Server ตรวจทุก request ตาม บทบาท × สถานี (§3.1 ของข้อตกลง) · SM เรียก endpoint ที่ระบุสถานีอื่น → 403 `FORBIDDEN`
- SM เรียก `/overview` ได้ แต่ server คืนเฉพาะแถวสถานีของตัวเอง + แถว "รวมทั้งองค์กร" (ตัวเลขรวมเท่านั้น · ไม่มีรายสถานีอื่น) — **สมมติฐาน** ★ Q3
- อนุมัติของตัวเองไม่ได้ (`SELF_APPROVAL_NOT_ALLOWED`) ใช้กับแผน สถานการณ์ แผนย้าย และคำขอแก้สมมติฐาน (ผู้เสนอเป็นเจ้าของค่าเอง → ดู §11.4)
- เมนู SAMS (§3.2 ของข้อตกลง): เสนอ menuCode `MANPOWER_PLANNING` (สรุป แนวโน้ม แผน) · `MANPOWER_SCENARIO` · `MANPOWER_ASSUMPTION` · `PRODUCTION_PLAN_IMPORT` · `STAFF_TRANSFER` — **สมมติฐาน** รายการจริงอยู่ใน `../02-roster-changes.md` · ปัจจุบัน frontend ใช้ `MANPOWER_ANALYSIS` ตัวเดียว

> **ขัดกับข้อตกลง:** บทบาท **LM Manager** ไม่อยู่ในรายการบทบาท SSO ของ §3.1 (Planner, Station Manager, …, Executive) แต่ข้อกำหนด §9 ระบุให้ LM Manager อนุมัติแผนย้าย และต้นแบบ 21a ให้ LM Manager อนุมัติการตัดสินใจ · ไฟล์นี้ใช้รหัส `LM_MANAGER` ชั่วคราว ★ Q1

---

## 4. โมเดลข้อมูลของโมดูล

ทุก object มี `createdAt/By`, `updatedAt/By` ตามข้อตกลง · เดือนใช้รูปแบบ `YYYY-MM` · `position` ใช้ `"CS" | "MECH"` ตาม `Staff.position`

### 4.1 แผนและเวอร์ชัน
```ts
ManpowerPlan {
  planId; planYear: 2027;                       // ปีหลักของแผน (ปีที่อนุมัติ)
  horizonFrom: "2027-01"; horizonTo: "2029-12"; // ปีถัดไปเป็นการคาดการณ์ (หน้า 22 หลายปี) ★ Q4
  version: 2;                                   // v1, v2 … ต่อปีแผน
  status: "DRAFT"|"PENDING_APPROVAL"|"APPROVED"|"REJECTED"|"SUPERSEDED";
  inputs: {                                     // ค่าที่ใช้คำนวณเวอร์ชันนี้ (ตรึงเมื่อ APPROVED)
    assumptionSetId; assumptionSetVersion;
    productionPlanVersionId;
    manningStandardSnapshotAt;                  // เวลา snapshot manning standard
    headcountSnapshotAt;                        // เวลา snapshot จาก Human OS
  };
  calculatedAt?; calcStatus: "UP_TO_DATE"|"STALE"|"CALCULATING"|"FAILED";
  staleReasons?: ("PRODUCTION_PLAN_CHANGED"|"ASSUMPTION_CHANGED"|"HEADCOUNT_SYNCED"|"LINE_CHANGED")[];
  basedOnPlanId?; sourceScenarioId?;            // คัดลอกมาจาก / เกิดจากสถานการณ์
  submittedBy?; approvedBy?; approvedAt?; rejectReason?;
  rowVersion;
}
```
**กติกาเวอร์ชัน**
- แผน `APPROVED` แก้ไม่ได้ (ตัวเลขและ input ถูกตรึง · ตามหน้า 23-5 "แผนที่อนุมัติแล้วใช้กติกาชุดเดิม")
- เมื่อ input เปลี่ยน (นำเข้า Production Plan ใหม่ · สมมติฐานได้รับยืนยัน · ใช้สถานการณ์) server ทำดังนี้
  - เวอร์ชันล่าสุดเป็น `DRAFT` → ตั้ง `calcStatus = STALE` และคำนวณใหม่ในที่เดิม (job)
  - เวอร์ชันล่าสุดเป็น `PENDING_APPROVAL` หรือ `APPROVED` → สร้าง `DRAFT` เวอร์ชันถัดไป (คัดลอกรายการแผน) · เวอร์ชันเดิมไม่เปลี่ยน · เมื่อเวอร์ชันใหม่อนุมัติ เวอร์ชันเก่าเป็น `SUPERSEDED`
- มีเวอร์ชัน `DRAFT` ได้ครั้งละ 1 ต่อปีแผน

### 4.2 ตัวเลขรายสถานี-เดือน (view-model · คำนวณ ไม่เก็บแก้)
```ts
StationMonthFigure {
  stationCode: "BKK"; position: "CS"|"MECH"|"TOTAL";   // TOTAL = CS + MECH (headcount นับครั้งเดียว)
  month: "2027-04";
  required: 40;                 // ต้องมี (§12.1)
  knownChange: 0;               // การเปลี่ยนแปลงที่รู้แล้วจากระบบต้นทาง (รับเข้า ลาออก ลายาว type course)
  availableNoAction: 35;        // มีอยู่ถ้าไม่ทำอะไร
  gapBeforeAction: -5;          // availableNoAction − required
  planned: { hire: 2; typeCourse: 2; rotateIn: 1; rotateOut: 0; transferIn: 0; transferOut: 0 };
  availableAfterPlan: 40;       // มีอยู่หลังดำเนินการตามแผน
  gapAfterPlan: 0;
  status: "OK"|"TIGHT"|"SHORT"|"SEVERE";               // ตามเกณฑ์กลุ่ม 6
  isForecast: boolean;          // เดือนที่ความต้องการมาจากการคาดการณ์ (ป้าย "คาดการณ์")
  hasNamedNotes: boolean;       // มีหมายเหตุระบุชื่อในเดือนนี้
  hasPendingTransfer: boolean;
}
```

### 4.3 รายการแผน (plan line)
```ts
PlanLine {
  lineId; planId; stationCode; position: "CS"|"MECH";
  kind: "HIRE"|"TYPE_COURSE"|"ROTATE"|"TRANSFER";
  quantity: 2;                              // จำนวนคน (ROTATE / TRANSFER มักเป็น 1 ต่อรายการ)
  startMonth: "2027-03";                    // HIRE = เดือนเริ่มงาน · TYPE_COURSE = เดือนพร้อมนับเป็น CS
  endMonth?: "2027-05";                     // ROTATE เท่านั้น (รวมเดือนสุดท้าย)
  startDate?; endDate?;                     // ถ้าระบุวัน (rotate 1 เม.ย. – 31 พ.ค.)
  fromStationCode?; toStationCode?;         // ROTATE / TRANSFER · stationCode = ฝั่งที่ดู (ปลายทาง)
  aircraftTypeCode?; engineCode?; courseCode?; licenseCategory?: "B1"|"B2";
  status: "PLANNED"|"CONFIRMED"|"PENDING_APPROVAL"|"LOCKED"|"CANCELLED";
  transferId?;                              // TRANSFER → ผูกกับ StaffTransfer (§10)
  locked: boolean; lockedReason?: "HR_ORDER_ISSUED";
  assignees: PlanAssignee[];                // หมายเหตุระบุชื่อ
  notes: PlanNote[];
  leadTime?: { readyMonth; mustStartBy; steps: LeadTimeStep[] };   // คำนวณจากกลุ่ม 4
  suggestionId?;                            // มาจากข้อเสนอ rotate
  rowVersion;
}
PlanAssignee {
  assigneeId; staffId?;                     // มีใน Human OS แล้ว
  candidateName?;                           // ผู้สมัครที่ยังไม่มีรหัส (HR กรอก)
  expectedStartDate?;
  detail?: "A320neo PW1100G · จบหลักสูตร 20 มี.ค. · OJT ถึง 15 เม.ย.";
  status: "UNNAMED"|"NAMED"|"CONFIRMED";
}
PlanNote { noteId; text; authorId; authorRole; createdAt }
```
- รายการ ROTATE / TRANSFER หนึ่งรายการแสดงสองฝั่ง: เข้าที่ `toStationCode` และออกที่ `fromStationCode` · ยอดรวมองค์กรจึงหักล้างกันเป็นศูนย์ (หน้า 22B "rotate หักล้างกันแล้ว")
- หน่วยของ rotate ในสรุปปีคือ **คน-เดือน** (`Σ quantity × จำนวนเดือน`)

### 4.4 สถานการณ์
```ts
ManpowerScenario {
  scenarioId; title: "HDY มีเที่ยวบินกลางคืนเพิ่ม";
  stationCodes: ["HDY"]; position?: "CS"|"MECH"|null;
  periodFrom: "2027-07"; periodTo?: "2027-12";
  trigger: {                                 // สิ่งที่เปลี่ยน (input ของสถานการณ์)
    kind: "DEMAND_CHANGE"|"SHIFT_PATTERN"|"ALLOWANCE"|"NEW_CUSTOMER"|"SEASONAL"|"CUSTOM";
    demandDelta?: { flightsPerWeek?: 6; flightsPerDay?; percent?: 20; timeWindow?: { from: "20:00"; to: "06:00" }; aircraftTypeCode? };
    assumptionOverrides?: { valueId; value }[];   // เช่น ค่าเผื่ออบรม 41% → 36%
    sourceText?: "ตารางบินคาดการณ์จากฝ่ายพาณิชย์";
  };
  options: ScenarioOption[];                 // 1–4
  recommendedOptionId?;                      // ระบบแนะนำ (หลังประเมิน)
  evaluation?: { status: "NONE"|"RUNNING"|"DONE"|"FAILED"; evaluatedAt?; inputsHash };
  decision?: ScenarioDecision;
  status: "DRAFT"|"SAVED"|"PENDING_APPROVAL"|"APPROVED"|"REJECTED"|"APPLIED"|"REVIEW_DUE"|"ARCHIVED";
  appliedToPlanId?;                          // "ใช้แล้ว → แผน v2"
  rowVersion;
}
ScenarioOption {
  optionId; label: "A"|"B"|"C"|"D"; title: "คงกะเดียว + OT / เรียกคนที่หยุด";
  kind: "KEEP_PLUS_OT"|"SHIFT_PATTERN"|"SHIFT_TIME_CHANGE"|"SPLIT_SHIFT"|"HEADCOUNT"|"COMBINED";
  shifts: {                                  // รูปแบบกะของทางเลือก (ชั่วคราว ไม่สร้างใน settings จนกว่าจะใช้)
    code: "S"; type: "DAY"|"NIGHT"|"SPLIT";
    segments: { start: "13:00"; end: "16:00" }[];   // กะสองช่วง = 2 segments (เหมือน ShiftCode)
    headcountPerDay?: 1;
  }[];
  rotationPattern?: { workDays; offDays } | { shiftsPerPersonPerWeek };
  extraHeadcount?: { cs: 0; mech: 0 }; useRotate?: boolean;
  phases?: { fromMonth; optionId }[];        // ทางเลือกผสม "A ก่อนแล้วเป็น B"
  notes?: string;
  result?: ScenarioOptionResult;             // หลังประเมิน
}
ScenarioOptionResult {
  required: { cs: 4; mech: 2 };
  deltaFromCurrent: { cs: 2; mech: 1; total: 3 };
  flightsOutsideShiftPerWeek: 0;
  otHoursPerMonth: 4;                        // คาดการณ์
  fatigueNearMissPerMonth: 0;                // จำนวนครั้งที่ "เกือบติดกฎความล้า"
  fatigueOutcome: "PASS"|"WARN"|"BLOCK";
  fatigueCheck?: CheckResult;                // จาก rule engine (§4 ข้อตกลง) · ตัวอย่างวันเดียว
  coveragePct: 100;
  restBeforeNextShiftMin?: 720;              // กะสองช่วง: พักถึงกะถัดไป
  splitShiftGapMin?: 180;                    // ช่วงว่างของกะสองช่วง (ไม่นับชั่วโมง ★ Q16)
  earliestStart: "2027-10"; earliestStartReason?: "RECRUITMENT_LEAD_TIME";
  insightCodes: { code: "HIGH_OT_IF_LONG_TERM"; params: {} }[];   // ข้อความให้ frontend แปล
}
ScenarioDecision {
  optionId; followsRecommendation: boolean;
  reason?: { code: "AWAITING_SCHEDULE_CONFIRMATION"; text: "..." };   // บังคับเมื่อไม่ตามคำแนะนำ
  proposerId; approverRole: "LM_MANAGER"; approverId?; decidedAt?;
  reviewConditions: ReviewCondition[];
  reviewDate?: "2027-10-01";                 // "หรือทบทวนตามกำหนด"
  effectsOnApproval: string[];               // รหัสผล เช่น "PLAN_USES_OPTION_NUMBERS", "TAG_HIGH_OT_RISK"
}
ReviewCondition {
  conditionId; metric: "FLIGHTS_OUTSIDE_SHIFT_PER_WEEK"|"OT_HOURS_PER_MONTH"|"FATIGUE_NEAR_MISS_PER_MONTH"|"GAP_HEADCOUNT"|"FLIGHTS_PER_MONTH";
  stationCode; operator: "GT"|"GTE"|"LT";
  threshold: 4; consecutiveMonths?: 3;
  lastEvaluatedAt?; lastValue?; triggeredAt?;
}
```
- เหตุผลใช้รหัสจาก `GET /roster/lookups/reason-codes?context=MANPOWER_DECISION` (ต้นแบบ: งบประมาณ · รอยืนยันตารางบิน · ข้อจำกัดกะ 13 ชม. · นโยบายผู้บริหาร · อื่น ๆ)
- หมายเหตุ: "งบประมาณ" เป็นเหตุผลได้ แต่ระบบไม่เก็บตัวเลขเงิน (§9)

### 4.5 Production Plan
```ts
ProductionPlanVersion {
  versionId; effectiveLabel: "2026-11-02";        // วันที่ของฉบับ (จากไฟล์หรือผู้นำเข้า)
  fileName: "Production_Plan_2Nov2026.xlsx"; fileSha256;
  rowCount: 47; stationCodes: ["BKK","DMK"];
  coverFrom: "2027-01"; coverTo: "2027-12";
  status: "ACTIVE"|"SUPERSEDED";
  importedBy; importedAt; note?;
  previousVersionId?;
  changeSummary: { newCustomers: 1; statusChanges: 1; volumeChanges: 3; removed: 0 };
  source: "COMMERCIAL"; sourceRef: fileName;   // §3.4 · อ่านอย่างเดียว
}
ProductionPlanRow {                               // 1 แถว = สายการบิน × สถานี × (แบบเครื่อง) × เดือน
  rowNo; airlineCode; airlineName; stationCode; aircraftTypeCode?; workType?;
  airlineStatus: "CURRENT"|"PLANNING"|"DISCUSSING"|"ON_HOLD"|"SUSPENDED"|"CANCEL";
  month: "2027-01"; flights: 49;                  // จำนวน "เที่ยว" = การจอด (§12) ★ Q8
  startDate?; endDate?; remark?;
  headcount?: { cs?: number; mech?: number; isEstimated: boolean };   // ถ้าไฟล์มีคอลัมน์กำลังคน ★ Q9
}
ProductionPlanImport {
  importId; status: "UPLOADED"|"VALIDATING"|"VALIDATED"|"INVALID"|"CONFIRMED"|"CANCELLED"|"EXPIRED";
  fileName; uploadedBy; uploadedAt; expiresAt;     // preview หมดอายุ (เสนอ 24 ชม.)
  baseVersionId;                                   // ฉบับที่ใช้เทียบ (ฉบับ ACTIVE ตอนอัปโหลด)
  validation: ImportCheck[];
  diff?: ProductionPlanDiffItem[];
  aogComparison?: AogComparisonItem[];
  impact?: { stationCode; position; month; requiredBefore; requiredAfter; delta; aircraftTypeCode? }[];
}
ImportCheck {
  code: "SHEET_LAYOUT"|"COLUMNS"|"AIRLINE_CODE"|"STATUS_VALUE"|"MONTH_VALUE"|"AIRCRAFT_TYPE"|"STATION_CODE"|"REMARK_OUTSIDE_COLUMN"|"DUPLICATE_ROW";
  severity: "PASS"|"WARN"|"ERROR";                 // ERROR → ยืนยันไม่ได้
  params: { matched?: 47; total?: 47; from?: "A321Neo"; to?: "A321neo"; rows?: number[] };
  autoFixed?: boolean;
}
ProductionPlanDiffItem {
  kind: "NEW_CUSTOMER"|"STATUS_CHANGE"|"VOLUME_CHANGE"|"REMOVED"|"DATE_CHANGE";
  airlineCode; airlineName; stationCode;
  fromStatus?; toStatus?; aircraftTypeCode?;
  monthFrom: "2027-06"; monthTo?: "2027-12";
  before?: 103; after?: 106; unit: "FLIGHTS_PER_MONTH"|"FLIGHTS_PER_YEAR";
  deltaFlights: 21;                                // รวมทั้งช่วง
  aogMismatch?: boolean;
}
AogComparisonItem {                                // เฉพาะ CURRENT · Discussing ไม่มีใน AOG จึงไม่เทียบ
  airlineCode; stationCode; month; planFlights: 49; aogFlights: 62;
  diffPct: 21;                                     // |plan − aog| / aog × 100
  exceedsThreshold: boolean;                       // > 10% (ค่าจากกลุ่ม 6 · ★ Q10)
}
```

### 4.6 ย้ายถาวร
```ts
StaffTransfer {
  transferId; staffId; employeeNo; nameTh; nameEn;
  position: "CS"|"MECH"; licenseSummary: "B1 B737";
  fromStationCode: "BKK"; toStationCode: "HKT";
  effectiveDate: "2027-03-01";                     // วันของสถานีปลายทาง (LT)
  planId; planLineId;
  status: "PLANNED"|"PENDING_APPROVAL"|"APPROVED"|"HR_ORDERED"|"EFFECTIVE"|"REJECTED"|"CANCELLED";
  approvals: { role: "LM_MANAGER"|"HR"; decision: "PENDING"|"APPROVED"|"REJECTED"; byId?; at?; reason? }[];
  hrOrder?: { orderNo: "HR-2027-014"; orderDate: "2027-01-20"; effectiveDate: "2027-03-01"; attachmentId?; recordedBy; recordedAt };
  humanOsSync?: { homeStationCode: "BKK"; syncedAt; matchesOrder: boolean };   // ★ Q6
  readiness?: CheckResult;                         // ผลตรวจล่าสุด (§10.3)
  impact: { stationCode; position; month; gapBefore; gapAfter }[];             // "ทำให้ BKK ขาด CS เพิ่ม 1 ใน มี.ค."
  reasonText?;
  locked: boolean;                                 // true ตั้งแต่ HR_ORDERED
  rowVersion;
}
```

### 4.7 สมมติฐาน
```ts
AssumptionSet {
  assumptionSetId; planYear: 2027; version: 2;
  status: "DRAFT"|"ACTIVE"|"SUPERSEDED";
  copiedFromSetId?;
}
AssumptionValue {
  valueId; assumptionSetId;
  group: "SHIFT_PATTERN"|"DEMAND_DRIVER"|"ALLOWANCE"|"LEAD_TIME"|"COUNTING_RULE"|"ALERT_THRESHOLD";
  key: "ALLOWANCE.RECURRENT_TRAINING";             // รหัสคงที่ (แคตตาล็อกใน §11.2)
  scope: { stationCode?: "BKK"; position?: "CS"|"MECH"; month?: "2027-03"; airlineCode?; aircraftTypeCode? };
  value: number | string | boolean | object;       // ตาม valueType
  valueType: "NUMBER"|"ENUM"|"BOOLEAN"|"MONTH_ENUM_MAP"|"OBJECT";
  unit?: "DAYS_PER_PERSON_YEAR"|"PERCENT"|"MONTHS"|"WEEKS"|"PERSONS"|"FLIGHTS_PER_WEEK"|"FLIGHTS_PER_DAY"|"SHIFTS_PER_WEEK"|"HOURS";
  derived?: { percentOfBase?: 14.3 };              // ค่าที่ระบบคำนวณ (ไม่แก้)
  actual?: { value: 27.7; periodFrom; periodTo; source: "HUMAN_OS"|"TRAINING"|"QA"|"AOG"; syncedAt };
  deviationPct?: 38.5; deviationExceeded?: boolean;    // เทียบเกณฑ์ "ค่าจริงต่างจากสมมติฐาน" (กลุ่ม 6)
  ownerRole: "PLANNING"|"HR"|"TRAINING"|"QA"|"COMMERCIAL";   // ทุกค่ามีเจ้าของ (§9)
  status: "CONFIRMED"|"PENDING_OWNER_CONFIRMATION"|"AWAITING_OWNER_INPUT";   // [รอ HR] = AWAITING_OWNER_INPUT
  pendingChangeId?;
  effectiveFrom: "2027-01-01";
  lastReviewedAt; lastReviewedBy;
  sourceRef?: "พ.ร.บ.คุ้มครองแรงงาน ม.30";
  editable: boolean;                               // false = มาจากระบบอื่น / ระบบคำนวณ
  rowVersion;
}
AssumptionChange {
  changeId; assumptionSetId;
  items: { valueId; key; scope; oldValue; newValue; reason? }[];
  proposedBy; proposedAt; ownerRole;
  status: "PENDING_OWNER_CONFIRMATION"|"CONFIRMED"|"REJECTED"|"CANCELLED";
  decidedBy?; decidedAt?; rejectReason?;
  impact: { stationCode; position; requiredBefore; requiredAfter; delta }[];
  resultingPlanId?;                                // แผนเวอร์ชันที่เกิดจากการยืนยัน ("ระบบจะสร้างแผนเป็น v3")
}
```

### 4.8 งาน async
```ts
ManpowerJob {
  jobId; type: "VALIDATE_IMPORT"|"RECALCULATE_PLAN"|"EVALUATE_SCENARIO"|"EXPORT";
  status: "QUEUED"|"RUNNING"|"SUCCEEDED"|"FAILED";
  progressPct?: 40; startedAt?; finishedAt?;
  resultRef?: { planId? ; importId?; scenarioId?; fileUrl? };
  errorCode?; error?;
}
```

---

## 5. สรุป (หน้า 21)

### 5.1 `GET /roster/manpower-plans/{planId}/summary`
**Purpose:** การ์ด CS / Mech (ต้องมี · มีอยู่ตามสังกัด · ส่วนต่าง) พร้อม "ตัวเลข ต้องมี มาจากไหน", CS ทำแทน Mech, ส่วนต่าง 12 เดือน, CS ขาดตาม type rating และรายการทุกสถานี
**Query:** `stationCode=BKK` (บังคับ · SM ได้เฉพาะของตัวเอง) · `month=2026-12` (เดือนอ้างอิงของการ์ด · ค่าเริ่มต้น = เดือนปัจจุบัน) · `countMode=CURRENT_AND_DISCUSSING` (ค่าเริ่มต้นตาม §5.1)
`planId` ใช้ `current` ได้ = เวอร์ชันล่าสุดของปีที่ครอบคลุม `month` (APPROVED ถ้ามี ไม่งั้น DRAFT) — **สมมติฐาน**

```jsonc
{
  "message": "success",
  "responseData": {
    "plan": { "planId": 31, "planYear": 2027, "version": 2, "status": "PENDING_APPROVAL", "calcStatus": "UP_TO_DATE", "calculatedAt": "2026-12-06T00:10:00Z" },
    "period": { "label": "IATA_WINTER", "from": "2026-12", "to": "2027-03" },   // หัวหน้า "แผน ธ.ค. 2026 – มี.ค. 2027"
    "freshness": [
      { "source": "AOG", "syncedAt": "2026-12-06T23:00:00Z" },
      { "source": "HUMAN_OS", "syncedAt": "2026-12-06T23:00:00Z" },
      { "source": "COMMERCIAL", "versionId": 12, "importedAt": "2026-11-02T03:00:00Z", "isStale": false }
    ],
    "cards": [
      {
        "position": "CS",
        "required": 36, "available": 33, "gap": -3, "status": "SEVERE",
        "derivation": {                            // §12.1 · frontend แสดงเป็นขั้นตอน
          "positionsPerDay": 13,
          "positionsByShift": [ { "shiftCode": "D", "positions": 6 }, { "shiftCode": "N", "positions": 7 } ],
          "daysPerWeek": 7,
          "shiftsPerPersonPerWeek": 3.5,           // กลุ่ม 1
          "rosterStaff": 26,                       // ceil(13 × 7 ÷ 3.5)
          "allowancePct": 38.0,                    // กลุ่ม 3
          "allowanceBasis": "ASSUMPTION",          // ASSUMPTION | ACTUAL_12M ★ Q12
          "requiredRaw": 35.88,
          "rounding": "ROUND_HALF_UP",             // ★ Q11
          "assumptionRefs": ["SHIFT_PATTERN.SHIFTS_PER_PERSON_WEEK", "ALLOWANCE.TOTAL"]
        },
        "availableBasis": "HOME_STATION"           // นับตามสังกัด (กลุ่ม 5)
      },
      { "position": "MECH", "required": 30, "available": 24, "gap": -6, "status": "SEVERE", "derivation": { "...": "..." } }
    ],
    "csAsMech": {                                  // §12 CS ทำแทน Mech
      "month": "2026-11", "hours": 42, "fteEquivalent": 0.3,
      "fteBasisHoursPerMonth": 140                 // ★ Q13 ฐานชั่วโมงต่อ 1 อัตรา
    },
    "gapSeries": [                                 // ส่วนต่าง 12 เดือนข้างหน้า "ก่อนดำเนินการ"
      { "month": "2026-12", "csGap": -3, "mechGap": -6, "events": [] },
      { "month": "2027-03", "csGap": -5, "mechGap": -7, "events": [ { "code": "NEW_CONTRACT", "params": { "airlineCode": "XE" } } ] },
      { "month": "2027-10", "csGap": -7, "mechGap": -5, "events": [ { "code": "PEAK_SEASON" } ] }
    ],
    "capabilityShortages": [                       // capability นับต่อแบบเครื่อง (§9, §12)
      { "aircraftTypeCode": "A320NEO", "engineCode": "LEAP-1A", "category": "B1", "requiredMin": 4, "capable": 3, "gap": -1 },
      { "aircraftTypeCode": "B737MAX", "engineCode": null, "category": "B2", "requiredMin": 1, "capable": 0, "gap": -1, "status": "NONE" },
      { "aircraftTypeCode": "A320NEO", "engineCode": "PW1100G", "category": "B1", "requiredMin": 3, "capable": 3, "gap": 0 }
    ],
    "allStations": [                               // headcount CS + Mech ตามสังกัด · เดือนอ้างอิง
      { "stationCode": "BKK", "required": 66, "available": 57, "gap": -9, "status": "SEVERE" },
      { "stationCode": "HKT", "required": 8, "available": 7, "gap": -1, "status": "SHORT" },
      { "stationCode": "CNX", "required": 4, "available": 4, "gap": 0, "status": "OK" }
    ],
    "orgTotal": { "required": 83, "available": 72, "gap": -11,
                  "shortageType": "ORG_WIDE" }     // ORG_WIDE = ขาดทั้งองค์กร (ต้องรับคน) · STATION_ONLY = รวมพอ แต่บางสถานีขาด (rotate ได้)
  }
}
```

### 5.2 `GET /roster/manpower-plans/{planId}/hourly-demand`
**Purpose:** กราฟ "CS ที่ต้องการพร้อมกัน เทียบกับคนในกะ" (สัปดาห์ทั่วไป)
**Query:** `stationCode` · `position=CS|MECH` · `month` · `weekType=TYPICAL|PEAK` (★ Q14 นิยาม "สัปดาห์ทั่วไป")
```jsonc
{
  "responseData": {
    "stationCode": "BKK", "position": "CS", "month": "2026-12", "weekType": "TYPICAL",
    "weekFrom": "2026-12-07",
    "hours": [                                      // 24 แถว · ชั่วโมง LT ของสถานี
      { "hour": 0, "requiredPeak": 5, "shiftCapacity": 6, "shiftCode": "N", "exceeds": false },
      { "hour": 20, "requiredPeak": 7, "shiftCapacity": 6, "shiftCode": "N", "exceeds": true }
    ],
    "exceedWindows": [ { "from": "20:00", "to": "23:00", "requiredPeak": 7, "shiftCapacity": 6, "shiftCode": "N" } ]
  }
}
```
- `requiredPeak` = จำนวน WorkSegment ที่ทับกันสูงสุดในชั่วโมงนั้นของสัปดาห์ (ความต้องการ b1 + b2 สำหรับ CS, mech สำหรับ MECH ตาม ManningStandard)
- `shiftCapacity` = ตำแหน่งต่อกะที่คำนวณได้ (positionsByShift ของ §5.1) ★ Q15 หรือจำนวนคนในตารางเข้างานจริง

### 5.3 `GET /roster/manpower-plans/{planId}/gap-actions`
**Purpose:** "แนวทางปิดช่องว่าง" ที่ระบบเสนอ พร้อมลิงก์ไปลองในแท็บสถานการณ์
**Query:** `stationCode` · `month`
```jsonc
{
  "responseData": [
    { "actionCode": "ISSUE_AUTHORIZATION", "position": "CS", "effect": { "cs": 2 },
      "staff": [ { "staffId": 182, "shortName": "Chakkrit K.", "detail": "A320neo" }, { "staffId": 190, "shortName": "Chuchai Y.", "detail": "B737 MAX B2" } ],
      "pendingWith": "QA" },
    { "actionCode": "ADJUST_SHIFT_POSITIONS", "params": { "shiftCode": "N", "add": 1, "window": "20:00-23:00" } },
    { "actionCode": "EXTEND_SHIFT_OT", "params": { "shiftCode": "D", "persons": 1 } },
    { "actionCode": "HIRE", "position": "MECH", "effect": { "mech": 4 }, "params": { "earliestStart": "2027-04", "interimContractors": 2 } },
    { "actionCode": "REDUCE_ALLOWANCE", "effect": { "minDelta": -2, "maxDelta": -1 }, "params": { "allowancePctTo": 33 }, "scenarioTemplate": "ALLOWANCE" }
  ]
}
```
- ข้อเสนอเป็นกฎแบบ heuristic ★ Q17 (ต้องตกลงชุดกฎที่ระบบเสนอได้) · ข้อความสร้างที่ frontend จาก `actionCode` + `params`

---

## 6. แนวโน้ม (หน้า 21b)

### 6.1 `GET /roster/manpower-trend`
**Query:** `stationCode` (หรือ `ALL`) · `from=2027-01` · `to=2027-12` · `countMode=CURRENT_AND_DISCUSSING|CURRENT_ONLY` · `compare=PREV_MONTH|PREV_YEAR|AVG_3M` · `productionPlanVersionId?` (ค่าเริ่มต้น ACTIVE)
```jsonc
{
  "responseData": {
    "productionPlan": { "versionId": 11, "effectiveLabel": "2026-10-26", "source": "COMMERCIAL" },
    "aogCheckedAt": "2026-12-06T23:00:00Z",
    "excludedStatuses": ["ON_HOLD", "SUSPENDED", "CANCEL"],      // + PLANNING ★ Q7
    "baselineMonth": "2026-12",                                  // เดือนที่ใช้เทียบใน KPI
    "kpis": {
      "month": "2027-10",
      "flights": { "total": 2139, "current": 1658, "discussing": 481, "changePct": 22 },
      "csHeadcount": { "value": 49, "changePct": 4, "noteCode": "ROTATE_TO_FUK_RETURNED" },
      "mechHeadcount": { "value": 40, "changePct": 11, "isEstimated": true },
      "flightsPerCs": { "value": 43.7, "changePct": 17 },
      "flightsPerMech": { "value": 53.5, "changePct": 10 }
    },
    "months": [
      {
        "month": "2027-01", "daysInMonth": 31,
        "flights": { "current": 1520, "discussing": 120, "total": 1640, "source": "PRODUCTION_PLAN" },   // AOG | PRODUCTION_PLAN
        "flightsPerDay": 52.9,
        "cs": { "value": 47, "isEstimated": false, "source": "HUMAN_OS" },     // HUMAN_OS (อดีต) | PLAN (อนาคต)
        "mech": { "value": 36, "isEstimated": true, "source": "PLAN" },
        "flightsPerCs": 34.9, "flightsPerMech": 45.6,
        "required": { "includingDiscussing": { "cs": 40, "mech": 32 }, "currentOnly": { "cs": 38, "mech": 31 } },
        "plannedActions": { "hire": 0, "typeCourse": 0, "rotateNet": 0 },
        "change": {                                 // ทุกตัวเลขหลัก × ทุกฐานเทียบ (ให้สลับได้โดยไม่เรียกใหม่)
          "flights":      { "prevMonthPct": 3.1, "prevYearPct": 18.0, "avg3mPct": 5.2 },
          "flightsPerDay":{ "prevMonthPct": 3.1, "prevYearPct": 18.0, "avg3mPct": 4.9 },
          "cs":           { "prevMonthPct": 0,   "prevYearPct": 4.4,  "avg3mPct": 0.7 },
          "mech":         { "prevMonthPct": 2.9, "prevYearPct": 9.1,  "avg3mPct": 3.0 },
          "flightsPerCs": { "prevMonthPct": 3.1, "prevYearPct": 13.0, "avg3mPct": 4.5 },
          "flightsPerMech":{ "prevMonthPct": 0.2,"prevYearPct": 8.1,  "avg3mPct": 2.1 }
        },
        "highlight": ["flightsPerCs"]               // |Δ| > 10% ตามฐานที่เลือก (สีส้ม)
      }
    ],
    "yearTotal": { "flights": 23950, "prevYearFlights": 15862, "changePct": 51 },
    "insights": [                                   // สรุปอัตโนมัติ · รหัส + params (ข้อตกลง §2: ไม่ส่งข้อความแปล)
      { "code": "FLIGHTS_OUTPACE_CS", "params": { "month": "2027-10", "flightsPct": 22, "csPct": 4, "perCsPct": 17 }, "linkMonth": "2027-10" },
      { "code": "DISCUSSING_SHARE", "params": { "months": [ { "month": "2027-10", "pct": 22 }, { "month": "2027-12", "pct": 24 } ] } },
      { "code": "DAYS_IN_MONTH_EFFECT", "params": { "month": "2027-02", "monthPct": -7, "perDayPct": 3 } }
    ]
  }
}
```
**กติกา**
- เที่ยว = การจอด (turnaround) ตาม §12 · Cancel / ไม่ให้บริการไม่นับ
- `flightsPerDay = flights ÷ daysInMonth` (ตัดผลจำนวนวัน) · `flightsPerCs = flights ÷ cs` · `flightsPerMech = flights ÷ mech`
- `prevMonthPct = (x_m − x_{m−1}) ÷ x_{m−1} × 100` · `prevYearPct` เทียบเดือนเดียวกันปีก่อน · `avg3mPct` เทียบค่าเฉลี่ย 3 เดือนก่อนหน้า (ไม่รวมเดือนนั้น)
- เกณฑ์ไฮไลต์ ±10% เก็บเป็นค่าในกลุ่ม 6 (`ALERT.TREND_CHANGE_PCT`) — **สมมติฐาน** (ต้นแบบไม่ได้ระบุว่าเป็นค่าที่แก้ได้)
- เดือนอดีตใช้เที่ยวจริงจาก AOG และ headcount จาก snapshot ของ Human OS · เดือนอนาคตใช้ Production Plan + แผนกำลังคน (มีอยู่หลังดำเนินการ) — **สมมติฐาน** ★ Q9
- `insights` สร้างจากชุดกฎคงที่ (ไม่ใช้ AI) · รายการรหัสต้องตกลงร่วมกับ frontend (§13)

### 6.2 `GET /roster/manpower-trend/customers`
**Query:** `stationCode` · `from` · `to` · `month?` (กดเดือน → รายลูกค้าเดือนนั้น) · `countMode`
```jsonc
{
  "responseData": [
    { "airlineCode": "ZH", "airlineName": "Shenzhen Airlines", "airlineStatus": "DISCUSSING",
      "aircraftTypeCodes": ["A320"], "startMonth": "2027-06", "flightsPerMonth": 103, "flightsInRange": 733,
      "changeCode": "NEW_CUSTOMER", "counted": true },
    { "airlineCode": "SG", "airlineName": "SpiceJet (NG / MAX)", "airlineStatus": "SUSPENDED",
      "flightsInRange": 0, "changeCode": "SUSPENDED", "counted": false }
  ]
}
```

---

## 7. นำเข้า Production Plan (หน้า 21c)

**หลัก:** เนื้อหาเป็นของ Commercial (`source: "COMMERCIAL"`) · Planner นำเข้า · **ไม่มี endpoint แก้แถว** (ต้องแก้ในไฟล์แล้วนำเข้าใหม่) · เก็บทุกฉบับ · ขั้นตอน 4 ขั้น: เลือกไฟล์ → ตรวจรูปแบบ → ดูสิ่งที่เปลี่ยน → ยืนยัน

```
UPLOADED ─► VALIDATING ─► VALIDATED ─(confirm)─► CONFIRMED  (สร้าง ProductionPlanVersion ACTIVE · ฉบับก่อน SUPERSEDED)
                      └─► INVALID (มี check ERROR · อัปโหลดใหม่)
VALIDATED / INVALID ─(DELETE)─► CANCELLED      ·  ไม่ยืนยันภายใน expiresAt ─► EXPIRED
```

### 7.1 `GET /roster/production-plans/template`
คืนไฟล์ `.xlsx` แม่แบบคงที่ (ชีตข้อมูลแยกจากชีตสรุป · ตามข้อแนะนำ §9) · ★ Q8 ต้องตกลงคอลัมน์กับ Commercial

### 7.2 `POST /roster/production-plans/imports`
`multipart/form-data`: `file` (.xlsx ≤ 10 MB — **สมมติฐาน**) · `effectiveLabel?` (วันที่ของฉบับ ถ้าไม่ส่งอ่านจากไฟล์ / ชื่อไฟล์) · `note?`
```jsonc
// 202 Accepted
{ "message": "success", "responseData": { "importId": 88, "status": "VALIDATING", "jobId": "job_7f2c" } }
```
- ไฟล์ซ้ำกับฉบับ ACTIVE (`fileSha256` เดียวกัน) → 409 `IMPORT_DUPLICATE_FILE`
- มีการนำเข้าที่ยังไม่ยืนยันของผู้ใช้อื่นอยู่ → อนุญาต (หลายคน preview ได้) แต่ confirm ได้ครั้งละหนึ่ง (§7.5)

### 7.3 `GET /roster/production-plans/imports/{importId}`
```jsonc
{
  "responseData": {
    "importId": 88, "status": "VALIDATED", "fileName": "Production_Plan_2Nov2026.xlsx",
    "rowCount": 47, "stationCodes": ["BKK", "DMK"], "effectiveLabel": "2026-11-02",
    "baseVersion": { "versionId": 11, "effectiveLabel": "2026-10-26" },
    "validation": [
      { "code": "SHEET_LAYOUT", "severity": "PASS" },
      { "code": "AIRLINE_CODE", "severity": "PASS", "params": { "matched": 47, "total": 47 } },
      { "code": "STATUS_VALUE", "severity": "PASS", "params": { "values": ["CURRENT", "DISCUSSING", "ON_HOLD", "SUSPENDED"] } },
      { "code": "AIRCRAFT_TYPE", "severity": "WARN", "autoFixed": true, "params": { "from": "A321Neo", "to": "A321neo", "rows": [12, 13] } },
      { "code": "REMARK_OUTSIDE_COLUMN", "severity": "WARN", "params": { "count": 6, "rows": [3, 8, 9, 21, 30, 44] } }
    ],
    "canConfirm": true,                                  // ไม่มี ERROR
    "diff": [
      { "kind": "NEW_CUSTOMER", "airlineCode": "HO", "airlineName": "Juneyao Airlines", "toStatus": "DISCUSSING",
        "aircraftTypeCode": "A320", "monthFrom": "2027-08", "after": 178, "unit": "FLIGHTS_PER_YEAR", "deltaFlights": 178 },
      { "kind": "STATUS_CHANGE", "airlineCode": "KY", "airlineName": "Kunming", "fromStatus": "DISCUSSING", "toStatus": "CURRENT",
        "monthFrom": "2027-02", "after": 660, "unit": "FLIGHTS_PER_YEAR", "deltaFlights": 0 },
      { "kind": "VOLUME_CHANGE", "airlineCode": "LJ", "airlineName": "Jin Air", "monthFrom": "2027-01",
        "before": 62, "after": 49, "unit": "FLIGHTS_PER_MONTH", "deltaFlights": -13, "aogMismatch": true }
    ],
    "aogComparison": [
      { "airlineCode": "LJ", "stationCode": "BKK", "month": "2027-01", "planFlights": 49, "aogFlights": 62, "diffPct": 21, "exceedsThreshold": true },
      { "airlineCode": "MH", "stationCode": "BKK", "month": "2027-01", "planFlights": 186, "aogFlights": 186, "diffPct": 0, "exceedsThreshold": false }
    ],
    "aogThresholdPct": 10,
    "impact": [ { "stationCode": "BKK", "position": "CS", "month": "2027-06", "aircraftTypeCode": "A320", "category": "B1", "requiredBefore": 38, "requiredAfter": 39, "delta": 1 } ]
  }
}
```
- `impact` = คำนวณแผนแบบ dry-run กับ DRAFT ล่าสุด (อาจคำนวณใน job เดียวกับการตรวจ)
- เทียบ AOG เฉพาะเดือนที่ระบบ AOG มีตารางบินรายเที่ยว · Discussing ไม่เทียบ

### 7.4 `POST /roster/production-plans/imports/{importId}/rows/search`
body: `{ "airlineCode?": "LJ", "stationCode?": "BKK", "month?": "2027-01", "airlineStatus?": [], "page": 1, "perPage": 100 }` → `ProductionPlanRow[]` (อ่านอย่างเดียว)

### 7.5 `POST /roster/production-plans/imports/{importId}/confirm`
```jsonc
// request
{ "note": "ฉบับ 2 พ.ย. · Juneyao เพิ่มเป็น Discussing", "acknowledgeWarnings": true }
// response
{ "responseData": { "versionId": 12, "status": "ACTIVE", "recalculation": { "jobId": "job_81aa", "planId": 32, "planVersion": 3, "createdNewVersion": true } } }
```
- ฐานเทียบเปลี่ยนไปแล้ว (มีคนยืนยันฉบับอื่นหลัง preview) → 409 `IMPORT_BASE_CHANGED` (ต้อง preview ใหม่)
- มี `WARN` แต่ไม่ส่ง `acknowledgeWarnings: true` → 422 `IMPORT_WARNINGS_NOT_ACKNOWLEDGED`
- สถานะไม่ใช่ `VALIDATED` → 409 `IMPORT_NOT_READY`
- Audit: ผู้นำเข้า เวลา ชื่อไฟล์ hash `changeSummary` และ diff ทั้งชุด
- หลังยืนยัน: แจ้ง Planner (และ Planning ของสถานีที่ `impact` ไม่เป็นศูนย์) · ★ Q10 แจ้ง Commercial เมื่อต่าง AOG > 10% หรือไม่

### 7.6 `POST /roster/production-plans/search` · `GET /{versionId}` · `GET /{versionId}/file`
- search body: `{ "from?": "2026-10-01", "to?": "...", "page": 1, "perPage": 20 }` → `ProductionPlanVersion[]` เรียงใหม่สุดก่อน
- `GET /{versionId}` = `ProductionPlanVersion` + `diff` (เทียบ `previousVersionId`) + `aogComparison` ณ เวลานำเข้า
- `/file` คืนไฟล์ต้นฉบับ (เก็บทุกฉบับ · ระยะเก็บ ★ Q20)

### 7.7 `GET /roster/production-plans/status`
```jsonc
{ "responseData": {
    "activeVersion": { "versionId": 12, "effectiveLabel": "2026-11-02", "importedAt": "2026-11-03T02:00:00Z" },
    "daysSinceLastImport": 33, "staleThresholdDays": 7, "isStale": true,
    "aogMismatchCount": 2
} }
```
- Job รายวันตรวจ `isStale` → แจ้ง Planner (Notification `template: "PRODUCTION_PLAN_STALE"`) ครั้งเดียวต่อรอบจนกว่าจะนำเข้าใหม่ — **สมมติฐาน** · เกณฑ์ 7 วันเก็บในกลุ่ม 6

---

## 8. สถานการณ์ what-if (หน้า 21a)

**หลัก:** "ทดลองทางเลือกก่อนตัดสินใจ · ไม่กระทบแผนจริงจนกว่าจะกดใช้" · เปรียบเทียบได้ถึง **4 ทางเลือก** รวมกะสองช่วง

```
DRAFT ─(save)─► SAVED ─(decide)─► PENDING_APPROVAL ─(approve)─► APPROVED ─(apply)─► APPLIED
                                         └─(reject)─► REJECTED ─(แก้แล้ว decide ใหม่)
APPROVED / APPLIED ─(เงื่อนไขทบทวนเป็นจริง หรือถึง reviewDate)─► REVIEW_DUE ─(decide ใหม่)─► PENDING_APPROVAL
ใดก็ได้ยกเว้น APPLIED ─(archive)─► ARCHIVED
```

### 8.1 Search / Get / Create / Update / Delete
- `POST /search` body: `{ "stationCodes?": ["HDY"], "status?": ["SAVED"], "q?": "", "page": 1, "perPage": 20 }` → รายการย่อ `{ scenarioId, title, stationCodes, periodFrom, periodTo, trigger.summary, status, decision?.optionLabel, decision?.followsRecommendation, reviewDate, appliedToPlanVersion }`
- `POST /roster/manpower-scenarios`
```jsonc
{
  "title": "HDY มีเที่ยวบินกลางคืนเพิ่ม",
  "stationCodes": ["HDY"], "periodFrom": "2027-07",
  "trigger": { "kind": "DEMAND_CHANGE",
               "demandDelta": { "flightsPerWeek": 6, "timeWindow": { "from": "20:00", "to": "06:00" } },
               "sourceText": "ตารางบินคาดการณ์จากฝ่ายพาณิชย์" },
  "options": [ /* 0–4 ScenarioOption (ไม่มี result) */ ],
  "seedOptions": true          // ให้ระบบสร้างทางเลือกตั้งต้น (คงกะ + OT · 2 กะ · เลื่อนกะ · กะสองช่วง) — สมมติฐาน
}
```
- `PUT` ส่ง `rowVersion` · แก้ได้เมื่อ `DRAFT|SAVED|REJECTED|REVIEW_DUE` · การแก้ทำให้ `evaluation.status = NONE` (ต้องประเมินใหม่)
- `DELETE` ได้เฉพาะ `DRAFT|SAVED` (soft) · อื่น ๆ ใช้ `POST /{id}/archive`

### 8.2 Options
- `POST /{scenarioId}/options` body = ScenarioOption · ครบ 4 แล้ว → 422 `SCENARIO_OPTION_LIMIT`
- กะสองช่วง: `shifts[].segments` มี 2 ช่วง (เช่น `13:00–16:00` + `19:00–01:00`) · server คำนวณ `netMinutes` ตามกติกาเดียวกับ `ShiftCode` (`00` §7.5) · ช่วงว่างไม่นับชั่วโมง ★ Q16
- ทางเลือกผสม: `kind: "COMBINED"` + `phases` อ้าง optionId อื่นในสถานการณ์เดียวกัน (ทางเลือกผสมนับรวมใน 4)

### 8.3 `POST /{scenarioId}/evaluate` (async)
```jsonc
// request
{ "optionIds": null }          // null = ทุกทางเลือก
// 202
{ "responseData": { "jobId": "job_9c1d", "scenarioId": 7 } }
```
ผล (`GET /{scenarioId}`) เติม `options[].result` และ `recommendedOptionId`

**วิธีประเมินต่อทางเลือก (ร่าง · ★ Q18)**
1. สร้าง demand: เที่ยวบินของสถานีในช่วง (Current + Discussing) + `demandDelta` → WorkSegment ตาม ManningStandard
2. `flightsOutsideShiftPerWeek` = จำนวน segment ที่ไม่อยู่ในช่วงกะใด ๆ ของทางเลือก (ต่อสัปดาห์เฉลี่ย)
3. `coveragePct` = segment ที่อยู่ในช่วงกะ ÷ segment ทั้งหมด × 100
4. `required` = สูตร §12.1 ด้วยรูปแบบกะของทางเลือก (+ `extraHeadcount`)
5. `otHoursPerMonth` = ชั่วโมงของ segment นอกกะ (+ เวลาเดินทาง / ขั้นต่ำการเรียกคน ★) × สัปดาห์ต่อเดือน
6. ความล้า: สร้างตารางตัวอย่าง 4 สัปดาห์ตามรูปแบบกะ + OT แล้วเรียก rule engine (`00` §4) · `fatigueNearMissPerMonth` = จำนวน item ที่ `actual` อยู่ภายใน X% ของ `required` (X ★)
7. `earliestStart` = เดือนปัจจุบัน + lead time (กลุ่ม 4) ถ้าต้องรับคน / type course · ไม่ต้อง → "ทันที"
8. **แนะนำ** = ทางเลือกที่ `coveragePct` สูงสุดและผ่านกฎความล้า แล้วเพิ่มคนน้อยที่สุด (ถ้าเท่ากัน OT น้อยกว่า) ★ Q18 ต้องตกลงลำดับเกณฑ์

### 8.4 `GET /{scenarioId}/timeline`
**Query:** `day=TYPICAL|PEAK` · `date?`
```jsonc
{ "responseData": {
    "stationCode": "HDY", "timezone": "Asia/Bangkok",
    "groundAircraft": [ { "hour": 21, "count": 2, "newFlights": 1 } ],          // 24 แถว · แท่งเข้ม = เที่ยวใหม่
    "options": [
      { "optionId": 1, "label": "A", "bands": [ { "start": "08:00", "end": "20:00", "kind": "SHIFT", "shiftCode": "D" },
                                                  { "start": "20:00", "end": "02:00", "kind": "OT_CALLOUT" } ] },
      { "optionId": 4, "label": "D", "bands": [ { "start": "08:00", "end": "20:00", "kind": "SHIFT", "shiftCode": "D" },
                                                  { "start": "13:00", "end": "16:00", "kind": "SHIFT", "shiftCode": "S", "segment": 1 },
                                                  { "start": "19:00", "end": "01:00", "kind": "SHIFT", "shiftCode": "S", "segment": 2 } ] }
    ]
} }
```

### 8.5 `POST /{scenarioId}/decide`
```jsonc
{
  "optionId": 1,
  "reason": { "code": "AWAITING_SCHEDULE_CONFIRMATION",
              "text": "ตารางบินกลางคืนของ HDY ยังเป็นการคาดการณ์ ฝ่ายพาณิชย์จะยืนยันได้ ก.ย. 2027" },
  "reviewConditions": [
    { "metric": "FLIGHTS_OUTSIDE_SHIFT_PER_WEEK", "stationCode": "HDY", "operator": "GT", "threshold": 4, "consecutiveMonths": 3 },
    { "metric": "OT_HOURS_PER_MONTH", "stationCode": "HDY", "operator": "GT", "threshold": 35 },
    { "metric": "FATIGUE_NEAR_MISS_PER_MONTH", "stationCode": "HDY", "operator": "GT", "threshold": 4 }
  ],
  "reviewDate": "2027-10-01",
  "rowVersion": 5
}
```
- ต้องประเมินแล้วและ input ไม่เปลี่ยนตั้งแต่ประเมิน (`inputsHash`) ไม่งั้น 409 `SCENARIO_NOT_EVALUATED`
- `optionId ≠ recommendedOptionId` และไม่มี `reason` → 422 `DECISION_REASON_REQUIRED`
- ต้องมี `reviewConditions` อย่างน้อย 1 ข้อ **หรือ** `reviewDate` — **สมมติฐาน**
- ผล: `status = PENDING_APPROVAL` · แจ้ง LM Manager · ★ Q19 ถ้าตามคำแนะนำยังต้องอนุมัติหรือไม่ (ต้นแบบแสดงปุ่ม "ส่งให้ LM Manager อนุมัติ" เสมอ → ไฟล์นี้ให้ต้องอนุมัติทุกกรณี)

### 8.6 `POST /{scenarioId}/approve` · `/reject`
body: `{ "comment?": "", "rowVersion": 6 }` · reject ต้องมี `comment` · ผู้เสนออนุมัติเองไม่ได้

### 8.7 `POST /{scenarioId}/apply`
```jsonc
// request
{ "targetPlanYear": 2027, "rowVersion": 7 }
// response
{ "responseData": { "planId": 32, "planVersion": 3, "jobId": "job_a01b",
                    "effects": ["PLAN_USES_OPTION_NUMBERS", "TAG_HIGH_OT_RISK"] } }
```
- ต้องเป็น `APPROVED` · สร้าง / อัปเดตแผน DRAFT (§4.1) ด้วยตัวเลขของทางเลือก · ถ้าทางเลือกเปลี่ยนรูปแบบกะ ระบบ **ไม่** สร้างรหัสกะใน settings ให้ (ต้นแบบ: "ไม่สร้างรูปแบบกะใหม่ในหน้าตั้งค่ากะ") แต่สร้าง override ของกลุ่ม 1 ในชุดสมมติฐาน DRAFT — **สมมติฐาน**
- ป้าย "ความเสี่ยง OT สูง" ติดกับ StationMonthFigure ของสถานี/เดือนที่เกี่ยวข้อง (`riskTags: ["HIGH_OT"]`)

### 8.8 การทบทวนอัตโนมัติ
- Job รายเดือน (หลังปิดเดือน · เสนอวันที่ 2 ของเดือน) คำนวณ metric ของ `reviewConditions` จากข้อมูลจริง (เที่ยวนอกกะจาก `01`, OT จากคำขอ OT `03`, near-miss จาก audit ของ rule engine)
- เงื่อนไขเป็นจริง หรือถึง `reviewDate` → `status = REVIEW_DUE` · แจ้ง Planner + LM Manager · บันทึก `triggeredAt`, `lastValue`

### 8.9 `GET /{scenarioId}/export?format=XLSX|PDF&lang=th|en`
คืนไฟล์ (ทางเลือก ผลประเมิน การตัดสินใจ เหตุผล เงื่อนไขทบทวน) · ไม่มีตัวเลขเงิน · ★ Q20 รูปแบบที่ผู้บริหารต้องการ

---

## 9. แผนกำลังคน (หน้า 22B ทุกสถานี · 22 สถานีเดียว)

### 9.1 `GET /roster/manpower-plans/{planId}/overview`
**Query:** `stationCodes=ALL|BKK,HKT` · `position=TOTAL|CS|MECH` (ปุ่ม CS + Mech / CS / Mech) · `from=2027-01` · `to=2027-12` · `includeLines=true` (แถวรายการแผนของสถานีที่กาง)
```jsonc
{
  "responseData": {
    "plan": { "planId": 31, "version": 2, "status": "PENDING_APPROVAL", "calcStatus": "UP_TO_DATE" },
    "months": ["2027-01", "2027-02", "...", "2027-12"],
    "stations": [
      {
        "stationCode": "BKK", "homeHeadcount": 57,          // "สังกัด 57"
        "rows": [
          { "position": "TOTAL", "cells": [ { "month": "2027-01", "available": 57, "required": 66, "gap": -9, "status": "SEVERE", "hasNamedNotes": false } ] },
          { "position": "CS", "cells": [ { "month": "2027-04", "available": 40, "required": 40, "gap": 0, "status": "OK", "hasNamedNotes": true, "hasPendingTransfer": false } ] },
          { "position": "MECH", "cells": [ "..." ] }
        ],
        "lineRows": [                                       // includeLines=true
          { "position": "CS", "kind": "HIRE", "editable": true,
            "cells": [ { "month": "2027-03", "value": 2, "lineIds": [501] }, { "month": "2027-10", "value": 2, "lineIds": [502] } ] },
          { "position": "CS", "kind": "ROTATE_IN", "editable": true,
            "cells": [ { "month": "2027-04", "value": 1, "counterpartStationCode": "HKT", "lineIds": [510] } ] },
          { "position": "CS", "kind": "TRANSFER", "editable": true,
            "cells": [ { "month": "2027-03", "value": -1, "counterpartStationCode": "HKT", "transferStatus": "PENDING_APPROVAL", "locked": false, "lineIds": [520] } ] }
        ]
      }
    ],
    "orgTotal": { "rows": [ { "position": "TOTAL", "cells": [ { "month": "2027-01", "available": 83, "required": 97, "gap": -14 } ] } ],
                  "rotateNetted": true }
  }
}
```
- `kind` ใน `lineRows`: `HIRE` · `TYPE_COURSE` · `ROTATE_IN` · `ROTATE_OUT` · `TRANSFER` (ค่าบวก = เข้า ลบ = ออก)
- SM: `stations` มีเฉพาะสถานีของตัวเอง · `orgTotal` คงอยู่ (★ Q3)

### 9.2 `GET /roster/manpower-plans/{planId}/stations/{stationCode}`
**Query:** `position=CS|MECH|TOTAL` · `range=NEXT_12M|YEAR|MULTI_YEAR` · `year=2027` (เมื่อ `YEAR`) · `from` / `to` (ทางเลือก)
`MULTI_YEAR` = 2027–2029 (36 เดือน · ปีหลังปีแผนเป็นการคาดการณ์ · ★ Q4)
```jsonc
{
  "responseData": {
    "stationCode": "BKK", "position": "CS", "range": "YEAR", "year": 2027,
    "kpis": {
      "peakRequired": { "value": 42, "month": "2027-12" },
      "worstGapNoAction": { "value": -9, "month": "2027-12" },
      "monthsShortAfterPlan": { "count": 4, "months": ["2027-01", "2027-02", "2027-03", "2027-12"] },
      "plannedAdditions": { "total": 8, "hire": 4, "typeCourse": 4 }
    },
    "rows": {                                        // แถวคำนวณ (ไม่แก้)
      "required":          [ { "month": "2027-01", "value": 36, "isForecast": false } ],
      "knownChange":       [ { "month": "2027-02", "value": 2, "items": [ { "code": "NEW_JOINER", "staffId": 301 } ] } ],
      "availableNoAction": [ { "month": "2027-01", "value": 33 } ],
      "gapBeforeAction":   [ { "month": "2027-01", "value": -3 } ],
      "gapAfterPlan":      [ { "month": "2027-01", "value": -3, "status": "SEVERE" } ]
    },
    "lineRows": [ /* เหมือน §9.1 · แถว HIRE / TYPE_COURSE / ROTATE_IN / ROTATE_OUT / TRANSFER */ ],
    "totals": { "requiredMax": 42, "knownChangeIn": 2, "knownChangeOut": -2, "availableEnd": 33,
                "gapWorst": -9, "hire": 4, "typeCourse": 4, "rotateInPersonMonths": 4, "rotateOutPersonMonths": 0,
                "monthsShortAfterPlan": 4 },
    "actionSummary": [
      { "kind": "HIRE", "quantity": 4, "byMonth": [ { "month": "2027-03", "quantity": 2 }, { "month": "2027-10", "quantity": 2 } ] },
      { "kind": "TYPE_COURSE", "quantity": 4, "byCourse": [ { "aircraftTypeCode": "A320NEO", "quantity": 2, "readyMonth": "2027-04" }, { "aircraftTypeCode": "B737MAX", "quantity": 2, "readyMonth": "2027-11" } ] },
      { "kind": "ROTATE_IN", "personMonths": 4, "from": [ { "stationCode": "HKT", "months": ["2027-04", "2027-05"] }, { "stationCode": "CNX", "months": ["2027-09", "2027-10"] } ] },
      { "kind": "UNRESOLVED", "months": ["2027-01", "2027-02", "2027-03", "2027-12"], "reasonCode": "ORG_WIDE_SHORTAGE" }
    ]
  }
}
```

### 9.3 `GET /roster/manpower-plans/{planId}/cells`
**Query:** `stationCode` · `position` · `month`
```jsonc
{ "responseData": {
    "stationCode": "BKK", "position": "CS", "month": "2027-04",
    "figure": { "available": 40, "required": 40, "gap": 0, "status": "OK" },
    "lines": [
      { "lineId": 520, "kind": "TRANSFER", "quantity": -1, "toStationCode": "HKT", "status": "PENDING_APPROVAL", "transferId": 44, "locked": false,
        "assignees": [ { "assigneeId": 1, "staffId": 1077, "employeeNo": "E1077", "nameTh": "ธนากร ส.", "status": "NAMED",
                         "detail": "สังกัด BKK → HKT · มีผล 1 มี.ค. 2027 · B1 B737" } ],
        "notes": [ { "noteId": 9, "text": "ต้องได้ station authorization และบัตรผ่าน HKT ก่อนเริ่มงาน", "authorId": 12, "authorRole": "PLANNER", "createdAt": "2026-11-18T03:00:00Z" } ],
        "impactCodes": [ { "code": "INCREASES_GAP", "params": { "stationCode": "BKK", "month": "2027-03", "delta": -1 } } ] },
      { "lineId": 503, "kind": "TYPE_COURSE", "quantity": 2, "status": "CONFIRMED", "aircraftTypeCode": "A320NEO", "engineCode": "PW1100G",
        "assignees": [ { "staffId": 182, "shortName": "Chakkrit K.", "detail": "จบหลักสูตร 20 มี.ค. · OJT ถึง 15 เม.ย." } ],
        "dependencies": [ { "code": "COMPANY_AUTH_REQUIRED", "owner": "QA" } ] },
      { "lineId": 501, "kind": "HIRE", "quantity": 2, "status": "PLANNED", "relation": "RELATED_PRIOR_MONTH",
        "assignees": [ { "assigneeId": 3, "status": "UNNAMED", "detail": "ตำแหน่งว่าง 2 อัตรา · B1 A320 family" } ] }
    ]
} }
```

### 9.4 `POST /roster/manpower-plans/{planId}/lines` · `PUT` · `DELETE`
```jsonc
// HIRE
{ "stationCode": "BKK", "position": "CS", "kind": "HIRE", "quantity": 2, "startMonth": "2027-03",
  "licenseCategory": "B1", "aircraftTypeCode": "A320", "dryRun": false }
// TYPE_COURSE (startMonth = เดือนพร้อมนับเป็น CS · ระบบเติมจากรอบหลักสูตรถ้าส่ง courseRoundId)
{ "stationCode": "BKK", "position": "CS", "kind": "TYPE_COURSE", "quantity": 2, "courseRoundId": 77, "aircraftTypeCode": "A320NEO" }
// ROTATE
{ "position": "CS", "kind": "ROTATE", "quantity": 1, "fromStationCode": "HKT", "toStationCode": "BKK",
  "startDate": "2027-04-01", "endDate": "2027-05-31", "staffId": 55 }
```
**Response:** `PlanLine` + `figuresAffected: StationMonthFigure[]` (ช่องที่เปลี่ยน · คำนวณ sync เฉพาะฝั่ง "มีอยู่") + `checkResult`
**ตรวจ (CheckResult · `gate: null`)**
| ruleCode | severity | เงื่อนไข |
|---|---|---|
| `ROTATE_SOURCE_SHORT` | WARN | สถานีต้นทางจะต่ำกว่าที่ต้องมีในเดือนนั้น |
| `ROTATE_DESTINATION_READINESS` | WARN | คนที่ระบุไม่มี station / customer authorization หรือบัตรผ่านที่ปลายทาง (gate 1–4 ของ `01`) |
| `ROTATE_CONTINUOUS_TOO_LONG` | WARN | คนเดิม rotate ต่อเนื่องเกินเกณฑ์กลุ่ม 6 (3 เดือน) |
| `LEAD_TIME_PASSED` | WARN | `mustStartBy` ผ่านไปแล้ว |
| `TYPE_COURSE_NO_SEAT` | WARN | รอบหลักสูตรที่นั่งไม่พอ |
| `SAME_STATION` | BLOCK | from = to |

- WARN บันทึกได้เมื่อส่ง `overrideReasons` (ตามข้อตกลง §4)
- แผนไม่ใช่ `DRAFT` → 409 `PLAN_VERSION_NOT_EDITABLE` · รายการ `locked` → 409 `PLAN_LINE_LOCKED`
- `kind: "TRANSFER"` สร้างผ่าน `/roster/staff-transfers` เท่านั้น (POST lines ด้วย TRANSFER → 400 `VALIDATION_FAILED`)
- การแก้รายการแผน **ไม่** สร้างเวอร์ชันแผนใหม่ (แก้ใน DRAFT) · Audit ทุกครั้ง

### 9.5 Assignees / Notes
- `POST /lines/{lineId}/assignees` `{ "staffId?": 182, "candidateName?": "...", "expectedStartDate?": "2027-03-01", "detail?": "..." }`
  - HR เพิ่ม / แก้ assignee ได้เฉพาะรายการ `HIRE` (ใส่ชื่อผู้สมัครและวันเริ่มงาน → สถานะ "ระบุชื่อแล้ว")
  - `staffId` ซ้ำในรายการอื่นที่ทับช่วงเวลา → WARN `STAFF_DOUBLE_PLANNED`
- `POST /lines/{lineId}/notes` `{ "text": "..." }` · แก้ / ลบได้เฉพาะผู้เขียน
- ข้อมูลส่วนบุคคล: ชื่อเต็มเห็นเฉพาะ PL, HR, LMM, SM◐ · บทบาทอื่นเห็น `shortName` (§16 PDPA)

### 9.6 `GET .../stations/{stationCode}/lead-times`
```jsonc
{ "responseData": [
  { "lineId": 501, "action": "HIRE", "quantity": 2, "position": "CS",
    "steps": [ { "key": "LEAD_TIME.RECRUIT_CS", "months": 2, "owner": "HR" }, { "key": "LEAD_TIME.ORIENTATION", "weeks": 3, "owner": "HR" }, { "key": "LEAD_TIME.OJT", "months": 1, "owner": "TRAINING" } ],
    "totalMonths": 3.7, "totalMonthsIfActual": 4.3,
    "readyMonth": "2027-03", "mustStartBy": "2026-12", "alert": "DUE_SOON" }        // NONE | DUE_SOON (≤ 4 สัปดาห์) | OVERDUE
] }
```
**สูตร:** `mustStartBy = readyMonth − Σ ระยะเวลาขั้นตอน` (ขั้นตอนที่ทำคู่ขนาน เช่น บัตรผ่าน ใช้ค่ามากที่สุดของกลุ่มคู่ขนาน) · type course ใช้รอบหลักสูตรจาก Training แทนระยะเวลา

### 9.7 Rotate suggestions
`GET .../stations/{stationCode}/rotate-suggestions?position=CS&from=&to=`
```jsonc
{ "responseData": [
  { "suggestionId": "s-2027-04-HKT", "fromStationCode": "HKT", "months": ["2027-04", "2027-05"], "quantity": 1,
    "status": "IN_PLAN", "reasonCodes": [ { "code": "SOURCE_LOW_SEASON_SURPLUS", "params": { "surplus": 1 } }, { "code": "HAS_TYPE_AND_CUSTOMER_AUTH" } ] },
  { "suggestionId": "s-2027-01-NONE", "months": ["2027-01", "2027-02", "2027-03"], "status": "NOT_POSSIBLE",
    "reasonCodes": [ { "code": "ORG_WIDE_SHORTAGE", "params": { "stations": ["HKT", "CNX", "KBV"] } } ] },
  { "suggestionId": "s-2027-12-HDY", "fromStationCode": "HDY", "months": ["2027-12"], "quantity": 1, "status": "NEW",
    "reasonCodes": [ { "code": "MISSING_CUSTOMER_AUTH", "params": { "airlineCode": "AIC" } } ] }
] }
```
- "ใส่ในแผน" = `POST /lines` แบบ ROTATE พร้อม `suggestionId` · "ไม่ใช้" = `POST .../rotate-suggestions/{suggestionId}/dismiss` `{ "reason?": "" }`
- หาส่วนเกิน: สถานีต้นทางที่ `gapAfterPlan ≥ 1` ในเดือนนั้น + ฤดูกาลต่ำ / ปกติ (กลุ่ม 2) + มีคนที่มีคุณสมบัติตรง

### 9.8 `GET /roster/manpower-plans/{planId}/export`
**Query:** `scope=ALL_STATIONS|STATION` · `stationCode?` · `position` · `from` · `to` (หรือ `range=MULTI_YEAR`) · `lang=th|en` · `includeNamedNotes=true|false`
คืนไฟล์ `.xlsx` (`Content-Disposition: attachment`) · ชีต: ตารางเดือน · รายการแผน · หมายเหตุระบุชื่อ · ระยะเวลานำ · สมมติฐานที่ใช้ (เวอร์ชัน) · ไม่มีคอลัมน์เงิน
- ช่วงยาว / ทุกสถานีหลายปีอาจใช้เวลานาน → ถ้าเกิน 10 วินาที server ตอบ 202 + `jobId` (type `EXPORT`) แล้วให้ดาวน์โหลดจาก `resultRef.fileUrl` — **สมมติฐาน**
- การส่งออกที่มีชื่อคนบันทึก audit (ข้อมูลส่วนบุคคล)

---

## 10. ย้ายถาวร (Permanent transfer)

### 10.1 สถานะ
```
PLANNED ─(submit · PL)─► PENDING_APPROVAL ─(LMM approve + HR approve)─► APPROVED ─(hr-order · HR)─► HR_ORDERED (ล็อก)
   ▲                         │ (LMM หรือ HR reject)                                                    │ (ถึง effectiveDate)
   └──(แก้ · PL)──── REJECTED ◄┘                                                                        ▼
PLANNED / PENDING / APPROVED ─(cancel · PL)─► CANCELLED              HR_ORDERED ─(revoke-order · HR)─► APPROVED     EFFECTIVE
```
- อนุมัติสองฝ่าย **คู่ขนาน** (ลำดับไม่บังคับ) — **สมมติฐาน** ★ Q5 · ครบทั้งสอง → `APPROVED` · ฝ่ายใดปฏิเสธ → `REJECTED`
- เมื่อ `HR_ORDERED`: `PlanLine.locked = true` (`lockedReason: "HR_ORDER_ISSUED"`) · แก้ / ลบ / ยกเลิกไม่ได้ (409 `PLAN_LINE_LOCKED` / `TRANSFER_LOCKED`) · รายการนี้ถูกคัดลอกไปทุกเวอร์ชันแผนถัดไปแบบล็อก
- เมื่อถึง `effectiveDate` (job รายวันตาม LT ของสถานีปลายทาง) → `EFFECTIVE` · การนับ "มีอยู่" ใช้สถานีใหม่ตั้งแต่เดือนของ `effectiveDate`

> **ขัดกับข้อตกลง §3.4:** สถานีสังกัด (`Staff.homeStationCode`) เป็นข้อมูลของ HR / Human OS ที่ roster อ่านอย่างเดียว แต่ §9 ของข้อกำหนดเขียนว่า "สถานีสังกัดเปลี่ยนตามวันที่มีผล" · ไฟล์นี้เสนอ: roster **ไม่เขียน** `homeStationCode` เอง · ใช้คำสั่ง HR ที่บันทึกในระบบเป็นค่าที่ใช้นับในแผนตั้งแต่ `effectiveDate` และตรวจกับ Human OS ทุกวัน (`humanOsSync.matchesOrder`) · ถ้า Human OS ยังไม่เปลี่ยนเกิน 1 วันหลังมีผล → สร้าง `DataIssue` (`issueCode: "HOME_STATION_MISMATCH"`) · ★ Q6 HR ออกคำสั่งในระบบ roster หรือใน Human OS (ถ้าใน Human OS → `hr-order` เป็นการซิงก์ ไม่ใช่การกรอก)

### 10.2 Request ตัวอย่าง
```jsonc
// POST /roster/staff-transfers  (dryRun ได้)
{ "staffId": 1077, "toStationCode": "HKT", "effectiveDate": "2027-03-01", "planId": 31,
  "reasonText": "HKT ขาด B1 B737 ระยะยาว", "dryRun": true }
// → { transfer (status PLANNED), impact[], readiness: CheckResult }

// POST /roster/staff-transfers/{id}/approve
{ "role": "HR", "comment": "", "rowVersion": 3 }          // ผู้ใช้มีทั้ง LMM และ HR → ต้องระบุ role · คนเดียวอนุมัติทั้งสองบทบาทไม่ได้ (★ Q5)

// POST /roster/staff-transfers/{id}/hr-order
{ "orderNo": "HR-2027-014", "orderDate": "2027-01-20", "effectiveDate": "2027-03-01", "attachmentId": 9001, "rowVersion": 4 }
```
- `effectiveDate` ใน `hr-order` ต่างจากแผน → อัปเดตรายการแผนให้ตรง (ก่อนล็อก) และ audit
- `revoke-order` ต้องมี `reason` · ได้เฉพาะก่อน `effectiveDate`

### 10.3 `GET /roster/staff-transfers/{transferId}/readiness`
CheckResult (ข้อตกลง §4) ด้วยด่านเดียวกับ assign ที่สถานีปลายทาง: ใบอนุญาต / type rating / company & customer authorization ของลูกค้าที่สถานีนั้น / station authorization / บัตรผ่านสนามบิน (ถ้ามีข้อมูล ★) · ผลไม่บล็อกการอนุมัติ แต่แสดงคู่กันและบันทึกใน audit ณ ตอนอนุมัติ

---

## 11. สมมติฐาน 6 กลุ่ม (หน้า 23-1 … 23-6)

### 11.1 หลัก
- ผูกกับ **ชุดสมมติฐานต่อปีแผน** (`AssumptionSet`) มีเวอร์ชัน · ชุด ACTIVE ใช้กับแผน DRAFT · แผนที่อนุมัติตรึง `assumptionSetVersion`
- **ทุกค่ามีเจ้าของ** (`ownerRole`) · ค่าแสดง 4 สถานะ: กรอกได้ · ระบบคำนวณ · แก้แล้วรอเจ้าของยืนยัน · ค่าจริงต่างจากที่ตั้งมาก
- กติกาเปลี่ยน → ตัวเลขย้อนหลังไม่เปลี่ยน · มีผลกับแผนเวอร์ชันถัดไป (23-5)
- ค่าจากระบบอื่น (รหัสกะ, รอบ type course, ค่าจริงของลา) อ่านอย่างเดียว (`editable: false`)

### 11.2 แคตตาล็อกค่า (key)
| กลุ่ม | key ตัวอย่าง | scope | หน่วย / ชนิด | เจ้าของ | ใช้ที่ |
|---|---|---|---|---|---|
| 1 SHIFT_PATTERN | `SHIFT_PATTERN.SHIFTS` (กะ + เวลา · อ่านจาก ShiftCode) | station | OBJECT | Planning | กราฟรายชั่วโมง, เที่ยวนอกกะ |
| | `SHIFT_PATTERN.ROTATION` (2D·2N·4 หยุด / 4 ทำ·4 หยุด) | station | OBJECT | Planning | |
| | `SHIFT_PATTERN.SHIFTS_PER_PERSON_WEEK` (3.5) | station | SHIFTS_PER_WEEK (derived จาก ROTATION) | ระบบคำนวณ | §12.1 |
| | `SHIFT_PATTERN.SHIFTS_PER_PERSON_YEAR` (182) | station | derived | ระบบคำนวณ | ฐาน % ของกลุ่ม 3 |
| | `SHIFT_PATTERN.HANDOVER_OVERLAP_MIN` (30 · ไม่นับเป็นกะเพิ่ม) | org | NUMBER | Planning | |
| | effective date ของรูปแบบ (เช่น HKT เปลี่ยน ต.ค. 2026) | station | `effectiveFrom` | Planning | |
| 2 DEMAND_DRIVER | `DEMAND.CONFIRMED_SCHEDULE` (ช่วงเดือน · แหล่ง SSIM / Excel / Portal) | org | OBJECT (อ่าน) | OCC · ลูกค้า | |
| | `DEMAND.FORECAST_GROWTH_PCT` (+5% จากเดือนเดียวกันปีก่อน) | org / station | PERCENT | Commercial | เดือนที่ยังไม่ยืนยัน |
| | `DEMAND.MANNING_STANDARD_REF` (38 กฎ) | org | OBJECT (อ่าน `01`/`06`) | Planning | |
| | `DEMAND.CONTRACT_EVENT` (สัญญาใหม่ / สิ้นสุด · ±เที่ยวต่อวัน) | station × month | OBJECT | Commercial | เหตุการณ์ในกราฟส่วนต่าง |
| | `DEMAND.SEASONALITY` (HIGH / NORMAL / LOW ต่อเดือน) | station | MONTH_ENUM_MAP | Planning · Commercial | ข้อเสนอ rotate |
| 3 ALLOWANCE | `ALLOWANCE.VACATION` (6) · `SICK` (10 / 16) · `BUSINESS` (3) · `PUBLIC_HOLIDAY` (รอ HR) · `RECURRENT_TRAINING` (20→26 / 14) · `OTHER` (11) | position (+ station ★) | DAYS_PER_PERSON_YEAR | HR / Training | §12.1 |
| | `ALLOWANCE.TOTAL` · `%` | position | derived | ระบบคำนวณ | |
| | `ALLOWANCE.LONG_ABSENCE_RULE` (ลาคลอด ลาบวช เกณฑ์ทหาร type course → หักรายคน) | org | OBJECT | HR · Training | "มีอยู่" รายเดือน |
| 4 LEAD_TIME | `LEAD_TIME.RECRUIT_CS` (2 ด.) · `RECRUIT_MECH` (1.5 ด.) · `ORIENTATION` (3 สัปดาห์) · `AIRPORT_PASS` (2 สัปดาห์ · คู่ขนาน) · `TYPE_COURSE` (ตามรอบ) · `OJT` (1 ด.) · `COMPANY_AUTH` (2 สัปดาห์) · `CUSTOMER_AUTH` (1 ด.) | org | MONTHS / WEEKS + `parallelWith?` | HR / Training / QA / ประสานสนามบิน | §9.6 |
| | `LEAD_TIME.COURSE_ROUNDS` (รอบ + ที่นั่งว่าง) | course | OBJECT (อ่านจาก Training) | Training | |
| 5 COUNTING_RULE | `COUNT.DUAL_ROLE` = `PRIMARY_POSITION` · `COUNT.ROTATE` = `HEADCOUNT_HOME_READINESS_DEST` · `COUNT.LONG_LEAVE_OVER_30D` = `EXCLUDE_DURING_LEAVE` · `COUNT.PROBATION` = `AS_MECH` · `COUNT.AMEL_WITHOUT_AUTH` = `AS_MECH_CS_PIPELINE` · `COUNT.RESIGNED` = `UNTIL_LAST_DAY` | org | ENUM | HR · Planning | ทุกตัวเลข "มีอยู่" |
| 6 ALERT_THRESHOLD | `ALERT.TIGHT_MARGIN` (1 คน) · `ALERT.SEVERE_SHORTAGE` (3 คน) · `ALERT.ROTATE_CONTINUOUS_MONTHS` (3) · `ALERT.LEAD_TIME_ADVANCE_WEEKS` (4) · `ALERT.ACTUAL_DEVIATION_PCT` (10%) · `ALERT.ASSUMPTION_REVIEW_MONTHS` (12) · `ALERT.SINGLE_SHIFT_OUTSIDE_FLIGHTS_PER_WEEK` (4) · `ALERT.TRAINING_EXPIRY_DAYS` (45) · `ALERT.SMS_EXPIRY_DAYS` (30) · `ALERT.TYPE_RATING_EXPIRY` (ตามใบรับรอง) | org | NUMBER + `recipients[]` | Planning (ค่า) | สีพอ / ตึง / ขาด · แจ้งเตือน |
| | เพิ่มในไฟล์นี้: `ALERT.PRODUCTION_PLAN_STALE_DAYS` (7) · `ALERT.AOG_MISMATCH_PCT` (10) · `ALERT.TREND_CHANGE_PCT` (10) | org | NUMBER | Planning | §6, §7 — **สมมติฐาน** |

> หมายเหตุ: เกณฑ์อบรม 45 วัน / SMS 30 วันใช้ในโมดูล `04` (ติดตามคุณสมบัติ) ด้วย · ควรเป็นค่าเดียวกัน (อ่านจากกลุ่ม 6) ★ Q21

### 11.3 `GET /roster/manpower-assumptions`
**Query:** `planYear=2027` · `assumptionSetId?`
```jsonc
{ "responseData": {
    "set": { "assumptionSetId": 5, "planYear": 2027, "version": 2, "status": "ACTIVE", "usedByPlan": { "planId": 31, "version": 2, "status": "PENDING_APPROVAL" } },
    "groups": [
      { "group": "SHIFT_PATTERN", "itemCount": 6, "itemUnit": "STATIONS", "ownerRoles": ["PLANNING"], "badges": [ { "code": "SINGLE_SHIFT_STATIONS", "params": { "stations": ["HDY", "KBV", "CEI"] } } ] },
      { "group": "DEMAND_DRIVER", "itemCount": 5, "ownerRoles": ["PLANNING", "COMMERCIAL"], "badges": [ { "code": "FORECAST_MONTHS", "params": { "from": "2027-07", "to": "2027-12" } } ] },
      { "group": "ALLOWANCE", "itemCount": 7, "ownerRoles": ["HR", "TRAINING"], "badges": [ { "code": "PENDING_CONFIRMATION", "params": { "count": 2 } }, { "code": "ACTUAL_DEVIATES", "params": { "count": 1 } } ] },
      { "group": "LEAD_TIME", "itemCount": 8, "ownerRoles": ["HR", "TRAINING", "QA"], "badges": [ { "code": "ACTUAL_LONGER", "params": { "count": 2 } } ] },
      { "group": "COUNTING_RULE", "itemCount": 6, "ownerRoles": ["HR", "PLANNING"], "badges": [] },
      { "group": "ALERT_THRESHOLD", "itemCount": 10, "ownerRoles": ["PLANNING"], "badges": [ { "code": "NOT_REVIEWED", "params": { "months": 14 } } ] }
    ]
} }
```

### 11.4 `GET /roster/manpower-assumptions/groups/{group}`
**Query:** `planYear` · `stationCode?` (`ใช้กับ: ทุกสถานี ▾`) · `position?`
Response: `{ group, description, ownerRoles, lastReviewedAt, values: AssumptionValue[], extras, usage: string[] (รหัส "ใช้ในส่วนไหนของแผน"), history: AssumptionChange[] (5 รายการล่าสุด) }`
- `extras` ตามกลุ่ม: กลุ่ม 3 → `baseShiftsPerYear: 182`, `longAbsences: [{ type: "MATERNITY"|"ORDINATION"|"MILITARY"|"TYPE_COURSE", countInYear, source }]` · กลุ่ม 4 → `courseRounds[]`, `totalLeadTimeNewCs: { setMonths: 3.7, actualMonths: 4.3 }` · กลุ่ม 2 → `seasonality: { [stationCode]: { "2027-01": "HIGH" } }`

### 11.5 `POST /roster/manpower-assumptions/changes`
```jsonc
// request
{ "assumptionSetId": 5,
  "items": [ { "valueId": 301, "newValue": 26, "reason": "ปี 2026 มี neo differences และ recurrent ชนกัน" } ],
  "dryRun": true }
// response (dryRun)
{ "responseData": {
    "status": "PREVIEW",
    "derived": [ { "key": "ALLOWANCE.TOTAL", "position": "CS", "before": 69, "after": 75, "beforePct": 38, "afterPct": 41 } ],
    "impact": [ { "stationCode": "BKK", "position": "CS", "requiredBefore": 36, "requiredAfter": 37, "delta": 1 },
                { "stationGroup": ["HKT", "CNX"], "position": "CS", "requiredBefore": 14, "requiredAfter": 14, "delta": 0 },
                { "stationCode": "ORG", "position": "CS", "requiredBefore": 55, "requiredAfter": 56, "delta": 1 } ],
    "requiresOwnerConfirmation": true, "ownerRole": "TRAINING",
    "willCreatePlanVersion": 3
} }
```
- `dryRun: false`:
  - ผู้ส่งมีบทบาทเจ้าของค่าทุกข้อ (เช่น Planner แก้ค่าของ PLANNING) → มีผลทันที (`status: CONFIRMED`) → แผน STALE / สร้างเวอร์ชันใหม่ (§4.1) + job คำนวณ
  - ไม่ใช่เจ้าของ → `AssumptionChange` สถานะ `PENDING_OWNER_CONFIRMATION` · ค่าแสดง "แก้แล้ว รอเจ้าของยืนยัน" · แจ้งบทบาทเจ้าของ
  - คำขอหนึ่งรายการต้องมีเจ้าของเดียว (ค่าต่างเจ้าของ → แยกคำขอ · 400 `VALIDATION_FAILED` `MIXED_OWNERS`) — **สมมติฐาน**
- ค่าที่มี `pendingChangeId` อยู่แล้ว → 409 `ASSUMPTION_CHANGE_PENDING`
- ค่า `editable: false` → 409 `READ_ONLY_SOURCE`
- กลุ่ม 5 (COUNTING_RULE) มีผลกับแผนเวอร์ชันถัดไปเสมอ แม้แผนปัจจุบันเป็น DRAFT — **สมมติฐาน** (ตามข้อความ 23-5)

### 11.6 `POST /roster/manpower-assumption-changes/{changeId}/confirm` · `/reject`
body: `{ "comment?": "", "rowVersion": 1 }` · ผู้ยืนยันต้องมีบทบาท `ownerRole` และไม่ใช่ผู้เสนอ · confirm → ค่าใหม่มี `effectiveFrom` = วันที่ยืนยัน (หรือที่ระบุ ★ Q22) · response มี `resultingPlanId` + `jobId`

### 11.7 `POST /roster/manpower-assumptions/groups/{group}/review`
body: `{ "assumptionSetId": 5, "comment?": "ค่ายังใช้ได้" }` → ตั้ง `lastReviewedAt` ของทุกค่าในกลุ่ม · รีเซ็ตป้าย "ไม่ได้ทบทวน n เดือน" · ผู้เรียกต้องเป็นหนึ่งใน `ownerRoles` ของกลุ่ม

### 11.8 `POST /roster/manpower-assumption-sets`
`{ "planYear": 2028, "copyFromSetId": 5 }` → ชุดใหม่ `DRAFT` · ★ Q22 ใครเปิดใช้ชุดปีใหม่ (Planner?)

### 11.9 ค่าจริง (actual)
Job รายเดือนคำนวณ `actual` (เฉลี่ยย้อนหลัง 12 เดือน — **สมมติฐาน**): ลาป่วย / ลากิจ จาก Human OS · อบรมจาก Training · ระยะเวลาสรรหา / auth จาก HR / QA (★ Q23 แหล่งข้อมูลจริงของ lead time) · `deviationPct = |actual − value| ÷ value × 100` > `ALERT.ACTUAL_DEVIATION_PCT` → ป้าย + แจ้งเจ้าของค่า

---

## 12. กติกาการคำนวณ

### 12.1 "ต้องมี" (required) ต่อ สถานี × ตำแหน่ง × เดือน
ตามต้นแบบหน้า 21 (ค่าที่ข้อกำหนดกำหนดไว้) :

```
1) เที่ยวที่นับ   F(s, m) = เที่ยว (การจอด) ของสถานี s เดือน m
                   airlineStatus ∈ {CURRENT, DISCUSSING} (§5.1) · serviceStatus ≠ NOT_SERVICED · ไม่นับ CANCEL
                   แหล่ง: ตารางบิน AOG (เดือนที่ยืนยัน) → Production Plan → คาดการณ์ (กลุ่ม 2) ★ Q7
2) ช่วงงาน        WorkSegment ต่อเที่ยวตาม ManningStandard (b1, b2, mech + receive/release window · จอดข้ามคืน = 2 ช่วง)
3) ตำแหน่งต่อกะ   P(shift) = max ของจำนวน segment ที่ทับกันในช่วงเวลากะนั้น ใน "สัปดาห์ตัวแทน" ของเดือน   ★ Q14
                   CS ใช้ b1 + b2 (เมื่อต้องใช้ B1 + B2 พร้อมกันนับเป็น 2 · §12 ของข้อกำหนด) · Mech ใช้ mech
                   positionsPerDay = Σ P(shift)                          (BKK CS: D 6 + N 7 = 13)
4) คนประจำ        rosterStaff = ⌈ positionsPerDay × 7 ÷ shiftsPerPersonPerWeek ⌉   (13 × 7 ÷ 3.5 = 26)
                   shiftsPerPersonPerWeek จากกลุ่ม 1 (2D·2N·4 หยุด → 4 ใน 8 วัน → 3.5)
5) ค่าเผื่อ       allowancePct = Σ วันค่าเผื่อ (กลุ่ม 3 · ต่อตำแหน่ง) ÷ shiftsPerPersonPerYear (182)
                   (CS: 69 ÷ 182 = 37.9% ≈ 38%)
6) ต้องมี          required = round( rosterStaff × (1 + allowancePct) )   (26 × 1.38 = 35.88 → 36 · Mech 22 × 1.38 = 30.36 → 30)
```
**ข้อสังเกตจากต้นแบบ (ต้องยืนยัน):**
- การปัดเศษ: ต้นแบบได้ Mech = 30 จาก 30.36 → ใช้ **ปัดตามปกติ** ไม่ใช่ปัดขึ้น · ★ Q11 (ปัดขึ้นปลอดภัยกว่า)
- ต้นแบบหน้า 21 ใช้ +38% ทั้ง CS และ Mech แต่หน้า 23-3 มีค่าเผื่อแยกต่อตำแหน่ง (CS 69→75 วัน · Mech 50→69 วัน) และตัวเลขรวมในตาราง (56 / 50 วัน, 30.8% / 27.5%) ไม่ตรงกับข้อความสรุป (69 → 75 วัน, 38% → 41%) ★ Q12
- การ์ดหน้า 21 เขียนว่า "ค่าเฉลี่ย 12 เดือน" → ไม่ชัดว่าใช้ค่าที่ตั้ง หรือค่าจริง 12 เดือน ★ Q12
- โค้ดเดิมใน frontend (`lib/roster/manpower.ts` · `reliefFactor`) ใช้สูตร **หาร** `workDaysPerYear ÷ (workDaysPerYear − วันขาด)` (69 วัน → ×1.61) ไม่ใช่สูตร **คูณ** `1 + %` ของต้นแบบ (×1.38) · ผลต่างมาก ★ Q11
- วันหยุดนักขัตฤกษ์นับเป็นค่าเผื่อเฉพาะเมื่อได้หยุดชดเชย ★ (รอ HR · §9 ของข้อกำหนด)

### 12.2 "มีอยู่" (available)
```
availableNoAction(s, p, m) = headcount ตามสังกัด ณ snapshot (Human OS)
                             + knownChange สะสมถึงเดือน m:
                               + พนักงานใหม่ที่มีวันเริ่มงานแล้ว (HR)
                               − ลาออก (นับถึงวันสุดท้าย · หักตั้งแต่เดือนถัดไป · กลุ่ม 5)
                               − ลาระยะยาว > 30 วัน / ลาคลอด / บวช / เกณฑ์ทหาร ตามช่วงวันที่ (เฉพาะเดือนที่ลา)
                               − type course ตามรอบหลักสูตรรายคน (Training)
                               ± ย้ายถาวรที่ HR_ORDERED ตาม effectiveDate
availableAfterPlan        = availableNoAction + HIRE (ตั้งแต่ startMonth) + TYPE_COURSE (ตั้งแต่เดือนพร้อม · CS เท่านั้น)
                             + ROTATE_IN − ROTATE_OUT (เฉพาะเดือนในช่วง) ± TRANSFER ที่ยังไม่ล็อก (ตั้งแต่ effectiveDate)
gap                        = available − required
```
- headcount นับคนครั้งเดียวตามตำแหน่งหลัก (กลุ่ม 5 `COUNT.DUAL_ROLE`) · `TOTAL` = CS + MECH ของคนไม่ซ้ำ
- rotate: headcount นับที่สังกัด · ตาราง "มีอยู่หลังดำเนินการ" นับที่ปลายทาง (ความพร้อม) — ตาม `COUNT.ROTATE` · ★ Q24 การ์ดหน้า 21 "มีอยู่ (ตามสังกัด)" ไม่รวม rotate แต่ตาราง 22B รวม → ต้องแสดงป้ายต่างกัน
- ทดลองงาน / Mech ที่มี AMEL แต่ยังไม่มี auth นับเป็น Mech · แสดงใน "pipeline ของ CS" (summary `capabilityShortages` / `gap-actions`)
- เดือนไม่ใช่ทั้งเดือน (เริ่มกลางเดือน) → ★ Q25 นับทั้งเดือน / นับตามสัดส่วน / นับตั้งแต่เดือนถัดไป (เสนอ: เริ่มวันที่ 1–15 นับเดือนนั้น)

### 12.3 สถานะสี
`OK` gap > TIGHT_MARGIN · `TIGHT` 0 ≤ gap ≤ TIGHT_MARGIN (1) · `SHORT` −SEVERE (−3) < gap < 0 · `SEVERE` gap ≤ −SEVERE · ★ Q26 "ตึง เหลือเกินขั้นต่ำไม่เกิน 1 คน" หมายถึง gap ∈ {0, 1} หรือ {1}

### 12.4 ขาดทั้งองค์กร vs ขาดเฉพาะสถานี
```
orgGap(p, m)  = Σ_s availableAfterPlan(s, p, m) − Σ_s required(s, p, m)     (rotate / transfer หักล้างเป็น 0)
shortageType  = ORG_WIDE     ถ้า orgGap < 0               → ต้องรับคน / type course (rotate ไม่ช่วย)
              = STATION_ONLY ถ้า orgGap ≥ 0 แต่มีสถานี gap < 0 → แก้ด้วย rotate ได้ (ถ้าคุณสมบัติตรง)
```

### 12.5 Capability (ต่อแบบเครื่อง)
- `capable(s, type, engine, cat, m)` = จำนวน CS ที่มี type rating + company authorization ที่ valid ณ เดือนนั้น (QA) — คนหนึ่งนับได้หลายแบบ
- `requiredMin(type, cat)` = ★ Q27 ข้อกำหนดไม่ได้กำหนด (เสนอ: P(shift) สูงสุดของ segment ที่ต้องการ type นั้น × จำนวนกะต่อวัน × 7 ÷ shiftsPerPersonPerWeek)
- เทียบขั้นต่ำ 3 แบบ: B1 · B2 · คนรวมเมื่อต้องใช้ B1 + B2 พร้อมกัน (§12 ของข้อกำหนด) · คน (ไม่ซ้ำ) = B1 + B2 − มีทั้งคู่

### 12.6 CS ทำแทน Mech
`hours` = Σ ชั่วโมงของ Assignment `role: CS_AS_MECH`, `level: ACTUAL` ในเดือน · `fteEquivalent = hours ÷ fteBasisHoursPerMonth` ★ Q13 (ต้นแบบ 42 ชม. ≈ 0.3 อัตรา → ฐานประมาณ 140 ชม./เดือน ซึ่งไม่ตรงกับ 182 กะ × 12 ชม. ÷ 12 = 182 ชม.)

---

## 13. งาน async และการคำนวณใหม่

| Job | เมื่อไร | งาน | ผล |
|---|---|---|---|
| `VALIDATE_IMPORT` | อัปโหลดไฟล์ | อ่านไฟล์ ตรวจรูปแบบ diff เทียบ AOG impact (dry-run) | `ProductionPlanImport.status` |
| `RECALCULATE_PLAN` | ยืนยันนำเข้า · ยืนยันสมมติฐาน · ใช้สถานการณ์ · กด recalculate · ซิงก์ Human OS รายวัน (เฉพาะ "มีอยู่") | สร้าง WorkSegment ทั้งปี × ทุกสถานี → required · available · ตาราง | `ManpowerPlan.calcStatus` |
| `EVALUATE_SCENARIO` | กดประเมิน | ตาม §8.3 | `options[].result` |
| `EXPORT` | ส่งออกช่วงยาว | สร้าง xlsx | `resultRef.fileUrl` |
| (ตั้งเวลา) รายวัน | 01:00 UTC — **สมมติฐาน** | Production Plan stale · transfer EFFECTIVE · ตรวจ Human OS vs คำสั่ง HR · lead time ใกล้ครบ | Notification / DataIssue |
| (ตั้งเวลา) รายเดือน | วันที่ 2 | ค่าจริงของสมมติฐาน · เงื่อนไขทบทวนสถานการณ์ · สมมติฐานไม่ได้ทบทวน | ป้าย + Notification |

- frontend poll `GET /roster/manpower-jobs/{jobId}` ทุก 2–3 วินาที (หรือรับ event ถ้ามี WebSocket ★)
- ระหว่าง `CALCULATING` ข้อมูลเดิมยังอ่านได้ (แสดงป้าย "กำลังคำนวณ") · เขียนรายการแผนได้ แต่ `figuresAffected` คำนวณเฉพาะฝั่ง "มีอยู่"
- เรียก recalculate ซ้ำขณะกำลังคำนวณ → 409 `JOB_IN_PROGRESS` พร้อม `jobId` เดิม
- รายการแผน (HIRE / ROTATE …) คำนวณ sync เพราะไม่กระทบ "ต้องมี"

---

## 14. Audit

บันทึกตาม `00` §3.3 ทุกการเขียน โดยเฉพาะ:

| entity | action | เก็บเพิ่ม |
|---|---|---|
| `ProductionPlanVersion` | `IMPORT_CONFIRMED` | ชื่อไฟล์ · hash · changeSummary · diff · AOG mismatch · หมายเหตุ |
| `ManpowerPlan` | `CREATED` · `SUBMITTED` · `APPROVED` · `REJECTED` · `RECALCULATED` | inputs (เวอร์ชันสมมติฐาน / Production Plan) |
| `PlanLine` | `CREATED` · `UPDATED` · `DELETED` · `LOCKED` | before / after · CheckResult · overrideReasons |
| `PlanAssignee` / `PlanNote` | `CREATED` · `UPDATED` · `DELETED` | |
| `ManpowerScenario` | `DECIDED` · `APPROVED` · `REJECTED` · `APPLIED` · `REVIEW_TRIGGERED` | ทางเลือกที่เลือก · ตามคำแนะนำหรือไม่ · เหตุผล · เงื่อนไขทบทวน · ผลประเมินทุกทางเลือก ณ เวลานั้น |
| `StaffTransfer` | ทุกการเปลี่ยนสถานะ | approvals · hrOrder · readiness CheckResult |
| `AssumptionValue` / `AssumptionChange` | `PROPOSED` · `CONFIRMED` · `REJECTED` · `REVIEWED` | old / new · impact · ผู้ยืนยัน |
| Export | `EXPORTED` | scope · มีชื่อคนหรือไม่ |

---

## 15. รหัส error (เพิ่มจาก `00` §6)

| HTTP | errorCode | ความหมาย |
|---|---|---|
| 409 | `PLAN_VERSION_NOT_EDITABLE` | แผนไม่ใช่ DRAFT |
| 409 | `PLAN_LINE_LOCKED` | รายการแผนล็อกจากคำสั่ง HR |
| 409 | `DRAFT_PLAN_EXISTS` | มี DRAFT ของปีนั้นอยู่แล้ว (สร้างแผนใหม่) |
| 409 | `JOB_IN_PROGRESS` | มีการคำนวณ / ประเมินอยู่ |
| 409 | `IMPORT_NOT_READY` | การนำเข้ายังไม่ VALIDATED |
| 409 | `IMPORT_BASE_CHANGED` | ฉบับฐานเปลี่ยนหลัง preview |
| 409 | `IMPORT_DUPLICATE_FILE` | ไฟล์เดียวกับฉบับปัจจุบัน |
| 422 | `IMPORT_INVALID_FORMAT` | ไฟล์ผิดรูปแบบจนอ่านไม่ได้ (ไม่ใช่ xlsx / ไม่มีชีตข้อมูล) |
| 422 | `IMPORT_WARNINGS_NOT_ACKNOWLEDGED` | มีข้อเตือนที่ยังไม่รับทราบ |
| 422 | `SCENARIO_OPTION_LIMIT` | ทางเลือกเกิน 4 |
| 409 | `SCENARIO_NOT_EVALUATED` | ยังไม่ประเมิน / input เปลี่ยนหลังประเมิน |
| 422 | `DECISION_REASON_REQUIRED` | ไม่ตามคำแนะนำแต่ไม่มีเหตุผล |
| 409 | `SCENARIO_INVALID_STATE` | action ไม่ตรงสถานะ |
| 409 | `TRANSFER_INVALID_STATE` | action ไม่ตรงสถานะ |
| 409 | `TRANSFER_LOCKED` | แก้ / ยกเลิกหลังคำสั่ง HR |
| 409 | `TRANSFER_ALREADY_EXISTS` | คนนี้มีแผนย้ายที่ยังไม่จบ |
| 403 | `APPROVAL_ROLE_ALREADY_USED` | คนเดียวอนุมัติทั้งสองบทบาท |
| 409 | `ASSUMPTION_CHANGE_PENDING` | ค่ามีคำขอแก้รอยืนยันอยู่ |
| 403 | `NOT_ASSUMPTION_OWNER` | ยืนยัน / ทบทวนโดยไม่ใช่เจ้าของค่า |

ใช้ของเดิม: `VALIDATION_FAILED` · `FORBIDDEN` · `SELF_APPROVAL_NOT_ALLOWED` · `VERSION_CONFLICT` · `READ_ONLY_SOURCE` · `OVERRIDE_REASON_REQUIRED` (WARN ของรายการแผน) · `RULE_BLOCKED` · `UPSTREAM_UNAVAILABLE` (AOG / Human OS)

---

## 16. คำถามที่ยังเปิด

★ = ต้องได้คำตอบก่อนพัฒนาโมดูลนี้

| # | หัวข้อ | คำถาม | ถามใคร |
|---|---|---|---|
| Q1 ★ | บทบาท LM Manager | LM Manager เป็นบทบาท SSO ใหม่ หรือแมปกับ Executive / Station Manager? (ไม่อยู่ในรายการ 9 บทบาทของข้อตกลง §3.1) | ผู้บริหาร · IT |
| Q2 ★ | อนุมัติแผน | แผนกำลังคน (ทั้งแผน) ต้องอนุมัติหรือไม่ ใครอนุมัติ · ต้นแบบแสดง "ร่าง v2 · รออนุมัติ" แต่ §4 ระบุเฉพาะ "HR อนุมัติแผนย้าย" | ผู้บริหาร |
| Q3 | SM เห็นอะไร | Station Manager เห็นยอดรวมองค์กร / สถานีอื่นในหน้า 22B หรือไม่ | Planning |
| Q4 ★ | หลายปี | แผน 2028–2029 เป็นการคาดการณ์ของแผน 2027 หรือเป็นแผนแยกที่อนุมัติแยก · ใช้ demand อะไรสำหรับปีที่ไม่มี Production Plan | Planning · Commercial |
| Q5 ★ | อนุมัติย้าย | LM Manager กับ HR อนุมัติตามลำดับหรือคู่ขนาน · คนที่มีทั้งสองบทบาทอนุมัติครั้งเดียวได้หรือไม่ | HR |
| Q6 ★ | คำสั่ง HR | คำสั่งย้ายออกใน Human OS (roster ซิงก์) หรือ HR กรอกใน roster · ใครเปลี่ยนสถานีสังกัดใน Human OS และเมื่อไร | HR · IT |
| Q7 ★ | แหล่ง demand | ลำดับแหล่งเที่ยวบินต่อเดือน: AOG (ยืนยัน) / Production Plan / คาดการณ์ +5% · สถานะ PLANNING นับหรือไม่ (§5.1 นับ Current + Discussing เท่านั้น) | Planning · Commercial |
| Q8 ★ | แม่แบบไฟล์ | คอลัมน์ของ Production Plan · ตัวเลขเป็น "เที่ยว (การจอด)" หรือ "ขา" · รายเดือนหรือรายวัน · มีแบบเครื่อง / ประเภทงาน / เครื่องยนต์หรือไม่ | Commercial |
| Q9 | กำลังคนในไฟล์ | ไฟล์ Production Plan มีคอลัมน์ CS / Mech (ต้นแบบ "Mech บางเดือนประมาณ") หรือ headcount ในแนวโน้มมาจาก Human OS + แผน | Commercial · Planning |
| Q10 ★ | ระบบ AOG | API หรือไฟล์ · LT หรือ UTC · ETA / ATA · ประเภทงานและเครื่องยนต์ · รหัสตรงกับ QA (§9) · แจ้ง Commercial ด้วยเมื่อต่าง > 10% หรือไม่ | เจ้าของระบบ AOG |
| Q11 ★ | สูตรค่าเผื่อ / ปัดเศษ | ใช้ `× (1 + %)` (ต้นแบบ) หรือ `÷ (1 − วันขาด/วันทำงาน)` (โค้ดเดิม) · ปัดขึ้นหรือปัดตามปกติ | Planning · HR |
| Q12 ★ | ค่าเผื่อที่ใช้ | ใช้ค่าที่ตั้ง หรือค่าจริงเฉลี่ย 12 เดือน · ค่าเผื่อแยก CS / Mech หรือค่าเดียว · ต่อสถานีได้หรือไม่ · ตัวเลขรวมในต้นแบบ 23-3 ไม่ตรงกัน | Planning · HR · Training |
| Q13 | CS ทำแทน Mech | ฐานชั่วโมงต่อ 1 อัตรา (FTE) ต่อเดือน | HR · Planning |
| Q14 ★ | สัปดาห์ตัวแทน | "สัปดาห์ทั่วไป" ของเดือนคือ สัปดาห์ที่มีเที่ยวมากสุด / เฉลี่ย / percentile · ใช้ peak ต่อกะของวันไหน | Planning |
| Q15 | คนในกะ | กราฟรายชั่วโมงเทียบกับตำแหน่งที่คำนวณ หรือคนในตารางเข้างานจริง | Planning |
| Q16 ★ | กะสองช่วง | ช่วงว่างนับชั่วโมงหรือไม่ · OT ของกะเกิน 8–9 ชม. (§12 ★ HR / ฝ่ายกฎหมาย) | HR · กฎหมาย |
| Q17 | แนวทางปิดช่องว่าง | ชุดกฎที่ระบบเสนอ (auth, ปรับกะ, OT, รับคน, ลดค่าเผื่อ) และลำดับ | Planning |
| Q18 ★ | ประเมิน what-if | สูตร OT คาดการณ์ · นิยาม "เกือบติดกฎความล้า" · เกณฑ์เลือกทางเลือกที่แนะนำ | Planning · QA |
| Q19 | อนุมัติการตัดสินใจ | ถ้าเลือกตามคำแนะนำ ต้องให้ LM Manager อนุมัติด้วยหรือไม่ | ผู้บริหาร |
| Q20 | ส่งออก / เก็บไฟล์ | รูปแบบไฟล์สำหรับผู้บริหาร (Excel / PDF) · เก็บไฟล์ Production Plan ต้นฉบับนานเท่าไร | ผู้บริหาร · IT |
| Q21 | เกณฑ์ซ้ำ | เกณฑ์อบรม 45 / SMS 30 วัน ใช้ค่าเดียวกับโมดูลติดตามคุณสมบัติ (`04`) หรือไม่ | Training · QA |
| Q22 | วันที่มีผล | ค่าสมมติฐานมีผลวันที่ยืนยัน หรือระบุวันในอนาคตได้ · ใครเปิดใช้ชุดสมมติฐานปีใหม่ | Planning |
| Q23 | ค่าจริงของ lead time | แหล่งข้อมูลระยะเวลาสรรหา / ออก auth จริง (HR / QA มีระบบหรือกรอกเอง) | HR · QA |
| Q24 | ป้าย rotate | การ์ดสรุปนับตามสังกัด แต่ตารางแผนนับตามที่อยู่จริง · ยืนยันการแสดงผลสองแบบ | Planning |
| Q25 | เดือนไม่เต็ม | คนเริ่ม / ออก / rotate กลางเดือนนับเดือนนั้นอย่างไร | Planning · HR |
| Q26 | เกณฑ์ "ตึง" | นิยาม gap ที่เป็น "ตึง" | Planning |
| Q27 ★ | capability ขั้นต่ำ | จำนวน CS ขั้นต่ำต่อแบบเครื่อง / เครื่องยนต์ / B1-B2 คำนวณอย่างไร · QA มีข้อมูล B1 / B2 รายคนต่อแบบเครื่องหรือไม่ (§12) | QA · Planning |
| Q28 ★ | เฟส | ส่วนไหนของ Manpower Planning อยู่ในเฟสแรก (§17 จัดไว้ "ภายหลัง") | ผู้บริหาร |
