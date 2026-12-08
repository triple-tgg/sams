# Roster Platform API · 02 จัดตารางเข้างาน · Auto-roster · Draft & Publish

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** `00-conventions-and-data-model.md` (envelope, `/roster/...`, UTC + วัน LT, `CheckResult`, `rowVersion`, รหัส error) · ข้อที่ต่างจากไฟล์ 00 เขียนเหตุผลไว้ในหัวข้อ 12
**อ้างอิง:** ข้อกำหนดสำหรับนักพัฒนา v2 §2, §3/3.1, §4, §6, §7, §12, §13, §17 · ต้นแบบหน้าจอ 25a–25f, 20, 3a, 27 · หน้าบทบาท 32d

---

## 1. ขอบเขต

| ส่วน | อยู่ในไฟล์นี้ | ไม่อยู่ในไฟล์นี้ (ไฟล์ที่เกี่ยวข้อง) |
|---|---|---|
| ตารางเข้างาน | อ่านตาราง 7 วัน / เดือน, จัดกลุ่ม, กรอง, มุมมองที่บันทึก, แก้ทีละช่อง / หลายช่อง, สลับ 2 ช่อง, นำเข้า CSV, ล็อกช่อง, ประวัติช่อง, จองอบรม, บล็อกอบรมภายใน, rotate ชั่วคราว, สรุปชั่วโมงและความเป็นธรรม, export, ปฏิทินส่วนตัว (ICS) | รหัสกะ ทีม รอบหมุนเวียน ค่าตั้งสถานี กฎ (`06`) · คำขอแลกกะ open shift OT เหตุด่วน และหน้าเว็บงานของฉัน (`03`) · assign รายเที่ยวบิน (`01`) · แผนย้ายถาวร (`05`) |
| Auto-roster | วงจรของ run: ตรวจข้อมูลนำเข้า → กฎและน้ำหนักต่อ run → คำนวณ (async) → ผลเทียบตารางเดิม + จุดที่แก้ไม่ได้พร้อมทางเลือก → ยอมรับทั้งหมด / บางส่วนเข้า draft | การตั้งค่ากฎและน้ำหนักเริ่มต้น (`06`) |
| Draft & Publish | รอบตาราง (period), เวอร์ชัน v1…vN, เทียบเวอร์ชัน, ตรวจก่อน publish, ส่งอนุมัติ, อนุมัติ / ตีกลับ, publish, รับทราบ / แจ้งปัญหา, ติดตามคนที่ยังไม่รับทราบ, ช่วงห้ามแก้, แก้หลัง publish, สิทธิ์แก้หน้างานของ duty engineer, คำขอแก้ตาราง (payload), สรุปการแก้ท้ายกะ, เชื่อม Human OS ระยะ 1 / ระยะ 2 | ตัวคำขอกลาง `RosterRequest` และหน้าอนุมัติคำขอ (`03`) |

### 1.1 หน้าจอที่ใช้ endpoint ในไฟล์นี้
| รหัส | หน้าจอ |
|---|---|
| 25a | จัดตารางเข้างาน 7 วัน + เมนูเมื่อคลิกช่อง |
| 25b | หน้าต่างยืนยันการสลับกะ (ก่อน / หลัง + ผลตรวจกฎ + ข้อเสนอ) |
| 25c | มุมมอง 1 เดือน |
| 25d | มุมมองเดือนจัดกลุ่มตามทีม + แผงวันที่เลือก |
| 25e | สรุปวันทำงาน กะ ชั่วโมง ความเป็นธรรม |
| 25f | หน้าต่าง Export |
| 20 | ตารางของสถานีที่มีคน rotate เข้า |
| 3a | Auto-roster (run) |
| 27 | Draft & Publish |
| TB | แถบตัวเลือกตารางเข้างาน (ใช้ร่วม 25a–25e) |

### 1.2 ระยะของการเชื่อม Human OS (สำคัญต่อทุก endpoint ในไฟล์นี้)
ข้อกำหนด §3.1 / §13 แบ่งเป็น 2 ระยะ ★ (รอ HR ตัดสินระยะ 2) API ออกแบบให้ใช้ได้ทั้งสองระยะโดยใช้ค่าตั้งต่อสถานี `StationRosterSettings.integrationPhase` (ไฟล์ `06`)

| | ระยะ 1 · `HUMAN_OS_MASTER` | ระยะ 2 · `PLATFORM_MASTER` |
|---|---|---|
| เจ้าของตารางเข้างาน | Human OS | Platform |
| ร่างตั้งต้น | ดึงจาก Human OS (`/human-os/pull`) | สร้างจากรอบหมุนเวียนทีม / auto-roster / คัดลอก |
| แก้ใน Platform | เป็น **ข้อเสนอแก้** (ช่องมี `origin: "PROPOSED"`) ตรวจกฎและความครอบคลุมได้ครบ | แก้จริง |
| Publish | ตรวจกฎ + ความครอบคลุม แล้วสร้างและส่ง "รายการข้อเสนอแก้" ให้ไปทำใน Human OS | ส่งตารางไป Human OS และล็อกการแก้ที่นั่น |
| endpoint เฉพาะ | §10.1–10.3 | §10.4–10.5 (**ระยะ 2**) |

endpoint อื่นทั้งหมดในไฟล์นี้ใช้เหมือนกันทั้งสองระยะ ต่างกันที่ผลลัพธ์ที่ระบุไว้ในแต่ละข้อ

---

## 2. สิทธิ์ (บทบาท × สถานี) ที่ใช้ในไฟล์นี้

ที่มา: ข้อกำหนด §4, §13 และหน้า 32d · ◐ = เฉพาะสถานีของบทบาทนั้น · Planner เห็นทุกสถานีที่ได้รับ (32d: "Planner และ QA เห็นทุกสถานี")

| การทำงาน | Planner | หัวหน้าสถานี (SM) | หัวหน้ากะ / Duty engineer (DE) | QA | HR | Training | Commercial | ผู้ดู (Executive) | ช่าง |
|---|---|---|---|---|---|---|---|---|---|
| ดูตาราง / สรุป | ดู | ดู ◐ | ดู ◐ | — | ดู | — | — | ดู (ชื่อย่อ) | ของตัวเอง (`03`) |
| แก้ร่าง · auto-roster · จองอบรม · rotate | แก้ | — | — | — | — | — | — | — | — |
| ส่งอนุมัติ / publish | แก้ | — | — | — | — | — | — | — | — |
| อนุมัติ / ตีกลับ | — | อนุมัติ ◐ | — | — | — | — | — | — | — |
| แก้หลัง publish (เหตุผล → เวอร์ชันใหม่) | แก้ (ในช่วงห้ามแก้ต้องให้ SM อนุมัติ) | แก้ ◐ | — | — | — | — | — | — | — |
| แก้หน้างาน (เวรตัวเอง + กะถัดไป ≤ 24 ชม.) | แก้ | แก้ ◐ | แก้ ◐ | — | — | — | — | — | — |
| ส่งคำขอแก้ตาราง | — | — | แก้ ◐ | — | — | — | — | — | — |
| รับทราบ / แจ้งปัญหา | — | — | — | — | — | — | — | — | ของตัวเอง |
| Export ตาราง / สรุปรายคน | ✓ | ✓ ◐ | ✓ ◐ | — | ✓ | — | — | ✓ | — |
| Export ข้อมูลสำหรับ HR | ✓ | — | — | — | ✓ | — | — | — | — |
| ลิงก์ปฏิทินส่วนตัว | ของตัวเอง | ของตัวเอง | ของตัวเอง | — | — | — | — | — | ของตัวเอง |

- สิทธิ์ export ในตารางนี้เป็น **สมมติฐาน** (ข้อกำหนดไม่ได้แยก) → คำถาม Q-11
- ข้อมูลส่วนบุคคลในตาราง (ประเภทลา เหตุผลการลา ข้อยกเว้นรายคน) ส่งเฉพาะบทบาทที่จำเป็นตาม 32d · ผู้ดูได้ `shortName` เท่านั้น · server เป็นคนตัด field ไม่ใช่ frontend
- สิทธิ์เมนูของ SAMS (canView / canEdit / canExport) ใช้คู่กัน (ไฟล์ 00 §3.2)
- ทุก endpoint คืน `403 FORBIDDEN` เมื่อบทบาท × สถานีไม่พอ

---

## 3. สรุป endpoint

### 3.1 ตารางเข้างาน (อ่าน / มุมมอง)
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 1 | POST | `/roster/grid` | อ่านตารางช่วงวันที่ (7 วัน / เดือน / กำหนดเอง) พร้อมช่อง ลา อบรม rotate open shift ผลตรวจ ชั่วโมงรายคน ความครอบคลุม | 25a 25c 25d 20 | ดูตาราง |
| 2 | GET | `/roster/grid/day-detail` | รายละเอียดวันที่เลือก: คนในแต่ละกะ คุณสมบัติที่ครบ / ขาด คนที่ไม่อยู่ ข้อเสนอ | 25d | ดูตาราง |
| 3 | GET | `/roster/periods/{periodId}/cells/{staffId}/{date}/options` | ตัวเลือกในเมนูช่อง: รหัสกะที่เปลี่ยนได้พร้อมผลตรวจย่อ จำนวนคนแทน ประวัติ สถานะล็อก | 25a | ดูตาราง (ตัวเลือกแก้ส่งเฉพาะคนแก้ได้) |
| 4 | GET | `/roster/periods/{periodId}/cells/{staffId}/{date}/candidates` | คนแทนที่ว่างและคุณสมบัติตรง พร้อมชุดการเปลี่ยนที่เสนอ | 25a | แก้ร่าง / แก้หลัง publish / แก้หน้างาน |
| 5 | GET | `/roster/saved-views` | มุมมองที่บันทึกของผู้ใช้ | TB | ทุกคนที่ดูตารางได้ |
| 6 | POST | `/roster/saved-views` | บันทึกมุมมองของฉัน | TB | 〃 |
| 7 | PUT | `/roster/saved-views/{viewId}` | แก้มุมมอง | TB | เจ้าของ |
| 8 | DELETE | `/roster/saved-views/{viewId}` | ลบมุมมอง | TB | เจ้าของ |

### 3.2 แก้ตาราง
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 9 | POST | `/roster/periods/{periodId}/cell-changes` | แก้ 1 ช่อง หรือหลายช่อง (ช่วง) · `dryRun` | 25a 25c | ดู §6.1 |
| 10 | POST | `/roster/periods/{periodId}/swaps` | สลับ 2 ช่อง · `dryRun` คืน ก่อน / หลัง ผลตรวจ และข้อเสนอแก้ | 25a 25b | ดู §6.1 |
| 11 | POST | `/roster/periods/{periodId}/cell-locks` | ล็อก / ปลดล็อกช่อง (auto-roster ไม่เปลี่ยน) | 25a | Planner |
| 12 | POST | `/roster/periods/{periodId}/imports` | นำเข้า CSV · `dryRun` · ผลรายแถว | 25a | Planner |
| 13 | POST | `/roster/periods/{periodId}/change-log/search` | ประวัติการเปลี่ยน (ต่อช่อง / ต่อคน / หลัง publish) | 25a 27 | ดูตาราง |

### 3.3 อบรมและ rotate
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 14 | POST | `/roster/training-bookings/search` | รายการจองอบรม | 25a | ดูตาราง |
| 15 | POST | `/roster/training-bookings` | จองอบรม (ส่งคำขอไป Training) · `dryRun` | 25a | Planner |
| 16 | POST | `/roster/training-bookings/{bookingId}/cancel` | ยกเลิกการจอง | 25a | Planner |
| 17 | POST | `/roster/training-blocks` | สร้างบล็อกอบรมภายในสถานี (OJT briefing) · `dryRun` | 25a | Planner |
| 18 | PUT | `/roster/training-blocks/{blockId}` | แก้บล็อกอบรมภายใน | 25a | Planner |
| 19 | DELETE | `/roster/training-blocks/{blockId}` | ลบบล็อกอบรมภายใน | 25a | Planner |
| 20 | POST | `/roster/rotations/search` | รายการ rotate (ออก / เข้า สถานี) | 20 25c | ดูตาราง |
| 21 | POST | `/roster/rotations` | สร้าง rotate ชั่วคราว · `dryRun` | 20 | Planner |
| 22 | PUT | `/roster/rotations/{rotationId}` | แก้ช่วงวันที่ | 20 | Planner |
| 23 | POST | `/roster/rotations/{rotationId}/cancel` | ยกเลิก rotate | 20 | Planner |

### 3.4 สรุปและ export
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 24 | POST | `/roster/summary` | สรุปรายคน / รายทีม: วันทำงาน กะ ชั่วโมง duty / สุทธิ OT สูงสุดใน 7 วัน ความเป็นธรรม | 25e | ดูตาราง |
| 25 | POST | `/roster/exports` | สร้างไฟล์ export (ตาราง / สรุปรายคน / ข้อมูล HR) แบบ async | 25f | ดู §2 |
| 26 | GET | `/roster/exports/{exportId}` | สถานะงาน export + ลิงก์ดาวน์โหลด | 25f | ผู้สร้าง |
| 27 | GET | `/roster/calendar-feeds/me` | ลิงก์ปฏิทินส่วนตัว (ICS) ของผู้ใช้ | 25f, `03` | ตัวเอง |
| 28 | POST | `/roster/calendar-feeds/me/rotate` | สร้างลิงก์ใหม่ (ลิงก์เก่าใช้ไม่ได้) | 25f, `03` | ตัวเอง |
| 29 | GET | `/roster/calendar-feeds/{token}.ics` | ไฟล์ ICS สำหรับแอปปฏิทิน (ไม่มี envelope) | — | ผู้ถือ token |

### 3.5 Auto-roster
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 30 | POST | `/roster/auto-roster/runs` | สร้าง run + ตรวจข้อมูลนำเข้า | 3a | Planner |
| 31 | POST | `/roster/auto-roster/runs/search` | รายการ run | 3a 27 | Planner, SM ◐, DE ◐, HR, ผู้ดู (ดู) |
| 32 | GET | `/roster/auto-roster/runs/{runId}` | สถานะ run + ความคืบหน้า + ผลตรวจข้อมูลนำเข้า | 3a | 〃 |
| 33 | POST | `/roster/auto-roster/runs/{runId}/validate` | ตรวจข้อมูลนำเข้าใหม่ | 3a | Planner |
| 34 | PUT | `/roster/auto-roster/runs/{runId}/weights` | ปรับน้ำหนัก soft เฉพาะ run นี้ | 3a | Planner |
| 35 | POST | `/roster/auto-roster/runs/{runId}/compute` | เริ่มคำนวณ (async job) | 3a | Planner |
| 36 | POST | `/roster/auto-roster/runs/{runId}/cancel` | ยกเลิกการคำนวณ | 3a | Planner |
| 37 | GET | `/roster/auto-roster/runs/{runId}/result` | ผลลัพธ์: ตัวชี้วัดเทียบตารางเดิม จุดที่แก้ไม่ได้ + ทางเลือก การกระจายกะดึก | 3a | ดู run |
| 38 | POST | `/roster/auto-roster/runs/{runId}/changes/search` | รายการช่องที่ solver เปลี่ยน | 3a | ดู run |
| 39 | POST | `/roster/auto-roster/runs/{runId}/accept` | ยอมรับทั้งหมด / บางส่วน → draft เวอร์ชันใหม่ | 3a | Planner |

### 3.6 Draft & Publish
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท |
|---|---|---|---|---|---|
| 40 | POST | `/roster/periods/search` | ภาพรวมรอบตารางทุกสถานี (สถานะ เวอร์ชัน การรับทราบ) | 27 | ดูตาราง |
| 41 | POST | `/roster/periods` | สร้างรอบตาราง (v1) | 27 | Planner |
| 42 | GET | `/roster/periods/{periodId}` | รายละเอียดรอบ: สถานะ กำหนดเวลา ช่วงห้ามแก้ สิทธิ์ของผู้ใช้ในรอบนี้ | 25a 27 | ดูตาราง |
| 43 | GET | `/roster/periods/{periodId}/versions` | รายการเวอร์ชัน | 27 | ดูตาราง |
| 44 | GET | `/roster/periods/{periodId}/versions/compare` | เทียบ 2 เวอร์ชัน (ตัวชี้วัด + ช่องที่เปลี่ยน) | 27 | ดูตาราง |
| 45 | POST | `/roster/periods/{periodId}/versions` | ตัดเวอร์ชันใหม่ / ใช้เวอร์ชันเก่า (ย้อนกลับ) | 27 | Planner |
| 46 | GET | `/roster/periods/{periodId}/publish-checklist` | ตรวจก่อน publish (แดง / ส้ม / เขียว) + เทียบรอบก่อน | 27 | Planner, SM ◐ |
| 47 | POST | `/roster/periods/{periodId}/submit` | ส่งให้หัวหน้าสถานีอนุมัติ | 27 | Planner |
| 48 | POST | `/roster/periods/{periodId}/approve` | อนุมัติ | 27 | SM ◐ |
| 49 | POST | `/roster/periods/{periodId}/reject` | ตีกลับ | 27 | SM ◐ |
| 50 | POST | `/roster/periods/{periodId}/publish` | Publish (ระยะ 1: ส่งข้อเสนอแก้ · ระยะ 2: ส่งตารางไป Human OS) | 27 25a | Planner |
| 51 | POST | `/roster/periods/{periodId}/acknowledgements/search` | ติดตามการรับทราบรายคน | 27 | Planner, SM ◐, DE ◐ |
| 52 | POST | `/roster/periods/{periodId}/acknowledge` | ช่างรับทราบตารางของตัวเอง | `03` (5b) | ช่าง |
| 53 | POST | `/roster/periods/{periodId}/problem-reports` | ช่างแจ้งปัญหาในตารางของตัวเอง | `03` (5b) | ช่าง |
| 54 | POST | `/roster/periods/{periodId}/acknowledgements/remind` | แจ้งเตือนซ้ำคนที่ยังไม่รับทราบ | 27 | Planner, SM ◐ |
| 55 | GET | `/roster/shift-edit-summaries` | สรุปการแก้ท้ายกะ | 27, `01` | Planner, SM ◐, DE ◐ |

### 3.7 เชื่อม Human OS
| # | Method | Path | ใช้ทำอะไร | หน้าจอ | บทบาท | ระยะ |
|---|---|---|---|---|---|---|
| 56 | POST | `/roster/periods/{periodId}/human-os/pull` | ดึงตารางจาก Human OS เป็นเวอร์ชันใหม่ | 27 | Planner | 1 |
| 57 | GET | `/roster/periods/{periodId}/human-os/proposals` | รายการข้อเสนอแก้ (Platform ต่างจาก Human OS) | 27 | Planner, SM ◐ | 1 |
| 58 | POST | `/roster/periods/{periodId}/human-os/proposals/send` | ส่งข้อเสนอแก้ไป Human OS | 27 | Planner | 1 |
| 59 | GET | `/roster/periods/{periodId}/human-os/push-status` | สถานะการส่งตารางและการล็อกใน Human OS | 27 | Planner, SM ◐ | **2** |
| 60 | POST | `/roster/periods/{periodId}/human-os/push` | ส่งซ้ำ (retry) เมื่อส่งไม่สำเร็จ | 27 | Planner | **2** |

**รวม 60 endpoint** · คำขอแก้ตารางของ duty engineer และคำขออนุมัติแก้ในช่วงห้ามแก้ใช้ `RosterRequest` type `SCHEDULE_CHANGE` ของไฟล์ `03` (payload และผลเมื่ออนุมัติกำหนดใน §8.11)

---

## 4. โมเดลใหม่ในไฟล์นี้

ใช้ entity จากไฟล์ 00 (`Staff`, `ShiftCode`, `RosterPeriod`, `RosterEntry`, `Team`, `RosterRequest`, `CheckResult`, `AuditLog`, `Notification`) · ข้างล่างคือ entity / view-model ที่เพิ่ม

```ts
// ---- entity ใหม่ ----
RosterVersion {
  periodId; versionNo;                                     // 1..N ต่อ period
  origin: "TEAM_PATTERN" | "HUMAN_OS_PULL" | "AUTO_ROSTER" | "MANUAL" | "IMPORT"
        | "RESTORE" | "POST_PUBLISH_EDIT" | "COPY";
  autoRosterRunId?; restoredFromVersion?;
  status: "WORKING" | "FROZEN";                            // WORKING = รับการแก้อยู่ (มีได้ 1 ต่อ period) · FROZEN = ปิดแล้ว
  manualEditCount; note?;                                  // เช่น "Auto-roster #18 + แก้มือ 12 ช่อง"
  metrics: VersionMetrics;                                 // คำนวณตอนปิดเวอร์ชัน / เมื่อขอ
  isPublished: boolean; publishedAt?; publishedBy?;
  createdAt; createdBy;
}
VersionMetrics {
  crsCoveragePct: number;           // เช่น 99.7
  crsShortMinutes: number;          // ชั่วโมงที่ขาด CRS (นาที)
  otMinutesTotal: number;
  nightSpread: { max: number; min: number; diff: number };   // ส่วนต่างกะดึก สูงสุด–ต่ำสุด
  hardRuleViolations: number;
  warnCount: number;
  ruleSetVersion: string;
}
TrainingBooking {                                          // จองอบรมกับ Training (เจ้าของ = TRAINING)
  bookingId; staffId; stationCode; courseCode; sessionRef?;
  dates: string[];                                         // YYYY-MM-DD LT
  start?: "HH:mm"; end?: "HH:mm";                          // ไม่ใส่ = ทั้งวัน
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  requestedBy; requestedAt; confirmedAt?; cancelledAt?; cancelReason?;
  source: "PLATFORM" | "TRAINING"; sourceRef?; syncedAt?;  // จองจาก Platform หรือ Training จัดเอง
  rowVersion;
}
TrainingBlock {                                            // อบรมภายในสถานี (Platform เป็นเจ้าของ)
  blockId; staffIds: number[]; stationCode; topic; courseCode?;
  date; start: "HH:mm"; end: "HH:mm";
  pushedToHumanOs?: boolean;                               // ส่งรหัสกะอบรมไป Human OS (§3.1)
  rowVersion;
}
Rotation {                                                 // rotate ชั่วคราว สังกัดเดิมไม่เปลี่ยน
  rotationId; staffId; homeStationCode; toStationCode;
  startDate; endDate;                                      // LT ของสถานีปลายทาง
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  reason?; sourcePlanRef?;                                 // ลิงก์แผนจาก Manpower (`05`) ถ้ามี
  rowVersion;
}
SavedView {
  viewId; ownerId; screen: "ROSTER_GRID" | "ROSTER_SUMMARY";
  name; isDefault: boolean;
  state: GridQueryState;                                   // ค่าใน toolbar ทั้งหมด
}
AutoRosterRun {
  runId; runNo;                                            // runNo แสดง "Run #18"
  stationCode; startDate; endDate; basePeriodId; baseVersionNo;
  status: "INPUT_CHECK" | "READY" | "QUEUED" | "COMPUTING" | "COMPLETED" | "FAILED" | "CANCELLED" | "ACCEPTED" | "STALE";
  inputCheck: InputCheckItem[]; inputCheckedAt;
  hardRules: { ruleId; code; version; sourceRef }[];       // อ่านอย่างเดียว
  softWeights: { ruleId; code; defaultWeight; weight }[];  // weight ต่อ run
  progress?: { pct: number; phase: string; startedAt; etaSec? };
  computedAt?; durationSec?; lockedCellCount; staffCount; turnaroundCount;
  acceptedVersionNo?; ruleSetVersion;
  rowVersion;
}
Acknowledgement {
  periodId; staffId; versionNo;                            // เวอร์ชันล่าสุดที่มีผลต่อคนนี้
  status: "NOT_REQUIRED" | "PENDING" | "VIEWED" | "ACKNOWLEDGED" | "PROBLEM_REPORTED";
  notifiedAt?; viewedAt?; acknowledgedAt?; remindCount; lastRemindedAt?;
}
ProblemReport { reportId; periodId; staffId; versionNo; dates?: string[]; text; status: "OPEN" | "RESOLVED"; resolvedBy?; resolution? }
```

### 4.1 view-model ที่ใช้ร่วม
```ts
GridQueryState {
  stationCode: string;
  from: string; to: string;                                // YYYY-MM-DD LT · สูงสุด 62 วัน (สมมติฐาน)
  versionSelector?: "WORKING" | "PUBLISHED" | number;      // ค่าเริ่มต้น WORKING (ร่างล่าสุด)
  groupBy: "PERSON" | "TEAM" | "SHIFT_PATTERN" | "POSITION";
  filters: {
    positions?: ("CS" | "MECH")[];
    licenseCategories?: ("B1" | "B2")[];
    aircraftTypeCodes?: string[];                          // Type rating
    teamIds?: number[];
    workingOnDate?: string;                                // "แสดงเฉพาะคนที่เข้างาน 17 ธ.ค."
    text?: string;                                         // "กรองในตาราง" ชื่อ / รหัส
    onlyWithIssues?: boolean;
  };
  displayTz?: "LT" | "UTC";                                // แสดงเท่านั้น ไม่มีผลกับข้อมูล
}
CellRef { staffId: number; date: string }                  // date = YYYY-MM-DD LT
CellChange {
  staffId; date;
  shiftCode: string;                                       // รหัสกะของสถานี รวม OFF / TRAINING · ห้าม LEAVE (§6.1)
  rowVersion?: number;                                     // ของ RosterEntry · ไม่มีช่อง = ไม่ส่ง
}
HoursTotals {                                              // ทุกตัวเป็นนาที
  dutyMinutes: number;          // เต็มกะรวมพัก (ใช้กับกฎความล้า)
  netMinutes: number;           // หักพักตาม ม.27 (ใช้กับชั่วโมงทำงานและ OT)
  trainingMinutes: number;      // รวมอยู่ใน duty / net แล้ว (ชั่วโมงอบรมนับเป็นชั่วโมงทำงาน)
  otMinutes: number;            // วิธีคิดตาม §7.3 ★ Q-3
  actual?: { dutyMinutes; netMinutes; otMinutes; until: string; syncedAt: string };   // จากระบบลงเวลา
  maxRolling7d: { dutyMinutes: number; from: string; to: string; limitMinutes: number };
  otRolling7dMax?: { otMinutes: number; from: string; to: string; limitMinutes: number };
}
```

---

## 5. ตารางเข้างาน (อ่าน)

### 5.1 `POST /roster/grid` · อ่านตาราง
**ใช้ทำอะไร** คืนตารางทั้งช่วง (ไม่แบ่งหน้า ตามไฟล์ 00 §1.4) สำหรับ 7 วัน (25a) เดือน (25c / 25d) และสถานีที่มีคน rotate (20) · ช่วงวันที่ข้ามรอบได้ (เช่น 28 ธ.ค.–3 ม.ค. = ธ.ค. ที่ publish แล้ว + ม.ค. ที่เป็นร่าง) แต่ละวันบอก `periodId` / `versionNo` ของตัวเอง

**บทบาท** ดูตาราง (§2) · ผู้ดูได้ `shortName` และไม่ได้รายละเอียดลา / ข้อยกเว้น

**Request**
```jsonc
{
  "stationCode": "BKK",
  "from": "2026-12-14", "to": "2026-12-20",        // LT
  "versionSelector": "WORKING",                     // WORKING | PUBLISHED | เลขเวอร์ชัน (ใช้ได้เมื่อช่วงอยู่ใน period เดียว)
  "groupBy": "PERSON",                              // PERSON | TEAM | SHIFT_PATTERN | POSITION
  "filters": { "positions": ["CS"], "aircraftTypeCodes": ["B737"], "workingOnDate": "2026-12-17", "text": "" },
  "include": {
    "checkItems": true,        // แนบรายการกฎที่ติดต่อช่อง (เบา: ruleCode / severity / params) · false = ส่งแค่ checkSeverity
    "coverage": true,          // แถวล่าง "คนในกะ" และความครอบคลุมตามคุณสมบัติ
    "hours": true,             // ชั่วโมงรายคน
    "actualHours": false       // ชั่วโมงจริงจากระบบลงเวลา (25e ใช้ / 25a ไม่ใช้)
  }
}
```

**Response** `responseData: RosterGridView`
```jsonc
{
  "stationCode": "BKK", "timezone": "Asia/Bangkok",
  "from": "2026-12-14", "to": "2026-12-20",
  "integrationPhase": "HUMAN_OS_MASTER",              // §1.2
  "days": [
    {
      "date": "2026-12-14", "dow": 1,
      "periodId": 77, "versionNo": 3,
      "periodStatus": "DRAFT",                       // RosterPeriod.status
      "isFrozen": false,                             // อยู่ในช่วงห้ามแก้
      "holiday": null,                               // { code, nameTh, nameEn } · วันหยุดนักขัตฤกษ์ (ชมพู)
      "leaveBlackout": false                         // ช่วงห้ามลา (จาก Human OS)
    }
  ],
  "periods": [
    { "periodId": 77, "status": "DRAFT", "currentVersion": 3, "publishedVersion": null,
      "workingVersionUpdatedAt": "2026-12-10T03:42:00Z", "workingVersionUpdatedBy": { "staffId": 9001, "shortName": "วรเชษฐ์ พ." } }
  ],
  "shiftCodes": [                                    // ShiftCode ของสถานี (ไฟล์ 00 §7.5) ที่ใช้ในช่วงนี้ · legend + เมนู
    { "code": "D", "type": "DAY", "segments": [{ "start": "07:00", "end": "19:00" }], "dutyMinutes": 720, "netMinutes": 660 }
  ],
  "groups": [
    {
      "groupKey": "TEAM:3", "label": "ทีม A",        // PERSON = กลุ่มเดียว key "ALL"
      "kind": "TEAM",                               // TEAM | SHIFT_PATTERN | POSITION | ROTATE_IN | NO_TEAM | ALL
      "pattern": { "rotationPatternId": 4, "display": ["D","D","N","N","OFF","OFF","OFF","OFF"] },  // เฉพาะ TEAM / SHIFT_PATTERN
      "memberCount": 4,
      "countsInHeadcount": true,                    // ROTATE_IN = false (20)
      "rows": [ /* PersonRow */ ]
    }
  ],
  "openShifts": [                                    // จาก `03` · อ่านอย่างเดียวในหน้านี้
    { "requestId": 501, "date": "2027-01-09", "shiftCode": "N", "requirement": "B1:A320", "status": "PENDING", "origin": "LEAVE", "originStaffId": 2018 }
  ],
  "coverage": [ /* CoverageDayShift ดู 5.1.2 */ ],
  "kpis": {                                          // การ์ดบน 25c
    "assignedShiftCount": 195, "staffCount": 14,
    "belowMinimumCount": 4,                          // วัน-กะที่คนต่ำกว่าขั้นต่ำ
    "holidays": ["2026-12-05","2026-12-10","2026-12-31"],
    "qualificationIssueStaffCount": 1
  },
  "sync": {                                          // ความสดของข้อมูล (ไฟล์ 00 §3.4) · เกิน 24 ชม. = ส้ม
    "humanOsLeaveSyncedAt": "2026-12-09T23:00:00Z",
    "humanOsShiftCodesSyncedAt": "2026-12-09T23:00:00Z",
    "humanOsScheduleSyncedAt": "2026-12-09T23:00:00Z",   // ระยะ 1 เท่านั้น
    "qualificationsSyncedAt": "2026-12-10T00:00:00Z",
    "attendanceSyncedAt": null
  },
  "ruleSetVersion": "BKK-2026.11-v3",
  "generatedAt": "2026-12-10T03:45:00Z"
}
```

#### 5.1.1 PersonRow และ GridCell
```jsonc
// PersonRow
{
  "staff": {                                         // ตัดจาก Staff ตามสิทธิ์
    "staffId": 2001, "employeeNo": "E1023", "nameTh": "สมชาย รักงาน", "nameEn": "Somchai R.", "shortName": "สมชาย ร.",
    "position": "CS", "licenseCategories": ["B1"], "typeRatings": ["A320","A321"],
    "homeStationCode": "BKK", "teamId": 3,
    "teamRole": "MEMBER",                            // MENTOR | OJT | MEMBER
    "mentorStaffId": null,                           // OJT: "ตาม สมชาย ร."
    "personalExceptions": ["NO_NIGHT_SHIFT"],        // ข้อยกเว้นรายคน (เห็นเฉพาะบทบาทที่จำเป็น)
    "qualificationAlerts": [{ "kind": "TRAINING", "trainingCode": "HF", "validTo": "2026-12-18", "status": "EXPIRING" }]
  },
  "rotation": null,                                  // ROTATE_IN: { rotationId, homeStationCode: "BKK", endDate: "2026-12-31" }
  "hours": { /* HoursTotals ของช่วงที่ขอ */ },
  "counts": { "dayShifts": 4, "nightShifts": 2, "splitShifts": 0, "offDays": 1, "leaveDays": 0, "trainingDays": 0 },
  "cells": [ /* GridCell 1 ต่อวัน */ ]
}

// GridCell (ขยายจาก RosterEntry ไฟล์ 00 §7.5)
{
  "date": "2026-12-17",
  "entryId": 90311,                                  // null = ยังไม่มีข้อมูลช่องนี้
  "rowVersion": 4,
  "shiftCode": "N",
  "segmentsUtc": [{ "startAt": "2026-12-17T12:00:00Z", "endAt": "2026-12-18T00:00:00Z" }],   // คำนวณจาก ShiftCode + timezone
  "patternShiftCode": "N",                           // ค่าตามรอบทีม (25d: กรอบม่วงเมื่อไม่ตรง)
  "deviation": "NONE",                               // NONE | SWAPPED_FROM_PATTERN | PERSONAL_EXCEPTION
  "origin": "PLATFORM",                              // HUMAN_OS | PLATFORM | PROPOSED (ระยะ 1 = ข้อเสนอแก้ที่ยังไม่อยู่ใน Human OS)
  "locked": false,                                   // 🔒 auto-roster ไม่เปลี่ยน
  "leave": null,                                     // { type, status: "APPROVED"|"PENDING", source: "HUMAN_OS", sourceRef } · type ส่งตามสิทธิ์
  "trainingBlocks": [                                // รวมทั้งจองกับ Training และอบรมภายใน
    { "kind": "BOOKING", "bookingId": 33, "courseCode": "HF", "start": "13:00", "end": "15:00", "status": "PENDING" },
    { "kind": "IN_STATION", "blockId": 8, "topic": "OJT briefing", "start": "07:30", "end": "08:00", "status": "CONFIRMED" }
  ],
  "rotation": null,                                  // ที่สถานีสังกัด: { rotationId, toStationCode: "HKT" } → ช่องล็อก แสดง "ไป HKT"
  "openShiftRequestId": null,                        // ช่องนี้กลายเป็น open shift (เช่น ลาที่อนุมัติหลัง publish)
  "checkSeverity": "BLOCK",                          // PASS | WARN | APPROVAL_REQUIRED | BLOCK (ดู §12 ข้อ C-2)
  "checkItems": [                                    // เมื่อ include.checkItems = true · รูปแบบเดียวกับ CheckResult.items
    { "gate": null, "ruleCode": "REST_BETWEEN_SHIFTS", "severity": "BLOCK", "staffId": 2031, "date": "2026-12-19",
      "params": { "required": 540, "actual": 420 }, "source": "IFA C.6.7 · AMO 8", "canOverrideWithReason": false }
  ],
  "changedSincePublished": false,                    // แก้หลัง publish (ไฮไลต์)
  "editable": true                                   // ผู้ใช้คนนี้แก้ช่องนี้ได้ไหม (สถานะรอบ + ช่วงห้ามแก้ + หน้าต่าง DE + rotate + ระยะ) · ใช้ซ่อนเมนู
}
```

#### 5.1.2 CoverageDayShift
```jsonc
{
  "date": "2026-12-17", "shiftCode": "N",
  "headcount": 3,                                    // ไม่นับ OJT และคน rotate ที่ไม่นับ headcount (25d: "OJT (ไม่นับ)")
  "minimum": 3,                                      // ขั้นต่ำต่อกะ (ค่าตั้งสถานี / manning `06`)
  "requirements": [                                  // ตามคุณสมบัติที่เที่ยวบินในกะนั้นต้องใช้
    { "key": "B1:A320", "label": "B1 A320", "required": 1, "actual": 0, "status": "SHORT" },
    { "key": "MECH", "label": "Mech", "required": 1, "actual": 1, "status": "OK" }
  ],
  "status": "SHORT"                                  // OK | BELOW_MINIMUM | SHORT
}
```

**กฎธุรกิจ**
- ชั่วโมงรายคน (`hours`) คิดจาก**เวอร์ชันที่แสดง** · `maxRolling7d` มองย้อนหลัง 6 วันก่อน `from` เพื่อให้ช่วงต่อเนื่องข้ามขอบถูกต้อง (สมมติฐาน · Q-4) และคืน `from` / `to` ของช่วงที่มากที่สุด
- ลาที่**รออนุมัติ**แสดงชั่วคราว (`leave.status = "PENDING"`) ไม่ทำให้ช่องว่าง · ลาที่อนุมัติแสดงทับกะ
- ช่องที่ rotate ออก (สถานีสังกัด) `editable = false` และไม่นับในความครอบคลุมของสถานีสังกัด · ที่สถานีปลายทางอยู่กลุ่ม `ROTATE_IN` ไม่นับใน headcount แต่**นับในความครอบคลุม** (20: "ใช้งานได้ 9 คน")
- `groupBy = TEAM` คนที่ไม่มีทีมในช่วงนี้อยู่กลุ่ม `NO_TEAM` (25d: "ไม่มีทีมในเดือนนี้ rotate / ข้อยกเว้นทั้งเดือน")
- `versionSelector` เป็นเลขเวอร์ชันใช้ได้เฉพาะช่วงที่อยู่ใน period เดียว ไม่งั้น `400 VALIDATION_FAILED`
- ไม่บันทึก audit (อ่านตาราง) · ยกเว้นผู้ใช้ขอ field ข้อมูลส่วนบุคคล (ประเภทลา) → บันทึกการเปิดดูตามไฟล์ 00 §3.3

**Error** `400 VALIDATION_FAILED` (ช่วงเกิน, from > to) · `403 FORBIDDEN` · `404 NOT_FOUND` (สถานี)

### 5.2 `GET /roster/grid/day-detail?stationCode=BKK&date=2026-12-17&versionSelector=WORKING`
**ใช้ทำอะไร** แผงขวาของ 25d "วันที่เลือก" · **บทบาท** ดูตาราง

**Response**
```jsonc
{
  "date": "2026-12-17", "periodId": 77, "versionNo": 3,
  "shifts": [
    {
      "shiftCode": "D", "segments": [{ "start": "07:00", "end": "19:00" }], "teamIds": [3],
      "members": [{ "staffId": 2001, "shortName": "สมชาย ร.", "position": "CS", "licenseCategories": ["B1"], "typeRatings": ["A320"], "countsInHeadcount": true, "teamRole": "MEMBER" }],
      "coverage": { /* CoverageDayShift */ }
    }
  ],
  "absent": [                                       // ไม่อยู่ในวันนี้
    { "staffId": 2004, "shortName": "ปิยะพงษ์ ม.", "reason": "TRAINING", "from": "2026-12-15", "to": "2026-12-17" },
    { "staffId": 2020, "shortName": "Montean T.", "reason": "ROTATE_OUT", "toStationCode": "HKT" },
    { "teamId": 5, "reason": "PATTERN_OFF", "staffCount": 5 }
  ],
  "flightsLink": { "stationCode": "BKK", "date": "2026-12-17" },   // ปุ่ม "เที่ยวบินวันนี้ →" (`01`)
  "suggestions": [ /* Suggestion ดู §6.2 */ ]      // เช่น เรียก ชัยวัฒน์ ป. เข้ากะ N ให้ B1 A320 ครบ
}
```
`suggestions` มาจาก rule engine ตัวเดียวกับ §6.2 และแต่ละข้อมี `CheckResult` · กดใช้ = ส่ง `changes` ของข้อเสนอเข้า endpoint #9

### 5.3 `GET /roster/periods/{periodId}/cells/{staffId}/{date}/options`
**ใช้ทำอะไร** เมนูเมื่อคลิกช่อง (25a) · **บทบาท** ดูตาราง (ถ้าแก้ไม่ได้ ได้เฉพาะข้อมูลอ่าน)

**Response**
```jsonc
{
  "cell": { /* GridCell */ },
  "canEdit": true,
  "editMode": "DIRECT",                              // DIRECT | REASON_REQUIRED (หลัง publish) | APPROVAL_REQUIRED (ช่วงห้ามแก้ของ Planner) | REQUEST_ONLY (DE นอกหน้าต่าง) | NONE
  "shiftOptions": [                                  // ทุกรหัสกะที่ใช้ได้ + ผลตรวจย่อ (dryRun ภายใน)
    { "shiftCode": "D", "isCurrent": false, "outcome": "PASS", "topItems": [] },
    { "shiftCode": "OFF", "isCurrent": false, "outcome": "WARN",
      "topItems": [{ "ruleCode": "CRS_COVERAGE", "severity": "WARN", "params": { "aircraftTypeCode": "B737", "shiftCode": "N", "date": "2026-12-19" } }] },
    { "shiftCode": "N", "isCurrent": true, "outcome": "WARN",
      "topItems": [{ "ruleCode": "QUALIFICATION_EXPIRED", "severity": "WARN", "params": { "trainingCode": "HF", "validTo": "2026-12-18" } }] }
  ],
  "candidateCount": 3,                               // "หาคนแทน 3 คนว่างและคุณสมบัติตรง"
  "leaveSource": { "source": "HUMAN_OS", "deepLink": null },   // ลามาจาก Human OS (สร้าง / แก้ไม่ได้)
  "historyCount": 2,
  "ruleSetVersion": "BKK-2026.11-v3"
}
```
- ห้ามมีตัวเลือก `LEAVE` (planner สร้างลาเองไม่ได้ · ข้อกำหนด §6)
- คำนวณ `shiftOptions` อาจช้า → server จำกัดเฉพาะรหัสกะของสถานี (ประมาณ 5–8 รหัส) · ถ้าเกินเวลาให้คืน `outcome: null` และ frontend เรียก dryRun ของ #9 เมื่อผู้ใช้เลือก

### 5.4 `GET /roster/periods/{periodId}/cells/{staffId}/{date}/candidates?limit=10`
**ใช้ทำอะไร** "หาคนแทน" · คืนคนที่ว่างในวัน / กะนั้นและคุณสมบัติตรงกับสิ่งที่คนเดิมครอบคลุม เรียงด้วย soft rule (ความเป็นธรรม OT น้อย ฯลฯ)
**บทบาท** ผู้ที่แก้ช่องนี้ได้ (`editMode` ≠ `NONE`)

**Response**
```jsonc
{
  "target": { "staffId": 2003, "date": "2026-12-19", "shiftCode": "N" },
  "candidates": [
    {
      "staffId": 2031, "shortName": "Mark L.", "currentShiftCode": "OFF",
      "fairness": { "nightShiftsInPeriod": 7, "otMinutesInPeriod": 480, "restBeforeMinutes": 2880 },
      "changes": [                                   // ชุดการเปลี่ยนที่เสนอ (ส่งเข้า #9 ได้ทันที)
        { "staffId": 2031, "date": "2026-12-19", "shiftCode": "N", "rowVersion": 2 },
        { "staffId": 2003, "date": "2026-12-19", "shiftCode": "OFF", "rowVersion": 5 }
      ],
      "checkResult": { /* CheckResult */ }
    }
  ]
}
```
คนที่ติด `BLOCK` ไม่ถูกส่งมา · คน rotate ออกไม่ถูกส่งมา · คน rotate เข้าส่งมาได้

### 5.5 Saved views · `GET/POST /roster/saved-views`, `PUT/DELETE /roster/saved-views/{viewId}`
**ใช้ทำอะไร** "บันทึกเป็นมุมมองของฉัน" (TB) · ต่อผู้ใช้ ไม่แชร์ (สมมติฐาน · Q-12)

```jsonc
// GET /roster/saved-views?screen=ROSTER_GRID → responseData: SavedView[]
// POST body
{ "screen": "ROSTER_GRID", "name": "BKK B737 คนเข้างานวันนี้", "isDefault": true,
  "state": { "stationCode": "BKK", "groupBy": "TEAM", "filters": { "aircraftTypeCodes": ["B737"] }, "range": "WEEK" } }
// PUT body = ฟิลด์เดียวกัน + rowVersion
```
- `state` ไม่เก็บวันที่แน่นอน เก็บ `range: "WEEK" | "MONTH" | "SUMMARY"` แล้ว frontend ใช้วันปัจจุบัน (สมมติฐาน)
- `isDefault = true` ตัวอื่นของผู้ใช้ใน `screen` เดียวกันเป็น false อัตโนมัติ
- จำกัด 20 มุมมองต่อผู้ใช้ต่อหน้าจอ (สมมติฐาน) · เกิน → `400 VALIDATION_FAILED`
- ไม่บันทึก audit (ข้อมูลส่วนตัวของผู้ใช้ ไม่ใช่ข้อมูลตาราง)

---

## 6. แก้ตาราง

### 6.1 `POST /roster/periods/{periodId}/cell-changes` · แก้ 1 ช่อง / หลายช่อง
**ใช้ทำอะไร** เปลี่ยนรหัสกะของ 1 ช่อง หรือหลายช่องพร้อมกัน ("เลือกหลายช่อง" · Shift = เลือกเป็นช่วง) · ทั้ง request เป็น transaction เดียว (ผ่านทั้งหมดหรือไม่บันทึกเลย)

**บทบาทและโหมดการแก้ (ตาม 27 และ 32d)**
| สถานะรอบ / ช่วงเวลา | Planner | หัวหน้าสถานี ◐ | Duty engineer ◐ |
|---|---|---|---|
| `DRAFT` | แก้ตรง (`DIRECT`) | — (ดู) | — (ดู) |
| `IN_REVIEW` / `APPROVED` | แก้ไม่ได้ `409 PERIOD_NOT_EDITABLE` ต้องตีกลับก่อน (สมมติฐาน · Q-6) | — | — |
| `PUBLISHED` ก่อนช่วงห้ามแก้ | แก้ + เหตุผล → เวอร์ชันใหม่ | แก้ + เหตุผล → เวอร์ชันใหม่ | ส่งคำขอ (`REQUEST_ONLY`) |
| `PUBLISHED` ในช่วงห้ามแก้ (`freezeFrom` … วันก่อน `startDate`) | ต้องให้ SM อนุมัติ (`APPROVAL_REQUIRED`) | แก้ + เหตุผล | ส่งคำขอ |
| `PUBLISHED` ระหว่างรอบ (วันที่ ≥ `startDate`) | แก้ + เหตุผล | แก้ + เหตุผล | ช่องในเวรตัวเอง + กะถัดไป ภายใน `dutyEngineerEditWindowHours` (ค่าเริ่มต้น 24 · ตั้งต่อสถานี) แก้ + เหตุผล · นอกนั้นส่งคำขอ |
| `SUPERSEDED` / ปิดรอบ | แก้ไม่ได้ | แก้ไม่ได้ | แก้ไม่ได้ |

**Request**
```jsonc
{
  "dryRun": true,
  "expectedVersionNo": 3,                            // เวอร์ชัน WORKING ที่ผู้ใช้เห็น · ไม่ตรง → 409 VERSION_CONFLICT
  "changes": [
    { "staffId": 2003, "date": "2026-12-19", "shiftCode": "D", "rowVersion": 5 }
  ],
  "range": null,                                     // ทางลัด "เลือกหลายช่อง": { "staffIds": [2001,2002], "from": "2026-12-14", "to": "2026-12-16", "shiftCode": "D" }
                                                     // server แตกเป็น changes · ใช้ range หรือ changes อย่างใดอย่างหนึ่ง
  "reason": { "code": "STAFF_SHORTAGE", "text": "B737 N ขาด CRS" },   // บังคับเมื่อ editMode = REASON_REQUIRED / APPROVAL_REQUIRED / DE
  "overrideReasons": [                               // ตอบข้อ WARN ทุกข้อ (ไฟล์ 00 §4)
    { "ruleCode": "CONTINUOUS_WORK_BEFORE_BREAK", "reasonCode": "OPERATIONAL", "text": "..." }
  ],
  "requestApproval": false                           // Planner ในช่วงห้ามแก้: true = สร้างคำขอ SCHEDULE_CHANGE ให้ SM อนุมัติแทนการบันทึก
}
```

**Response (dryRun หรือบันทึกสำเร็จ)**
```jsonc
{
  "dryRun": true,
  "applied": false,                                  // true เมื่อบันทึกแล้ว
  "outcome": "WARN",                                 // = checkResult.outcome
  "checkResult": { /* CheckResult · items ระบุ staffId + date */ },
  "cells": [ /* GridCell หลังเปลี่ยน (ช่องที่เปลี่ยน + ช่องข้างเคียงที่ผลตรวจเปลี่ยน) */ ],
  "hoursByStaff": [{ "staffId": 2003, "before": { /* HoursTotals */ }, "after": { /* HoursTotals */ } }],
  "coverageDelta": [ /* CoverageDayShift ของวัน-กะที่ได้รับผล ก่อน/หลัง */ ],
  "affectedStaffIds": [2003],                        // ใช้แจ้งเตือนหลัง publish
  "versionNo": 3,                                    // เวอร์ชันที่บันทึกเข้า (หลัง publish = เวอร์ชันใหม่)
  "newVersionCreated": false,
  "requestId": null                                  // เมื่อ requestApproval = true / DE ส่งคำขอ
}
```

**กฎธุรกิจ**
- เรียก rule engine กับ**ตารางของคนนั้นทั้งรอบ + 6 วันก่อน / หลัง** (เพื่อพักระหว่างกะ กะดึกติดกัน 7 วัน rolling ข้ามขอบรอบ) · ช่องอื่นที่ผลตรวจเปลี่ยนเพราะการแก้นี้ส่งกลับใน `cells`
- กฎที่ตรวจ (ค่า / การกระทำมาจากหน้า Rules `06` ไม่ hard-code · ตัวอย่างจากข้อกำหนด §7.2):

  | ruleCode (ตัวอย่าง) | ตรวจ | ผลตามข้อกำหนด |
  |---|---|---|
  | `SHIFT_LENGTH_MAX` | ความยาวกะ ≤ 12 ชม. | BLOCK |
  | `SHIFT_EXTENSION_MAX` | ขยายกะ ≤ 16 ชม. | APPROVAL_REQUIRED (Senior Manager) |
  | `DUTY_HOURS_ROLLING_7D` | duty ใน 7 วัน ≤ 72 (นับรวมพัก ★ Q-2) | BLOCK |
  | `OT_HOURS_ROLLING_7D` | OT ใน 7 วัน ≤ 36 | BLOCK |
  | `REST_BETWEEN_SHIFTS` | พักระหว่างกะ ≥ 9 ชม. (กะหลายช่วงนับจากจบช่วงสุดท้าย) | BLOCK |
  | `CONSECUTIVE_NIGHTS_MAX` | กะดึกติดกัน ≤ 4 (กะ 12 ชม.) / ≤ 6 (กะ 8 ชม.) | BLOCK |
  | `WEEKLY_DAY_OFF` | หยุด ≥ 1 วัน + พัก 48 ชม. ต่อเนื่อง | BLOCK |
  | `CONTINUOUS_WORK_BEFORE_BREAK` | ทำงานต่อเนื่องก่อนพัก ≤ 4 ชม. | WARN |
  | `TRAINING_OVERLAP` | ไม่จัดงานทับช่วงอบรม | BLOCK ★ |
  | `LEAVE_CONFLICT` | จัดกะบนวันลาที่อนุมัติ | BLOCK |
  | `ROTATION_LOCK` | จัดกะที่สถานีสังกัดระหว่าง rotate | BLOCK |
  | `OJT_WITH_MENTOR` | OJT ต้องอยู่กะเดียวกับ mentor | BLOCK (ตาม 3a) |
  | `PERSONAL_EXCEPTION` | ข้อยกเว้นรายคน เช่น ไม่ทำกะดึก | ตามค่าตั้ง ★ Q-9 |
  | `QUALIFICATION_EXPIRED` | คุณสมบัติหมดอายุในวันที่จัด (แจ้งในช่อง · การตัดสิทธิ์เซ็นอยู่ที่ด่าน assign `01`) | WARN |
  | `CRS_COVERAGE` / `SHIFT_MINIMUM` | ความครอบคลุม B1 / B2 / Mech และขั้นต่ำคนต่อกะของวัน-กะที่ได้รับผล | ตามค่าตั้ง · ร่าง = WARN, publish = ด่านแดง (สมมติฐาน · Q-5) |
  | `FREEZE_PERIOD` | ช่วงห้ามแก้ (Planner) | APPROVAL_REQUIRED |
- `BLOCK` → `422 RULE_BLOCKED` · `WARN` ที่ไม่มี `overrideReasons` ครบ → `422 OVERRIDE_REASON_REQUIRED` · `APPROVAL_REQUIRED` → ต้องส่ง `requestApproval: true` (ไม่งั้น `409 FROZEN_PERIOD` เมื่อเหตุคือช่วงห้ามแก้) → สร้าง `RosterRequest` type `SCHEDULE_CHANGE` status `PENDING` แล้วคืน `requestId`
- `shiftCode` ที่เป็นประเภท `LEAVE` → `409 READ_ONLY_SOURCE` (ลามาจาก Human OS เท่านั้น) · ช่องที่มีลาที่อนุมัติแล้วแก้เป็นกะทำงานไม่ได้ (`LEAVE_CONFLICT`)
- ช่องที่มีลา**รออนุมัติ**แก้ได้ แต่ได้ `WARN` `LEAVE_PENDING` (สมมติฐาน · ข้อกำหนดบอกแค่ "แสดงชั่วคราว")
- `rowVersion` ของช่องไม่ตรง → `409 VERSION_CONFLICT` พร้อม `responseData.cells` ล่าสุด
- **ก่อน publish (DRAFT):** บันทึกลงเวอร์ชัน WORKING เดิม (`manualEditCount` +1) ไม่สร้างเวอร์ชันใหม่
- **หลัง publish:** การบันทึก 1 ครั้ง = เวอร์ชันใหม่ 1 เวอร์ชัน (`origin: POST_PUBLISH_EDIT`) · `publishedVersion` เลื่อนตาม · `affectedStaffIds` ต้องรับทราบใหม่ (§8.8) ★ Q-7
- **ระยะ 1:** ช่องที่แก้ได้ `origin: "PROPOSED"` และเข้า "รายการข้อเสนอแก้" (§10.2) · ตารางที่มีผลจริงยังเป็นของ Human OS จนกว่าจะดึงใหม่
- **Duty engineer:** ทุกช่องใน `changes` ต้องอยู่ในหน้าต่าง (กะที่ DE อยู่เวรปัจจุบัน + กะถัดไป และเริ่มภายใน `dutyEngineerEditWindowHours` ชั่วโมงจากเวลาปัจจุบัน) · ช่องใดอยู่นอก → `403 OUTSIDE_DUTY_WINDOW` (ไม่บันทึกทั้ง request) frontend เสนอ "ส่งคำขอแก้ตาราง"

**Audit** 1 รายการต่อช่อง: before / after shiftCode, reason, overrideReasons, CheckResult ณ เวลานั้น, `ruleSetVersion`, `versionNo`

**Notification** หลัง publish: ส่ง "ตารางแก้หลัง publish" ให้ `affectedStaffIds` ตามช่องทางในข้อกำหนด §10 (อีเมล ปฏิทิน หน้าเว็บ · LINE เฟส 1) · ก่อน publish ไม่แจ้ง · สร้างคำขอ → แจ้งผู้อนุมัติ (`03`)

**Error** `400 VALIDATION_FAILED` · `403 FORBIDDEN` · `403 OUTSIDE_DUTY_WINDOW` (ใหม่) · `404 NOT_FOUND` · `409 VERSION_CONFLICT` · `409 READ_ONLY_SOURCE` · `409 FROZEN_PERIOD` · `409 PERIOD_NOT_EDITABLE` (ใหม่) · `422 RULE_BLOCKED` · `422 OVERRIDE_REASON_REQUIRED`

### 6.2 `POST /roster/periods/{periodId}/swaps` · สลับ 2 ช่อง
**ใช้ทำอะไร** ลากช่องไปวางบนคนอื่นในวันเดียวกัน (25a) → หน้าต่างยืนยัน (25b) แสดงก่อน / หลัง ผลตรวจหลังสลับ และข้อเสนอแก้ · **บทบาท** เหมือน #9 (§6.1)

> ต่างจาก "คำขอแลกกะ" ของช่าง (`03`, `RosterRequest` type `SWAP`) · ข้อนี้คือ planner / ผู้มีสิทธิ์แก้ สลับในตารางโดยตรง

**Request**
```jsonc
{
  "dryRun": true,
  "expectedVersionNo": 3,
  "a": { "staffId": 2006, "date": "2026-12-17", "rowVersion": 3 },
  "b": { "staffId": 2002, "date": "2026-12-17", "rowVersion": 7 },
  "context": { "daysBefore": 1, "daysAfter": 2 },    // ช่วงที่แสดงก่อน / หลัง (25b แสดง พ.16–ส.19) · ค่าเริ่มต้นตามต้นแบบ (สมมติฐาน)
  "applySuggestionId": null,                         // ตอนบันทึก: "สลับและใช้ข้อเสนอ" ส่ง id ของข้อเสนอจาก dryRun
  "reason": null, "overrideReasons": [], "requestApproval": false
}
```

**Response**
```jsonc
{
  "dryRun": true, "applied": false,
  "preview": [
    { "staffId": 2006, "shortName": "กิตติศักดิ์ บ.",
      "dates": ["2026-12-16","2026-12-17","2026-12-18","2026-12-19"],
      "before": ["N","N","OFF","OFF"], "after": ["N","OFF","OFF","OFF"] },
    { "staffId": 2002, "shortName": "วิภาวดี ก.",
      "dates": ["2026-12-16","2026-12-17","2026-12-18","2026-12-19"],
      "before": ["OFF","OFF","D","D"], "after": ["OFF","N","D","D"] }
  ],
  "checkResult": {                                   // CheckResult หลังสลับ
    "outcome": "BLOCK",
    "items": [
      { "ruleCode": "REST_BETWEEN_SHIFTS", "severity": "BLOCK", "staffId": 2002, "date": "2026-12-18", "params": { "required": 540, "actual": 0 } },
      { "ruleCode": "CS_AS_MECH_DEPLETES_ROLE", "severity": "WARN", "staffId": 2002, "date": "2026-12-18", "params": { "role": "B2", "shiftCode": "D", "remaining": 0 } },
      { "ruleCode": "CRS_COVERAGE", "severity": "INFO", "date": "2026-12-17", "params": { "category": "B1", "allTypesCovered": true } }
    ]
  },
  "improvements": [                                  // ผลที่ดีขึ้น (25b "✓ แก้ได้") · soft rule ที่ค่าดีขึ้น
    { "ruleCode": "CONSECUTIVE_NIGHTS_SOFT", "staffId": 2006, "params": { "before": 4, "after": 3 } }
  ],
  "suggestions": [                                   // Suggestion
    {
      "suggestionId": "s-1",                         // ใช้ได้เฉพาะคู่ dryRun + expectedVersionNo นี้ (หมดอายุ 10 นาที · สมมติฐาน)
      "summary": { "code": "REPLACE_WITH_AVAILABLE", "params": { "fromStaffId": 2002, "date": "2026-12-18", "toStaffId": 2031 } },
      "changes": [
        { "staffId": 2002, "date": "2026-12-18", "shiftCode": "OFF" },
        { "staffId": 2031, "date": "2026-12-18", "shiftCode": "D" }
      ],
      "checkResult": { "outcome": "PASS", "items": [] }
    }
  ],
  "canSwapOnly": false                               // false เมื่อสลับอย่างเดียวติด BLOCK → ปุ่ม "สลับอย่างเดียว" ปิด
}
```

**กฎธุรกิจ**
- 2 ช่องต้องอยู่ในวันเดียวกันและสถานีเดียวกัน (25a: "ลากช่องไปวางบนคนอื่นในวันเดียวกัน") · ไม่งั้น `400 VALIDATION_FAILED` (สลับข้ามวันใช้ #9 หลายช่อง)
- ช่องที่เป็นลาที่อนุมัติ / rotate ออก / ล็อก ห้ามสลับ → `409 READ_ONLY_SOURCE` (ลา) หรือ `422 RULE_BLOCKED` (`ROTATION_LOCK`) · ช่องล็อกสลับได้โดยคนที่แก้ได้ แต่ได้ `WARN` `CELL_LOCKED` (สมมติฐาน: ล็อกมีผลเฉพาะ auto-roster ตาม 25a)
- ข้อเสนอ (`suggestions`) สร้างด้วย rule engine + soft rule ตัวเดียวกับ auto-roster · แต่ละข้อมี CheckResult ของตัวเอง · ระบบเสนอเฉพาะข้อเสนอที่ผล ≠ BLOCK
- บันทึกเหมือน #9 ทุกประการ (transaction เดียวรวมข้อเสนอที่เลือก, เวอร์ชัน, audit, แจ้งเตือน)

**Error** เหมือน #9 + `410 SUGGESTION_EXPIRED` (ใหม่ · ต้อง dryRun ใหม่)

### 6.3 `POST /roster/periods/{periodId}/cell-locks`
**ใช้ทำอะไร** "ล็อกช่องนี้ auto-roster ไม่เปลี่ยน" · **บทบาท** Planner (สถานะ `DRAFT` เท่านั้น · สมมติฐาน)
```jsonc
// Request
{ "lock": true, "cells": [{ "staffId": 2001, "date": "2026-12-20", "rowVersion": 3 }], "note": "หัวหน้ากำหนดเอง" }
// Response
{ "cells": [ /* GridCell */ ], "lockedCellCountInPeriod": 12 }
```
ไม่ตรวจกฎ (ไม่เปลี่ยนกะ) · audit ต่อช่อง · `409 VERSION_CONFLICT` / `409 PERIOD_NOT_EDITABLE`

### 6.4 `POST /roster/periods/{periodId}/imports` · นำเข้า CSV
**ใช้ทำอะไร** "นำเข้า CSV" (TB) · **บทบาท** Planner · สถานะ `DRAFT` (หลัง publish ใช้ไม่ได้ · สมมติฐาน · Q-8)
**Content-Type** `multipart/form-data`: `file` (CSV UTF-8) + `options` (JSON)

รูปแบบไฟล์ (ข้อกำหนด §6): 1 แถว = 1 ช่อง
```
employeeNo,date,code
E1023,2026-12-14,D
E1023,2026-12-15,N
```
`code` ∈ `D` `N` `O` `L` `T` · map เป็นรหัสกะของสถานี: `D` → ShiftCode type DAY ค่าเริ่มต้นของสถานี, `N` → NIGHT, `O` → OFF, `T` → TRAINING · `L` ดูกฎธุรกิจ

```jsonc
// options
{ "dryRun": true, "expectedVersionNo": 3,
  "warnOverride": { "reasonCode": "IMPORT", "text": "ตารางจาก Excel เดิม" } }   // ใช้กับทุกข้อ WARN ในไฟล์ (สมมติฐาน · Q-8)
```

**Response**
```jsonc
{
  "importId": 41, "dryRun": true,
  "totals": { "rows": 434, "saved": 0, "passed": 420, "warned": 6, "failed": 8, "staffPassed": 13, "staffFailed": 1 },
  "byStaff": [
    { "staffId": 2004, "employeeNo": "E1102", "status": "FAILED",   // PASSED | WARNED | FAILED
      "checkResult": { /* CheckResult ของตารางทั้งชุดของคนนี้หลังนำเข้า */ } }
  ],
  "rows": [
    { "line": 2, "employeeNo": "E1023", "date": "2026-12-14", "code": "D",
      "status": "OK",                                // OK | WARN | FORMAT_ERROR | UNKNOWN_STAFF | OUT_OF_PERIOD | LEAVE_MISMATCH | RULE_BLOCKED | SKIPPED_STAFF_FAILED
      "errorParams": null, "ruleCodes": [] }
  ],
  "versionNo": 3
}
```

**กฎธุรกิจ**
- ตรวจรูปแบบก่อน (หัวคอลัมน์, วันที่ `YYYY-MM-DD`, รหัส, พนักงานอยู่ในสถานี / rotate เข้า, วันที่อยู่ในรอบ) · แถวรูปแบบผิดไม่หยุดทั้งไฟล์
- **ตรวจกฎทั้งชุดต่อคน:** รวมทุกแถวของคนเดียวกันแล้วตรวจกับตารางทั้งรอบของคนนั้น (ข้อกำหนด §6) · **บันทึกเฉพาะที่ผ่าน:** หน่วยการบันทึก = คน · คนที่ชุดของตัวเองติด BLOCK ไม่บันทึกทุกแถวของคนนั้น (`SKIPPED_STAFF_FAILED`) · คนที่ผ่านบันทึก (สมมติฐานการตีความ · Q-8)
- `L`: planner สร้างลาไม่ได้ → แถว `L` ยอมรับเฉพาะเมื่อมีลาจาก Human OS (อนุมัติหรือรออนุมัติ) ในวันนั้น ไม่งั้น `LEAVE_MISMATCH` · แถวที่เป็นกะทำงานบนวันลาที่อนุมัติ = `RULE_BLOCKED` (`LEAVE_CONFLICT`)
- `T`: สร้างบล็อกอบรมภายในทั้งวันที่ไม่มีหัวข้อ (สมมติฐาน · Q-8)
- ช่องล็อกถูกเขียนทับได้ (การนำเข้าเป็นการตัดสินใจของคน) แต่ได้ `WARN` `CELL_LOCKED`
- ไฟล์ใหญ่สุด 5,000 แถว (สมมติฐาน) · เกิน → `400 VALIDATION_FAILED`
- บันทึกลงเวอร์ชัน WORKING (`manualEditCount` + จำนวนช่อง) · หรือถ้าผู้ใช้เลือกในหน้าจอ ตัดเวอร์ชันใหม่ก่อนด้วย #45 (`origin: IMPORT`)

**Audit** 1 รายการต่อการนำเข้า (ไฟล์, ผลรวม) + 1 รายการต่อช่องที่บันทึก · **Error** `400 VALIDATION_FAILED` (ไฟล์อ่านไม่ได้ / หัวคอลัมน์ผิด) · `409 VERSION_CONFLICT` · `409 PERIOD_NOT_EDITABLE`

### 6.5 `POST /roster/periods/{periodId}/change-log/search`
**ใช้ทำอะไร** "ดูประวัติช่องนี้" (25a) และ "รายการแก้หลัง publish" (27) · **บทบาท** ดูตาราง
```jsonc
// Request
{ "staffId": 2003, "date": "2026-12-19",            // ไม่ใส่ = ทั้งรอบ
  "afterPublishOnly": false, "fromVersion": null, "toVersion": null,
  "page": 1, "perPage": 50, "sort": [{ "field": "at", "dir": "desc" }] }
// Response (list + page/perPage/total)
[
  { "changeId": 9912, "at": "2026-12-17T02:10:00Z", "actor": { "staffId": 9001, "shortName": "วรเชษฐ์ พ.", "role": "PLANNER" },
    "versionNo": 4, "staffId": 2008, "date": "2026-12-17", "before": "OFF", "after": "N",
    "channel": "CELL_EDIT",                         // CELL_EDIT | SWAP | IMPORT | AUTO_ROSTER | REQUEST_APPROVED | HUMAN_OS_PULL | DE_ONSITE
    "reason": { "code": "STAFF_SHORTAGE", "text": "B1 A320 กะ N ขาด" },
    "requestId": null,
    "ack": { "status": "ACKNOWLEDGED", "at": "2026-12-17T02:30:00Z" } }    // หลัง publish เท่านั้น
]
```

---

## 7. อบรม rotate สรุป export

### 7.1 จองอบรม · `POST /roster/training-bookings` (+ `/search`, `/{bookingId}/cancel`)
**ใช้ทำอะไร** "จองอบรม" จากเมนูช่อง · ข้อกำหนด §3.1: planner จองได้ → รอยืนยัน → ยืนยันแล้ว / ยกเลิก · Training (Human OS / LMS) เป็นเจ้าของการยืนยัน
**บทบาท** สร้าง / ยกเลิก: Planner · ค้นหา: ดูตาราง

```jsonc
// POST /roster/training-bookings
{ "dryRun": true, "staffId": 2005, "stationCode": "BKK", "courseCode": "HF", "sessionRef": "LMS-HF-2026-12-19",
  "dates": ["2026-12-19"], "start": null, "end": null,   // null = ทั้งวัน · ใส่ = ช่วงในกะ ("D + อบรม HF 13–15")
  "overrideReasons": [] }
// Response
{ "booking": { /* TrainingBooking status PENDING */ }, "checkResult": { /* CheckResult */ }, "cells": [ /* GridCell */ ] }

// POST /roster/training-bookings/search
{ "stationCode": "BKK", "from": "2026-12-01", "to": "2026-12-31", "statuses": ["PENDING","CONFIRMED"], "staffIds": [], "page": 1, "perPage": 50 }

// POST /roster/training-bookings/{bookingId}/cancel
{ "reason": { "code": "OPERATIONAL", "text": "..." }, "rowVersion": 2 }
```
**กฎธุรกิจ**
- ตรวจกฎกับตาราง: ทับกะ / ทับงาน (`TRAINING_OVERLAP`), ชั่วโมงอบรมนับเป็นชั่วโมงทำงาน (duty / net / rolling 7 วัน), พักระหว่างกะ (25a: "อบรม → N พัก 7 ชม. ✕")
- บล็อกแสดงในตารางทันทีด้วย `status: PENDING` (25a: "อบรม · รอยืนยัน") · ระบบยังนับชั่วโมงอบรมที่รอยืนยันในการตรวจกฎ (สมมติฐาน · Q-10)
- สถานะ `CONFIRMED` / `CANCELLED` มาจากการซิงก์กับ Training (ไม่มี endpoint ให้ frontend ตั้งเอง) · Training ยกเลิก → แจ้ง Planner
- Auto-roster ใช้เฉพาะอบรมที่ยืนยัน (ข้อกำหนด §13: "อบรมที่ยืนยัน") · การจองที่รอยืนยันแสดงเป็นข้อเตือนในข้อมูลนำเข้า
- ส่งคำขอไป Training ไม่สำเร็จ → บันทึก `PENDING` + `DataIssue` และคืนผลสำเร็จ (สมมติฐาน) · ถ้าต้องการ fail ทันทีใช้ `503 UPSTREAM_UNAVAILABLE`

**Audit** ทุกการจอง / ยกเลิก · **Notification** แจ้ง Training (ช่องทางตาม `06`), แจ้งช่างเมื่อยืนยัน (หลัง publish) · **Error** `403` · `409 VERSION_CONFLICT` · `422 RULE_BLOCKED` · `422 OVERRIDE_REASON_REQUIRED` · `503 UPSTREAM_UNAVAILABLE`

### 7.2 อบรมภายในสถานี · `POST /roster/training-blocks`, `PUT/DELETE /roster/training-blocks/{blockId}`
**ใช้ทำอะไร** "อบรมภายใน" (OJT briefing) · Platform เป็นเจ้าของ · ระยะใดก็ตามส่งรหัสกะอบรมไป Human OS (ข้อกำหนด §3.1 "Platform → Human OS") · **บทบาท** Planner
```jsonc
{ "dryRun": true, "stationCode": "BKK", "staffIds": [2007, 2001], "topic": "OJT briefing A320", "courseCode": null,
  "date": "2026-12-16", "start": "07:30", "end": "08:30", "overrideReasons": [] }
// Response
{ "block": { /* TrainingBlock */ }, "checkResult": { /* CheckResult รวมทุกคน */ }, "cells": [ /* GridCell */ ] }
```
- ตรวจกฎเหมือน 7.1 ต่อคน · ช่วงอบรมต้องอยู่ในกะของคนนั้นหรือเป็นทั้งวัน (สมมติฐาน)
- ถ้ารอบ publish แล้ว = การแก้หลัง publish (ต้องมี `reason`, เวอร์ชันใหม่, แจ้งคนที่ได้รับผล)
- **Error** เหมือน 7.1 + `409 PERIOD_NOT_EDITABLE`

### 7.3 Rotate ชั่วคราว · `POST /roster/rotations` (+ `/search`, `PUT /{id}`, `/{id}/cancel`)
**ใช้ทำอะไร** ส่งคนไปช่วยสถานีอื่นชั่วคราว **สถานีสังกัดไม่เปลี่ยน** (ข้อกำหนด §9 · หน้า 20) · แผนย้ายถาวรอยู่ `05`
**บทบาท** สร้าง / แก้ / ยกเลิก: Planner · ค้นหา: ดูตารางของสถานีต้นทางหรือปลายทาง

```jsonc
// POST /roster/rotations
{ "dryRun": true, "staffId": 2020, "toStationCode": "HKT", "startDate": "2026-11-01", "endDate": "2026-12-31",
  "reason": { "code": "SEASONAL_SUPPORT", "text": "ไฮซีซั่น HKT" }, "sourcePlanRef": null, "overrideReasons": [] }
// Response
{
  "rotation": { /* Rotation status PLANNED */ },
  "home": { "stationCode": "BKK", "cellsToClear": [{ "date": "2026-11-01", "shiftCode": "D" }], "coverageDelta": [ /* CoverageDayShift */ ] },
  "target": { "stationCode": "HKT", "qualificationCheck": { /* CheckResult ด่าน 3–5 ที่สถานีปลายทาง */ } },
  "checkResult": { /* รวม */ }
}

// POST /roster/rotations/search
{ "stationCode": "HKT", "direction": "IN", "activeOn": "2026-11-16", "page": 1, "perPage": 50 }   // direction: IN | OUT | BOTH
```
**กฎธุรกิจ**
- ช่วง rotate: ช่องที่สถานีสังกัดล็อก (`rotation.toStationCode`) ระบบล็อกไม่ให้จัดกะที่สถานีสังกัด (หน้า 20) · ยังนับใน headcount ของสถานีสังกัด · ไม่นับใน headcount สถานีปลายทาง แต่นับในความครอบคลุม
- ช่องที่มีกะอยู่แล้วที่สถานีสังกัดในช่วงนั้น: `dryRun` คืน `home.cellsToClear` · บันทึกจริงจะล้างเป็นค่าว่าง (ถ้ารอบสังกัด publish แล้ว = แก้หลัง publish ต้องมีเหตุผล)
- ตรวจ org approval / คุณสมบัติที่สถานีปลายทาง (ด่าน 3–5 · `01`) เป็นข้อเตือน · ไม่ตรวจกฎแรงงานต่างประเทศ (ใช้กลุ่มการจ้างเดิม · ข้อกำหนด §8 ★)
- ต้องมีอนุมัติหรือไม่ ข้อกำหนดไม่ระบุ → ตอนนี้ Planner สร้างได้เลย (Q-13)
- Auto-roster อ่าน rotate จากที่นี่ ("แผน rotate จากแผนกำลังคน" ใน 3a ★ Q-13 ว่าเจ้าของคือ `05` หรือไฟล์นี้)

**Audit** ทุกการเปลี่ยน · **Notification** ช่าง + หัวหน้าสถานีทั้งสองสถานี · **Error** `400` (วันที่) · `403` · `409 VERSION_CONFLICT` · `422 RULE_BLOCKED` (ทับ rotate อื่น `ROTATION_OVERLAP`)

### 7.4 `POST /roster/summary` · สรุปชั่วโมงและความเป็นธรรม (25e)
**บทบาท** ดูตาราง

**Request**
```jsonc
{ "stationCode": "BKK",
  "range": { "mode": "MONTH", "from": "2026-12-01", "to": "2026-12-31" },   // MONTH | ROLLING_7D (เลือกวันเริ่ม) | CUSTOM
  "versionSelector": "WORKING",
  "groupBy": "TEAM", "filters": { /* เหมือน GridQueryState.filters */ },
  "hours": "PLAN_AND_ACTUAL" }                                              // PLAN | ACTUAL | PLAN_AND_ACTUAL
```

**Response**
```jsonc
{
  "range": { "from": "2026-12-01", "to": "2026-12-31" },
  "periodClosed": false,
  "actualsUntil": "2026-12-17", "attendanceSyncedAt": "2026-12-17T23:00:00Z",   // ชั่วโมงจริงมาจากระบบลงเวลา
  "kpis": {
    "plannedDutyMinutes": 142560, "actualDutyMinutes": 141840, "netMinutes": 129960, "staffCount": 13,
    "otMinutes": 1200, "otTop": { "staffId": 2031, "otMinutes": 480 },
    "nightShiftsPerPerson": { "avg": 6.8, "max": 8, "min": 0 },
    "publicHolidayWork": { "personDays": 19, "dates": ["2026-12-05","2026-12-10","2026-12-31"] },
    "ruleViolations": { "staffCount": 2, "ruleCodes": ["REST_BETWEEN_SHIFTS","QUALIFICATION_EXPIRED"] }
  },
  "groups": [
    {
      "groupKey": "TEAM:3", "label": "ทีม A", "memberCount": 4,
      "subtotal": { /* SummaryRow ไม่มี staff */ },
      "rows": [ /* SummaryRow */ ]
    }
  ],
  "definitions": {                                   // footnote ของหน้า (frontend แปลเอง จากรหัส)
    "otBasis": "NET_OVER_48_ROLLING_7D",             // ★ Q-3 (25e เขียนว่า "OT = ชม.จริงเกินแผน")
    "rolling7dLimitMinutes": 4320, "minRestLimitMinutes": 540
  },
  "ruleSetVersion": "BKK-2026.11-v3"
}

// SummaryRow
{
  "staff": { "staffId": 2001, "shortName": "สมชาย ร.", "position": "CS", "teamId": 3, "teamRole": "MEMBER" },
  "workDays": 16, "offDays": 15, "publicHolidayWorkDays": 1,
  "shiftCounts": { "D": 8, "N": 8, "S": 0 },       // ตาม ShiftCode.code ของสถานี
  "nightShifts": 8, "splitShifts": 0,
  "leaveDays": 0, "trainingDays": 0,
  "maxConsecutiveNights": 2,
  "minRestMinutes": 720,
  "plannedDutyMinutes": 11520, "actualDutyMinutes": 11400, "netMinutes": 10440, "otMinutes": 0,
  "maxRolling7d": { "dutyMinutes": 2880, "from": "2026-12-01", "to": "2026-12-07" },
  "nightVsTeamAvg": 1.2,                             // กะดึกของคน − ค่าเฉลี่ยทีม
  "ruleViolationCount": 0,
  "notes": [{ "code": "PERSONAL_EXCEPTION", "params": { "exception": "NO_NIGHT_SHIFT" } }],  // หรือ QUALIFICATION_EXPIRED, SWAPPED, CALLED_IN, OJT
  "highlight": false                                 // ติดกฎหรือสูงกว่าเฉลี่ยมาก (เกณฑ์ ★ Q-14)
}
```
**กฎธุรกิจ**
- ชั่วโมง duty / สุทธิ ตามข้อกำหนด §7.1 / §12: สุทธิหักพักวันละ 1 ครั้ง (≥ 1 ชม. ก่อนทำงานติดต่อกันเกิน 5 ชม. · ม.27) · พักรวมเกิน 2 ชม. ส่วนเกินนับเป็นเวลาทำงาน · คำนวณฝั่ง server เท่านั้น (frontend ไม่คำนวณซ้ำ)
- `maxRolling7d` = ช่วง 7 วันต่อเนื่องที่ duty มากที่สุด (เกณฑ์ 72 ชม. IFA C.6.3) คืนช่วงวันที่ด้วย
- `nightVsTeamAvg` ใช้ค่าเฉลี่ยของกลุ่มที่แสดง (ทีม) · `groupBy = PERSON` ใช้ค่าเฉลี่ยทั้งสถานี (สมมติฐาน)
- คนที่อยู่ไม่เต็มช่วง (rotate / เข้าใหม่) แสดงตามจริง ไม่ปรับสัดส่วน (การคิดตามสัดส่วนเป็นของรายงาน 33a-2 `06`)
- **Error** `400` · `403`

### 7.5 Export · `POST /roster/exports`, `GET /roster/exports/{exportId}`
**ใช้ทำอะไร** หน้าต่าง Export (25f) · ไฟล์สร้างแบบ async (เดือนเต็มหลายสถานีอาจช้า)

**Request**
```jsonc
{
  "type": "ROSTER",                 // ROSTER (ตารางรายวัน) | PERSON_SUMMARY (สรุปรายคนตามตัวกรอง 25e) | HR_DATA
  "format": "XLSX",                 // ROSTER: XLSX | PDF · PERSON_SUMMARY: XLSX · HR_DATA: XLSX | CSV
  "pdf": { "paper": "A3", "orientation": "LANDSCAPE" },     // A4 | A3
  "stationCode": "BKK", "from": "2026-12-01", "to": "2026-12-31",
  "teamIds": [], "positions": ["CS","MECH"],
  "hours": "PLAN_AND_ACTUAL",      // PLAN | ACTUAL | PLAN_AND_ACTUAL
  "groupBy": "TEAM",
  "versionSelector": "PUBLISHED",  // ค่าเริ่มต้น: PUBLISHED ถ้ามี ไม่งั้น WORKING
  "language": "th"                 // th | en (ข้อกำหนด §12 "เลือกภาษาตอนส่งออก") · th = ปี พ.ศ.
}
```
**Response** (`202`) `{ "exportId": 812, "status": "QUEUED" }`

`GET /roster/exports/{exportId}`
```jsonc
{
  "exportId": 812, "status": "READY",                 // QUEUED | RUNNING | READY | FAILED | EXPIRED
  "fileName": "Roster_BKK_2026-12_v3_th.xlsx",
  "downloadUrl": "https://.../signed", "expiresAt": "2026-12-17T04:45:00Z",
  "header": {                                          // พิมพ์ในหัวไฟล์ (25f)
    "stationCode": "BKK", "periodLabel": { "from": "2026-12-01", "to": "2026-12-31" },
    "versionNo": 3, "actualsUntil": "2026-12-17",
    "exportedAt": "2026-12-17T03:45:00Z", "exportedBy": { "staffId": 9001, "shortName": "วรเชษฐ์ พ." },
    "periodClosed": false                              // false → ใส่ป้าย "ยังไม่ปิดเดือน" ในไฟล์
  },
  "warnings": ["PERIOD_NOT_CLOSED"]
}
```
**กฎธุรกิจ**
- หัวไฟล์ทุกไฟล์มี: สถานี ช่วง เวอร์ชัน ชั่วโมงจริงถึงวันไหน วันเวลาส่งออก ผู้ส่งออก (25f)
- `HR_DATA` ก่อนปิดเดือน: อนุญาตแต่ใส่ป้าย "ยังไม่ปิดเดือน" (25f) · ระบุว่าชั่วโมงจริงมาจาก Human OS และเวลาซิงก์ · ไม่มีจำนวนเงิน (ข้อกำหนด §14) · คอลัมน์และรูปแบบไฟล์ ★ รอ HR (Q-15)
- ข้อมูลส่วนบุคคลในไฟล์ตัดตามบทบาทเหมือนหน้าจอ · ผู้ดูได้ชื่อย่อ
- ลิงก์ดาวน์โหลดเป็น signed URL หมดอายุ 1 ชม. (สมมติฐาน) · ไฟล์เก็บ 7 วัน (สมมติฐาน)
- **Audit** ทุกการ export (ประเภท ตัวกรอง จำนวนแถว) เพราะเป็นการเปิดเผยข้อมูลส่วนบุคคล
- **Error** `400` (รูปแบบไม่รองรับกับประเภท) · `403 FORBIDDEN` (เช่น HR_DATA โดยคนที่ไม่ใช่ Planner / HR) · `404` (export ของคนอื่น)

### 7.6 ปฏิทินส่วนตัว · `GET /roster/calendar-feeds/me`, `POST /roster/calendar-feeds/me/rotate`, `GET /roster/calendar-feeds/{token}.ics`
**ใช้ทำอะไร** "ปฏิทินส่วนตัว · ลิงก์ให้ช่างเพิ่มกะของตัวเองลงปฏิทินมือถือ" (25f, หน้าเว็บงานของฉัน `03`)
**บทบาท** ทุกคนที่มีตาราง ได้เฉพาะของตัวเอง · Planner เปิดดูลิงก์ของคนอื่นไม่ได้ (สมมติฐาน: หน้าต่าง 25f แสดงคำอธิบาย / QR สำหรับช่าง ไม่ใช่ลิงก์รายคน)

```jsonc
// GET /roster/calendar-feeds/me
{ "feedUrl": "https://.../roster/calendar-feeds/8f3c...e1.ics", "createdAt": "...", "lastFetchedAt": "...",
  "content": "PUBLISHED_ONLY" }               // รวมเฉพาะตารางที่ publish แล้ว · ไม่รวมร่าง
// POST /roster/calendar-feeds/me/rotate → { "feedUrl": "...ใหม่" } (ลิงก์เก่าใช้ไม่ได้ทันที)
```
`GET /roster/calendar-feeds/{token}.ics` คืน `text/calendar` (ไม่ใช้ envelope · ข้อยกเว้นตามเหตุผลในหัวข้อ 12) · 1 กะ = 1 VEVENT (กะหลายช่วง = หลาย VEVENT) · เวลาเป็น UTC · ไม่ใส่ข้อมูลส่วนบุคคลอื่นนอกจากกะ / อบรม / rotate ของเจ้าของ (PDPA ★ Q-16) · token ผิด → `404`

---

## 8. Draft & Publish

### 8.1 สถานะรอบและเวอร์ชัน
```
            submit              approve             publish
DRAFT ───────────────▶ IN_REVIEW ──────────▶ APPROVED ──────────▶ PUBLISHED ──▶ (ปิดรอบ) SUPERSEDED*
  ▲                        │ reject
  └────────────────────────┘
```
\* ต้นแบบ 27 ใช้คำว่า "ปิดรอบ" ส่วน enum ไฟล์ 00 มี `SUPERSEDED` → ดูหัวข้อ 12 C-4

- เวอร์ชัน: v1 สร้างตอนสร้างรอบ · เวอร์ชันใหม่เกิดจาก ยอมรับผล auto-roster, ดึงจาก Human OS, ตัดเวอร์ชันเอง / ย้อนกลับ (#45), นำเข้าที่เลือกตัดเวอร์ชัน, และ**ทุกการบันทึกหลัง publish**
- แต่ละรอบมีเวอร์ชัน `WORKING` ได้ 1 เวอร์ชัน (`RosterPeriod.currentVersion`) · เวอร์ชันก่อนหน้า `FROZEN` อ่านอย่างเดียว
- การแก้มือก่อน publish สะสมในเวอร์ชัน WORKING (27: "v4 · Auto-roster #18 + แก้มือ 12 ช่อง") (สมมติฐาน · ตีความจากต้นแบบ)
- ส่งอนุมัติ = แช่เวอร์ชันที่ส่ง · ตีกลับ = เวอร์ชันเดิมกลับเป็น WORKING
- กำหนดเวลา (ข้อกำหนด §13 · ตัวอย่างวันที่ ★ รอ HR): ทำร่าง → ส่งอนุมัติ → publish → ครบรับทราบ → ช่วงห้ามแก้ 7 วันก่อนเริ่มรอบ · server เก็บเป็น `milestones` ต่อรอบ (ค่าเริ่มต้นจากค่าตั้งสถานี `06`)

### 8.2 `POST /roster/periods/search` · ภาพรวม (27)
**บทบาท** ดูตาราง (เห็นเฉพาะสถานีที่มีสิทธิ์)
```jsonc
// Request
{ "stationCodes": [], "month": "2027-01",            // หรือ from / to
  "statuses": [], "includeNotStarted": true, "page": 1, "perPage": 50 }
// Response
{
  "counts": { "all": 8, "DRAFT": 2, "IN_REVIEW": 1, "PUBLISHED": 2, "CLOSED": 1, "NOT_STARTED": 2 },
  "items": [
    { "periodId": 91, "stationCode": "BKK", "startDate": "2027-01-01", "endDate": "2027-01-31",
      "status": "DRAFT", "currentVersion": 4, "publishedVersion": null,
      "plannedPublishDate": "2026-12-15", "hardRuleViolations": 0,
      "submittedAt": null, "postPublishEditCount": 0,
      "ack": null },                                 // PUBLISHED: { "acknowledged": 41, "total": 46 }
    { "periodId": null, "stationCode": "HDY", "status": "NOT_STARTED", "plannedPublishDate": "2026-12-15" }
  ],
  "humanOsSyncedAt": "2026-12-09T23:00:00Z"
}
```

### 8.3 `POST /roster/periods` · สร้างรอบ
**บทบาท** Planner
```jsonc
{ "stationCode": "BKK", "startDate": "2027-01-01", "endDate": "2027-01-31",
  "initialSource": "TEAM_PATTERN" }                  // TEAM_PATTERN (ระยะ 2) | HUMAN_OS_PULL (ระยะ 1) | COPY_PREVIOUS (สมมติฐาน)
```
- ระบบใส่ลาที่อนุมัติจาก Human OS อบรมที่ยืนยัน และ rotate ลงร่างตั้งแต่ v1 (ข้อกำหนด §13) · พักร้อนที่ยื่นก่อนเริ่มทำร่างรวมในร่างตั้งแต่แรก
- รอบในสถานีเดียวกันห้ามทับวันกัน → `409 PERIOD_OVERLAP` (ใหม่)
- ช่วงรอบไม่จำเป็นต้องตรงเดือนปฏิทิน (3a ใช้ "รอบ 4–31 ม.ค.") ★ Q-1
- `freezeFrom` = `startDate − freezeDays` (ค่าเริ่มต้น 7 · ตั้งต่อสถานี)
- **Audit** ✓ · **Response** `RosterPeriod` + `milestones` + v1

### 8.4 `GET /roster/periods/{periodId}`
```jsonc
{
  "period": { /* RosterPeriod */ },
  "milestones": { "draftFrom": "2026-12-01", "draftTo": "2026-12-10", "submitBy": "2026-12-15", "publishBy": "2026-12-20",
                  "ackBy": "2026-12-23", "freezeFrom": "2026-12-25", "freezeTo": "2026-12-31" },
  "integrationPhase": "HUMAN_OS_MASTER",
  "workingVersion": { /* RosterVersion */ },
  "submittedBy": null, "approvedBy": null, "rejectedReason": null,
  "myPermissions": {                                 // ใช้ซ่อนปุ่ม · server ยังตรวจทุก request
    "canEdit": true, "editMode": "DIRECT", "canSubmit": true, "canApprove": false, "canPublish": false,
    "canRunAutoRoster": true, "canExportHr": true, "canRemind": true,
    "dutyEngineerWindow": null                       // DE: { "from": "...Z", "to": "...Z" }
  },
  "pendingChangeRequestCount": 2                     // คำขอแก้ตารางจาก DE (`03`)
}
```

### 8.5 เวอร์ชัน · `GET .../versions`, `GET .../versions/compare`, `POST .../versions`
`GET /roster/periods/{periodId}/versions` → `RosterVersion[]` (ใหม่ → เก่า)

`GET /roster/periods/{periodId}/versions/compare?base=3&target=4&includeCells=true`
```jsonc
{
  "base": 3, "target": 4,
  "changedCellCount": 214, "affectedStaffCount": 31,
  "bySource": { "AUTO_ROSTER": 202, "MANUAL": 12 },
  "metrics": { "base": { /* VersionMetrics */ }, "target": { /* VersionMetrics */ } },
  "manualEdits": [ { "staffId": 2031, "date": "2027-01-08", "before": "D", "after": "OFF", "note": "สลับ Mark L. 8–9 ม.ค." } ],
  "cells": [ { "staffId": 2001, "date": "2027-01-04", "before": "D", "after": "N", "source": "AUTO_ROSTER" } ]   // includeCells
}
```

`POST /roster/periods/{periodId}/versions` · **บทบาท** Planner · สถานะ `DRAFT`
```jsonc
{ "action": "SNAPSHOT",          // SNAPSHOT = แช่ WORKING แล้วเปิดเวอร์ชันใหม่ที่เหมือนเดิม | RESTORE = ใช้เวอร์ชันเก่า
  "fromVersion": 3,              // RESTORE เท่านั้น ("เทียบ / ใช้เวอร์ชันนี้", "ย้อนกลับเป็น v3")
  "expectedVersionNo": 4, "note": "ก่อนแก้มือรอบ 2" }
```
- RESTORE สร้างเวอร์ชันใหม่ (`origin: RESTORE`) ไม่ลบเวอร์ชันอื่น · ช่องที่ลา / rotate / อบรมเปลี่ยนไปหลังเวอร์ชันเก่า: ใช้ข้อมูลปัจจุบันจากต้นทาง และตรวจกฎใหม่ทั้งรอบ
- หลัง publish ใช้ RESTORE ไม่ได้ (ต้องแก้แบบมีเหตุผล) → `409 PERIOD_NOT_EDITABLE` (สมมติฐาน)
- **Audit** ✓ · **Error** `409 VERSION_CONFLICT`

### 8.6 `GET /roster/periods/{periodId}/publish-checklist?versionNo=4`
**ใช้ทำอะไร** "ตรวจก่อน publish" (27) + "เทียบรอบก่อน: ความเป็นธรรม OT กะดึก" ที่หัวหน้าสถานีใช้ตัดสิน (ข้อกำหนด §13) · **บทบาท** Planner, SM ◐
```jsonc
{
  "versionNo": 4, "checkedAt": "...", "ruleSetVersion": "BKK-2026.11-v3",
  "canSubmit": true,                                 // ไม่มี RED
  "items": [
    { "code": "HARD_RULES", "level": "GREEN", "params": { "count": 0 } },
    { "code": "CRS_COVERAGE", "level": "GREEN", "params": { "pct": 99.7, "shortMinutes": 240, "resolvedBy": "OT" } },
    { "code": "PENDING_LEAVE", "level": "ORANGE", "params": { "count": 2, "assumption": "NOT_ON_LEAVE" }, "requiresReason": true },
    { "code": "QUALIFICATION_EXPIRING_IN_PERIOD", "level": "ORANGE", "params": { "staffId": 2003, "trainingCode": "HF", "mitigation": "NO_CS_SIGNING" }, "requiresReason": true },
    { "code": "PERSONAL_EXCEPTIONS", "level": "GREEN", "params": { "count": 5, "respected": 5 } },
    { "code": "UNACKED_DATA_ISSUES", "level": "ORANGE", "params": { "count": 1 } }
  ],
  "previousPeriodComparison": {                       // รอบก่อนของสถานีเดียวกัน
    "previousPeriodId": 77,
    "metrics": { "previous": { /* VersionMetrics */ }, "current": { /* VersionMetrics */ } },
    "nightShiftsPerPerson": { "previous": { "avg": 6.8, "max": 8, "min": 0 }, "current": { "avg": 6.5, "max": 7, "min": 4 } }
  }
}
```
- `RED` = publish / ส่งอนุมัติไม่ได้ · `ORANGE` = ต้องมีเหตุผล (ข้อกำหนด §13) · `GREEN` = ผ่าน
- รายการ item และเกณฑ์สี: hard rule ที่ติด = RED · ความครอบคลุม CRS ไม่ครบ = RED ถ้ายังไม่เลือกทางแก้ (OT / เรียกคน) (สมมติฐาน · Q-5) · ที่เหลือตามต้นแบบ 27

### 8.7 `POST .../submit` · `POST .../approve` · `POST .../reject` · `POST .../publish`
**submit** (Planner) · `DRAFT` → `IN_REVIEW`
```jsonc
{ "versionNo": 4, "expectedVersionNo": 4,
  "orangeReasons": [{ "code": "PENDING_LEAVE", "reasonCode": "AWAITING_HR", "text": "HR ตัดสินภายใน 14 ธ.ค." }],
  "note": "" }
```
- ตรวจ checklist ใหม่ฝั่ง server · มี RED → `422 CHECKLIST_BLOCKED` (ใหม่) พร้อม checklist · ORANGE ไม่มีเหตุผลครบ → `422 OVERRIDE_REASON_REQUIRED`
- **Notification** หัวหน้าสถานี ◐ ทุกคนของสถานี (รวมรักษาการ)

**approve** (SM ◐) · `IN_REVIEW` → `APPROVED`
```jsonc
{ "versionNo": 4, "comment": "" }
```
- ผู้อนุมัติต้องไม่ใช่ผู้ส่ง → `403 SELF_APPROVAL_NOT_ALLOWED` · เวอร์ชันต้องตรงกับที่ส่ง → `409 VERSION_CONFLICT`
- **Notification** Planner ผู้ส่ง

**reject** (SM ◐) · `IN_REVIEW` → `DRAFT`
```jsonc
{ "versionNo": 4, "reason": { "code": "FAIRNESS", "text": "กะดึกทีม B สูงกว่ารอบก่อน" } }   // reason บังคับ
```

**publish** (Planner) · `APPROVED` → `PUBLISHED`
```jsonc
{ "versionNo": 4, "expectedVersionNo": 4, "notify": true }
```
**Response**
```jsonc
{ "period": { /* RosterPeriod status PUBLISHED publishedVersion 4 */ },
  "notifiedStaffCount": 46,
  "humanOs": { "phase": 1, "proposalCount": 12, "proposalsSent": false }   // ระยะ 2: { "phase": 2, "pushStatus": "QUEUED" }
}
```
- ต้อง `APPROVED` ก่อน (27: ปุ่ม "Publish (รออนุมัติ)") → ไม่งั้น `409 PERIOD_NOT_EDITABLE`
- ตรวจ checklist ซ้ำ (ข้อมูลต้นทางอาจเปลี่ยนหลังอนุมัติ) · มี RED ใหม่ → `422 CHECKLIST_BLOCKED` (ต้องตีกลับ / แก้)
- สร้าง `Acknowledgement` PENDING ให้ทุกคนที่มีกะในรอบ · เริ่มนับการรับทราบ
- **ระยะ 1:** สร้างรายการข้อเสนอแก้ (§10.2) และ (ตามค่าตั้ง) ส่งทันที · **ระยะ 2:** ส่งตารางไป Human OS และล็อก (§10.4)
- **Notification** ช่างทุกคนในรอบ: "ตาราง publish" อีเมล + ปฏิทิน + หน้าเว็บ (+ LINE เฟส 1) ตามข้อกำหนด §10 · ภาษาตามผู้รับ
- **Audit** ทุก action: ผู้ทำ, เวอร์ชัน, checklist ณ เวลานั้น, เหตุผล

**Error (รวม)** `403 FORBIDDEN` · `403 SELF_APPROVAL_NOT_ALLOWED` · `409 VERSION_CONFLICT` · `409 PERIOD_NOT_EDITABLE` · `422 CHECKLIST_BLOCKED` · `422 OVERRIDE_REASON_REQUIRED` · `503 UPSTREAM_UNAVAILABLE` (ระยะ 2 · publish ยังสำเร็จ สถานะส่งเป็น `FAILED` ให้ retry ด้วย #60 · สมมติฐาน)

### 8.8 การรับทราบ · `.../acknowledgements/search` · `.../acknowledge` · `.../problem-reports` · `.../acknowledgements/remind`
**ติดตาม** (Planner, SM ◐, DE ◐)
```jsonc
// POST /roster/periods/{periodId}/acknowledgements/search
{ "statuses": ["PENDING","VIEWED"], "teamIds": [], "page": 1, "perPage": 100 }
// Response
{ "summary": { "total": 46, "acknowledged": 41, "pending": 5, "problemReported": 1 },
  "items": [ { "staffId": 2003, "shortName": "ธนากร ส.", "versionNo": 4, "status": "VIEWED", "notifiedAt": "...", "viewedAt": "...", "remindCount": 1,
               "pendingChanges": [ { "changeId": 9910, "date": "2026-12-18", "summary": { "code": "NO_CS_SIGNING", "params": {} } } ] } ] }
```
**รับทราบ** (ช่าง · เฉพาะตัวเอง · เรียกจากหน้าเว็บงานของฉัน `03`)
```jsonc
// POST /roster/periods/{periodId}/acknowledge
{ "versionNo": 4 }                                   // เวอร์ชันที่ช่างเห็น · เก่ากว่าเวอร์ชันล่าสุดที่กระทบตัวเอง → 409 VERSION_CONFLICT
```
**แจ้งปัญหา** (ช่าง)
```jsonc
// POST /roster/periods/{periodId}/problem-reports
{ "versionNo": 4, "dates": ["2027-01-08"], "text": "วันที่ 8 ติดสอบ" }
```
→ `Acknowledgement.status = PROBLEM_REPORTED` · แจ้ง Planner + SM ◐ · การแก้ปัญหาทำผ่านการแก้หลัง publish ตามปกติ (สมมติฐาน: ไม่มี workflow แยก) · `ProblemReport` ปิดได้ด้วยการแก้ตาราง (`resolution`) ★ Q-17

**แจ้งเตือนซ้ำ** (Planner, SM ◐)
```jsonc
// POST /roster/periods/{periodId}/acknowledgements/remind
{ "staffIds": [2003, 2015] }                         // ว่าง = ทุกคนที่ยังไม่รับทราบ
→ { "remindedCount": 5 }
```
**กฎธุรกิจ**
- แก้หลัง publish → เฉพาะ `affectedStaffIds` กลับเป็น `PENDING` กับเวอร์ชันใหม่ · คนอื่นคงสถานะเดิม (ข้อกำหนด §13)
- `VIEWED` บันทึกเมื่อช่างเปิดดูตาราง (27: "ยังไม่เปิดดู")
- กำหนดเวลารับทราบ (`milestones.ackBy`) และการแจ้งเตือนอัตโนมัติก่อน / หลังเลยกำหนด ★ ค่าตั้ง (`06`)
- **Audit** รับทราบ / แจ้งปัญหา / แจ้งเตือนซ้ำ · **Error** `403` (รับทราบแทนคนอื่น) · `404` · `409 VERSION_CONFLICT` · `409 ACK_NOT_REQUIRED` (ใหม่ · ไม่มีอะไรต้องรับทราบ)

### 8.9 ช่วงห้ามแก้
- ช่วง `freezeFrom` … วันก่อน `startDate` (ค่าเริ่มต้น 7 วันก่อนเริ่มรอบ · ข้อกำหนด §13 · ตั้งต่อสถานี)
- Planner: ทุก write ที่เปลี่ยนช่องในรอบนี้ (#9 #10 #12 #15 #17 #21) ได้ `APPROVAL_REQUIRED` (`FREEZE_PERIOD`) → ต้องส่ง `requestApproval: true` → `RosterRequest` `SCHEDULE_CHANGE` ไปหัวหน้าสถานี · ไม่ส่ง → `409 FROZEN_PERIOD`
- หัวหน้าสถานี: แก้ได้พร้อมเหตุผล (27)
- `GridCell.editable` / `myPermissions.editMode` สะท้อนค่านี้ให้ frontend

### 8.10 Duty engineer · แก้หน้างาน
- ใช้ #9 / #10 เหมือนคนอื่น · server ตรวจหน้าต่าง: กะที่ DE อยู่เวรปัจจุบัน + กะถัดไป ภายใน `dutyEngineerEditWindowHours` (ค่าเริ่มต้น 24 · ตั้งต่อสถานี `06`)
- ต้องมี `reason` ทุกครั้ง · ผลเป็นการแก้หลัง publish (เวอร์ชันใหม่ แจ้งเฉพาะคนที่ได้รับผล) · `change-log.channel = DE_ONSITE`
- การเปลี่ยน / สลับคนรายเที่ยวบิน เหตุการณ์ด่วน ยืดกะ อยู่ใน `01` / `03` · ถ้ามีผลต่อกะในตาราง ระบบสร้างการแก้หลัง publish ผ่าน service เดียวกัน
- นอกหน้าต่าง → `403 OUTSIDE_DUTY_WINDOW` → ใช้คำขอแก้ตาราง (§8.11)

### 8.11 คำขอแก้ตาราง (`RosterRequest` type `SCHEDULE_CHANGE` · endpoint อยู่ `03`)
payload ที่ไฟล์นี้กำหนด:
```jsonc
{
  "periodId": 77, "baseVersionNo": 4,
  "changes": [ { "staffId": 2003, "date": "2026-12-22", "shiftCode": "OFF" } ],   // CellChange
  "origin": "DUTY_ENGINEER",                         // DUTY_ENGINEER | FREEZE_APPROVAL
  "checkResult": { /* CheckResult ตอนยื่น */ }
}
```
- ผู้อนุมัติ: Planner หรือหัวหน้าสถานี ◐ สำหรับ `DUTY_ENGINEER` · หัวหน้าสถานี ◐ สำหรับ `FREEZE_APPROVAL` (ข้อกำหนด §13 · 27)
- อนุมัติ → server นำ `changes` เข้า #9 (ตรวจกฎใหม่ ณ เวลาอนุมัติ, เวอร์ชันใหม่, แจ้งคนที่ได้รับผล) · ถ้าเวอร์ชันเปลี่ยนจน `rowVersion` ไม่ตรง ให้ตรวจกฎกับตารางปัจจุบัน ไม่ใช่ปฏิเสธทันที (สมมติฐาน) · ติด BLOCK → อนุมัติไม่ได้ (`422 RULE_BLOCKED`)
- 27 แสดง "คำขอแก้จาก duty engineer · N รายการ" จาก `POST /roster/requests/search` (`03`) กรอง `type = SCHEDULE_CHANGE`, `periodId`

### 8.12 `GET /roster/shift-edit-summaries?stationCode=BKK&date=2026-12-17&shiftCode=N`
**ใช้ทำอะไร** "สรุปการแก้ท้ายกะ" (ข้อกำหนด §13) · **บทบาท** Planner, SM ◐, DE ◐
```jsonc
{
  "stationCode": "BKK", "date": "2026-12-17", "shiftCode": "N",
  "shiftWindow": { "startAt": "2026-12-17T12:00:00Z", "endAt": "2026-12-18T00:00:00Z" },
  "dutyEngineer": { "staffId": 2010, "shortName": "..." },
  "rosterChanges": [ /* change-log items ช่วงกะ */ ],
  "requestsCreated": [ { "requestId": 612, "type": "SCHEDULE_CHANGE", "status": "PENDING" } ],
  "unacknowledged": [ { "staffId": 2008, "changeId": 9912 } ],
  "counts": { "cellChanges": 3, "swaps": 1, "callouts": 0, "extensions": 1 }
}
```
- ใครได้รับสรุป อัตโนมัติหรือไม่ และรวมการเปลี่ยนรายเที่ยว (`01`) หรือไม่ ★ Q-18 · ตอนนี้เป็น read model ที่เรียกดูได้ และ (สมมติฐาน) ส่งอีเมลให้ Planner + SM ◐ เมื่อจบกะ

---

## 9. Auto-roster

> ข้อกำหนด §17: Auto-roster อยู่ **"ภายหลัง"** (ไม่อยู่ในเฟสแรก ★) · API ออกแบบไว้ให้ครบเพื่อไม่ต้องแก้โมเดลรอบ / เวอร์ชันภายหลัง

### 9.1 `POST /roster/auto-roster/runs` · สร้าง run + ตรวจข้อมูลนำเข้า
**บทบาท** Planner · รอบต้อง `DRAFT`
```jsonc
{ "stationCode": "BKK", "periodId": 91, "startDate": "2027-01-04", "endDate": "2027-01-31",   // ช่วงย่อยของรอบได้
  "baseVersionNo": 3 }                                // ตารางเดิมที่ใช้เทียบ / "แก้จากตารางเดิมให้น้อยที่สุด"
```
**Response** `AutoRosterRun` (status `INPUT_CHECK` → `READY` หรือคงที่ถ้ามี BLOCK) โดย `inputCheck`:
```jsonc
[
  { "code": "FLIGHT_SCHEDULE", "level": "OK", "params": { "customers": ["XA","XB","XC","XD"], "updatedAt": "2027-01-..Z" } },
  { "code": "MANNING_STANDARD", "level": "OK", "params": { "ruleCount": 38 } },
  { "code": "QUALIFICATIONS", "level": "OK", "params": { "staffCount": 46, "qualificationCount": 612, "expiringCount": 5 } },
  { "code": "AUTHORIZATION_TIERS", "level": "OK", "params": {} },
  { "code": "LEAVE_TRAINING_AVAILABILITY", "level": "WARN", "params": { "pendingLeaveCount": 2, "assumption": "NOT_ON_LEAVE" } },
  { "code": "SHIFT_PATTERNS_EXCEPTIONS", "level": "OK", "params": { "exceptionCount": 5, "byType": { "NO_NIGHT_SHIFT": 2, "OJT": 1 } } },
  { "code": "ROTATION_PLAN", "level": "OK", "params": { "in": 0, "out": 0 } },
  { "code": "FAIRNESS_BALANCE", "level": "OK", "params": { "lookbackPeriods": 3 } },
  { "code": "LOCKED_CELLS", "level": "OK", "params": { "count": 12 } }
]
```
- `level`: `OK` | `WARN` (คำนวณได้ แสดงสมมติฐาน เช่น "ลารออนุมัติจะถือว่าไม่ลา" ตาม 3a) | `BLOCK` (ขาดข้อมูลจำเป็น เช่น ไม่มี manning / ไม่มีรหัสกะ)
- ลารออนุมัติ: ถือว่า**ไม่ลา** (3a) · อบรม: ใช้เฉพาะที่ยืนยัน · ยอดสะสมความเป็นธรรม 3 รอบก่อน (3a)
- **Error** `403` · `409 PERIOD_NOT_EDITABLE` · `409 RUN_IN_PROGRESS` (ใหม่ · มี run ที่กำลังคำนวณในรอบเดียวกัน)

### 9.2 `POST .../runs/search` · `GET .../runs/{runId}` · `POST .../runs/{runId}/validate`
- search: `{ "stationCode", "periodId", "statuses", "page", "perPage" }` → `AutoRosterRun[]`
- GET: frontend poll ระหว่าง `COMPUTING` (แนะนำทุก 3 วินาที) อ่าน `progress`
- validate: ตรวจข้อมูลนำเข้าใหม่ (เช่นหลังลาได้อนุมัติ) · ถ้าผลเคยคำนวณแล้วและข้อมูลนำเข้าเปลี่ยน → run เป็น `STALE`

### 9.3 `PUT /roster/auto-roster/runs/{runId}/weights`
**ใช้ทำอะไร** "SOFT · น้ำหนัก · ปรับได้เฉพาะรอบนี้ ค่าเริ่มต้นมาจากหน้า Rules" (3a) · **บทบาท** Planner
```jsonc
{ "rowVersion": 2,
  "softWeights": [ { "ruleId": 41, "weight": 8 }, { "ruleId": 42, "weight": 7 } ] }   // 0–10 (สมมติฐาน ตามตัวเลขในต้นแบบ)
```
- hard rule แก้ไม่ได้ที่นี่ (แก้ที่ Rules `06`) · ส่ง ruleId ที่เป็น HARD → `400 VALIDATION_FAILED`
- ไม่เปลี่ยนค่าเริ่มต้นใน Rules · บันทึกใน run และ audit
- ถ้ามีผลแล้ว → run เป็น `STALE` จนกว่าจะคำนวณใหม่ ("ปรับน้ำหนักแล้วคำนวณใหม่")

### 9.4 `POST .../runs/{runId}/compute` · `POST .../runs/{runId}/cancel`
- compute: `{ "rowVersion": 3, "timeLimitSec": 300 }` → `202` `{ "runId", "status": "QUEUED" }` · ต้อง `READY` / `COMPLETED` / `STALE` · `inputCheck` มี BLOCK → `422 INPUT_CHECK_BLOCKED` (ใหม่)
- คำนวณใหม่บน run เดิมแทนผลเดิม · ผลเก่าเก็บใน audit (สมมติฐาน · Q-19)
- solver ใช้ rule engine ตัวเดียวกับการแก้มือ: ทุกกะที่เสนอผ่าน hard · soft จัดลำดับตามน้ำหนัก · ช่องล็อกไม่เปลี่ยน · คนที่ rotate ออกไม่จัด
- เสร็จแล้วแจ้ง Planner ผู้สั่ง (หน้าเว็บ) · ล้มเหลว → `FAILED` + `errorCode` ใน run
- cancel: `{}` → `CANCELLED`

### 9.5 `GET /roster/auto-roster/runs/{runId}/result`
```jsonc
{
  "runId": 18, "computedAt": "2027-..Z", "durationSec": 134, "baseVersionNo": 3,
  "metrics": { "base": { /* VersionMetrics "จัดมือ" */ }, "solver": { /* VersionMetrics */ } },
  "changedCellCount": 214,
  "unresolvedSlots": [
    {
      "slotId": "u-1",
      "date": "2027-01-22", "startAt": "2027-01-22T12:00:00Z", "endAt": "2027-01-22T16:00:00Z",
      "requirement": { "category": "B1", "aircraftTypeCode": "A350", "crs": true, "airlineCode": "XD" },
      "eligibleStaff": [                             // "ผู้มีสิทธิ์ 3 คน" และเหตุที่ใช้ไม่ได้
        { "staffId": 2004, "blockedBy": ["TRAINING_OVERLAP"] },
        { "staffId": 2011, "blockedBy": ["REST_BETWEEN_SHIFTS"] }
      ],
      "alternatives": [                              // ระบบตรวจแต่ละทางเลือกด้วย rule engine
        { "alternativeId": "a-1", "kind": "OT", "staffId": 2004, "otMinutes": 240,
          "checkResult": { "outcome": "PASS" }, "context": { "otMinutesThisMonth": 600 },
          "changes": [ /* CellChange / OT plan */ ] },
        { "alternativeId": "a-2", "kind": "CALL_IN", "staffId": 2009,
          "checkResult": { "outcome": "WARN", "items": [{ "ruleCode": "TYPE_RATING_MISSING", "params": { "aircraftTypeCode": "A350", "limitation": "NON_CRS_ONLY" } }] } },
        { "alternativeId": "a-3", "kind": "ROTATE_IN", "fromStationCode": "HKT",
          "checkResult": { "outcome": "BLOCK", "items": [{ "ruleCode": "SEASONAL_BLOCK", "params": { "season": "HIGH" } }] } }
      ]
    }
  ],
  "nightDistribution": [                             // กราฟ "การกระจายกะดึกต่อคน" (3a)
    { "staffId": 2001, "employeeNo": "E1023", "cumulativePrevious": 18, "thisRun": 6 }
  ],
  "teamNightAverage": 7.1
}
```

### 9.6 `POST .../runs/{runId}/changes/search`
"ดูรายการเปลี่ยนแปลง 214 กะ" · `{ "staffIds": [], "dates": [], "page": 1, "perPage": 100 }` → `[{ staffId, date, before, after, reasonCodes: ["FAIRNESS","COVERAGE"] }]`

### 9.7 `POST /roster/auto-roster/runs/{runId}/accept`
**ใช้ทำอะไร** "บันทึกเป็น Draft v4 แล้วเปิดตรวจ" · ยอมรับทั้งหมดหรือบางส่วน · **บทบาท** Planner
```jsonc
{
  "mode": "PARTIAL",                                 // ALL | PARTIAL
  "include": { "staffIds": [2001, 2002], "from": "2027-01-04", "to": "2027-01-17" },   // PARTIAL: ขอบเขตที่รับ
  "excludeCells": [{ "staffId": 2031, "date": "2027-01-08" }],
  "unresolvedDecisions": [ { "slotId": "u-1", "alternativeId": "a-1" } ],              // ไม่ตัดสิน = ปล่อยเป็นช่องขาด
  "expectedVersionNo": 3,
  "overrideReasons": []
}
```
**Response** `{ "versionNo": 4, "appliedCellCount": 202, "skippedCellCount": 12, "checkResult": { /* CheckResult ทั้งรอบ */ } }`
- สร้างเวอร์ชันใหม่ `origin: AUTO_ROSTER` + `autoRosterRunId` · run → `ACCEPTED`
- รับบางส่วนอาจทำให้ขอบรอยต่อผิดกฎ (เช่น พักระหว่างกะ) → ตรวจกฎทั้งรอบหลังรวม · ติด BLOCK → `422 RULE_BLOCKED` พร้อมรายการ (ไม่บันทึก)
- ทางเลือก OT: สร้างแผน OT (`RosterRequest` type `OT` ของ `03`, planned) · CALL_IN: เปลี่ยนช่อง (สมมติฐาน · Q-19)
- เวอร์ชัน WORKING เปลี่ยนไปหลังเริ่ม run (`expectedVersionNo` ไม่ตรง) → `409 VERSION_CONFLICT` · ผู้ใช้เลือกคำนวณใหม่หรือยอมรับทับ (ส่ง `expectedVersionNo` ล่าสุด)
- **Audit** ✓ (run id, น้ำหนัก, ruleSetVersion, จำนวนช่อง)

---

## 10. เชื่อม Human OS

### 10.1 `POST /roster/periods/{periodId}/human-os/pull` · (ระยะ 1)
**บทบาท** Planner · ดึงตารางของรอบจาก Human OS → เวอร์ชันใหม่ `origin: HUMAN_OS_PULL` (ช่อง `origin: HUMAN_OS`)
```jsonc
{ "keepProposals": true }      // true = ข้อเสนอแก้ที่ยังไม่ถูกทำใน Human OS คงไว้บนตารางที่ดึงมา
→ { "versionNo": 5, "changedFromHumanOs": 7, "proposalsStillOpen": 3, "proposalsApplied": 9, "syncedAt": "...Z" }
```
- ระบบดึงอัตโนมัติทุกวันด้วย (ข้อกำหนด §3.1 "ตรวจความไม่ตรงกันทุกวัน") · endpoint นี้สำหรับดึงทันที
- ข้อเสนอที่ Human OS ทำตามแล้ว → ปิดอัตโนมัติ · **Error** `503 UPSTREAM_UNAVAILABLE`

### 10.2 `GET /roster/periods/{periodId}/human-os/proposals` · (ระยะ 1)
```jsonc
{
  "items": [
    { "proposalId": 301, "staffId": 2003, "employeeNo": "E1077", "date": "2026-12-19",
      "humanOsShiftCode": "N", "proposedShiftCode": "D", "reason": { "code": "REST_BETWEEN_SHIFTS" },
      "status": "OPEN",                              // OPEN | SENT | APPLIED | REJECTED_IN_HUMAN_OS | OBSOLETE
      "sentAt": null }
  ],
  "summary": { "open": 12, "sent": 0, "applied": 0 }
}
```

### 10.3 `POST /roster/periods/{periodId}/human-os/proposals/send` · (ระยะ 1)
```jsonc
{ "proposalIds": [], "channel": "API" }   // ว่าง = ทุกข้อ OPEN · channel: API | FILE ★ Q-20 (Human OS มี API หรือไม่)
→ { "sentCount": 12, "file": null }       // FILE: { exportId } ใช้ #26 ดาวน์โหลด
```
- บทบาท Planner · ผู้รับใน Human OS / HR ได้รับแจ้ง · audit ✓

### 10.4 `GET /roster/periods/{periodId}/human-os/push-status` · (**ระยะ 2**)
```jsonc
{ "versionNo": 6, "status": "LOCKED",     // QUEUED | SENDING | SENT | LOCKED | FAILED
  "attempts": 1, "lastAttemptAt": "...Z", "error": null, "lockedInHumanOsAt": "...Z" }
```

### 10.5 `POST /roster/periods/{periodId}/human-os/push` · (**ระยะ 2**)
- retry เมื่อ `FAILED` · หลัง publish และทุกการแก้หลัง publish ระบบส่งอัตโนมัติ (เวอร์ชันล่าสุด)
- Human OS ล็อกการแก้ตารางในรอบที่ publish ★ (ฝั่ง Human OS)
- **Error** `409 PERIOD_NOT_EDITABLE` (ยังไม่ publish) · `503 UPSTREAM_UNAVAILABLE`

### 10.6 ผลกระทบจาก Human OS ต่อรอบที่ publish แล้ว (ทั้งสองระยะ)
- ลาที่อนุมัติหลัง publish → ระบบสร้าง open shift อัตโนมัติ (`03`) และช่องแสดง `leave` + `openShiftRequestId` (ข้อกำหนด §13) · การเปลี่ยนนี้สร้างเวอร์ชันใหม่หรือไม่ ★ Q-7
- ลาป่วย / ฉุกเฉิน ใช้ขั้นตอนเหตุการณ์ด่วน (`03`)
- รหัสกะเปลี่ยนใน Human OS → `DataIssue` ไม่แก้ตารางเอง

---

## 11. รหัส error เพิ่มเติม (เสนอเพิ่มในไฟล์ 00 §6)

| HTTP | errorCode | ความหมาย |
|---|---|---|
| 403 | `OUTSIDE_DUTY_WINDOW` | Duty engineer แก้ช่องนอกหน้าต่างเวรตัวเอง + กะถัดไป |
| 409 | `PERIOD_NOT_EDITABLE` | สถานะรอบไม่ให้ทำ action นี้ (เช่น IN_REVIEW, ยังไม่ APPROVED ตอน publish) |
| 409 | `PERIOD_OVERLAP` | สร้างรอบทับวันกับรอบเดิมของสถานี |
| 409 | `RUN_IN_PROGRESS` | มี auto-roster run กำลังคำนวณในรอบนี้ |
| 409 | `ACK_NOT_REQUIRED` | ไม่มีเวอร์ชันที่ต้องรับทราบ |
| 410 | `SUGGESTION_EXPIRED` | ข้อเสนอจาก dryRun หมดอายุ / ตารางเปลี่ยนแล้ว |
| 422 | `CHECKLIST_BLOCKED` | ตรวจก่อน publish มีรายการแดง · `responseData` = checklist |
| 422 | `INPUT_CHECK_BLOCKED` | ข้อมูลนำเข้า auto-roster ไม่พอ |

---

## 12. ข้อที่ต่างจาก / ต้องเพิ่มในไฟล์ 00

| # | เรื่อง | ไฟล์ 00 | ไฟล์นี้ | เหตุผล |
|---|---|---|---|---|
| C-1 | `RosterEntry` | ไม่มี `locked`, `origin`, `rotateToStation`, สถานะ / ชนิดของ `trainingBlocks` | `GridCell` เพิ่ม `locked`, `origin`, `rotation.toStationCode`, `trainingBlocks[].kind/status`, `patternShiftCode`, `deviation` | 25a (🔒, "อบรม · รอยืนยัน"), 25c / 20 (ไป HKT ที่สถานีสังกัด), 25d (กรอบม่วง / ส้ม), ระยะ 1 (ข้อเสนอแก้) · เสนอเพิ่ม field ใน entity |
| C-2 | `RosterEntry.checkSeverity` | `PASS` \| `WARN` \| `BLOCK` | เพิ่ม `APPROVAL_REQUIRED` | ให้ตรงกับ `CheckResult.outcome` (เช่น ขยายกะ > 12 ชม.) |
| C-3 | `RosterEntry.leave` | object เดียว | คงเดิม | ถ้าวันเดียวมีลาหลายรายการ (ครึ่งวัน) ต้องเป็น array ★ Q-21 |
| C-4 | `RosterPeriod.status` | DRAFT · IN_REVIEW · APPROVED · PUBLISHED · SUPERSEDED | ต้นแบบ 27 มี "ปิดรอบ" และ "ยังไม่เริ่ม" | "ยังไม่เริ่ม" = ไม่มี period (search คืน `NOT_STARTED`) · "ปิดรอบ" เสนอเพิ่ม `CLOSED` (หลัง `endDate` + ส่ง Human OS แล้ว) แยกจาก `SUPERSEDED` ★ Q-22 |
| C-5 | `RosterPeriod` | ไม่มี milestones / integrationPhase | เพิ่มใน view ของ #42 | กำหนดเวลาใน 27 และระยะ 1 / 2 |
| C-6 | รูปแบบ endpoint แก้ | `PUT /roster/{resource}/{id}` | ใช้ command `POST /roster/periods/{periodId}/cell-changes` / `swaps` | ช่องว่างไม่มี `entryId`, ต้องแก้หลายช่องเป็น transaction เดียว และต้อง `dryRun` · ยังส่ง `rowVersion` ต่อช่อง |
| C-7 | ชื่อ resource | kebab-case พหูพจน์ | ใช้ `/roster/periods` (ไม่ใช่ `/roster/roster-periods`) และ `/roster/grid`, `/roster/summary` (read model ไม่ใช่ resource) | อยู่ใต้ `/roster` แล้ว ไม่ต้องซ้ำคำ |
| C-8 | Envelope | ทุก response | `GET /roster/calendar-feeds/{token}.ics` คืน `text/calendar` ล้วน | แอปปฏิทินอ่าน envelope ไม่ได้ |
| C-9 | HTTP 202 / 410 | ไม่ได้กล่าวถึง | export, compute ใช้ `202` · ข้อเสนอหมดอายุ `410` | งาน async / ข้อมูลหมดอายุ |
| C-10 | รหัส error | §6 | เพิ่ม 8 รหัส (หัวข้อ 11) | |

---

## 13. คำถามที่ยังเปิด (★ = ต้องได้คำตอบก่อนพัฒนาเฟสแรก)

| # | ★ | คำถาม | ถามใคร | ผลต่อ API |
|---|---|---|---|---|
| Q-1 | ★ | รอบตาราง = เดือนปฏิทินเสมอ หรือกำหนด startDate / endDate เองได้ (3a ใช้ "4–31 ม.ค.") · รอบหมุนเวียนทีมต่อเนื่องข้ามรอบอย่างไร | Planner / HR | `POST /roster/periods`, กำหนดเวลา |
| Q-2 | ★ | 72 ชม. ใน 7 วัน (IFA C.6.3) นับ duty รวมพักหรือไม่ (ข้อกำหนด §7.1) | HR / QA | `DUTY_HOURS_ROLLING_7D`, `maxRolling7d` |
| Q-3 | ★ | นิยาม OT: "ชั่วโมงสุทธิใน 7 วันที่เกิน 48" (ข้อกำหนด §7.1) ขัดกับ footnote 25e "OT = ชม.จริงเกินแผน" · 7 วันแบบ rolling หรือสัปดาห์ปฏิทิน · OT ของกะเกิน 8–9 ชม./วัน (ม.23) และช่วงว่างของกะสองช่วง | HR / กฎหมาย | `otMinutes`, `definitions.otBasis` |
| Q-4 | | ชั่วโมงและ "สูงสุดใน 7 วัน" ของมุมมอง 7 วัน / เดือน ต้องรวมวันก่อนช่วง (rolling ข้ามขอบ) หรือคิดเฉพาะในช่วง | Planner | `HoursTotals.maxRolling7d` |
| Q-5 | ★ | ความครอบคลุม CRS / ขั้นต่ำคนต่อกะ: ในร่างแค่เตือน หรือบันทึกไม่ได้ (ข้อกำหนด §7.2 "Manning … บังคับ · ห้ามบันทึก") · ด่านแดงก่อน publish นับอะไรบ้าง | Planner / QA | #9 severity, checklist |
| Q-6 | | ระหว่าง IN_REVIEW / APPROVED Planner แก้ได้ไหม (ถ้าได้ ต้องกลับไปอนุมัติใหม่ไหม) · ถอนการส่งอนุมัติได้ไหม | หัวหน้าสถานี | #9, #47–50 |
| Q-7 | ★ | แก้หลัง publish: ทุกการบันทึก = เวอร์ชันใหม่ (ข้อกำหนด §13) แต่ 27 แสดง "v3 · แก้หลัง publish 6 ครั้ง" (เลขเวอร์ชันไม่ขยับ) · ลาที่อนุมัติหลัง publish / open shift สร้างเวอร์ชันใหม่ไหม | Planner / HR | `RosterVersion`, การรับทราบ |
| Q-8 | ★ | CSV: "ตรวจทั้งชุดต่อคน บันทึกเฉพาะที่ผ่าน" = หน่วยบันทึกเป็นคน (ที่เสนอ) หรือรายแถว · WARN ในไฟล์ใช้เหตุผลเดียวทั้งไฟล์ได้ไหม · `L` / `T` หมายถึงอะไร (ลาต้องมีใน Human OS? `T` = อบรมภายในทั้งวัน?) · รองรับกะสองช่วง (`S`) ไหม · ใช้หลัง publish ได้ไหม | Planner | #12 |
| Q-9 | | ข้อยกเว้นรายคน (ไม่ทำกะดึก ฯลฯ) เป็น hard หรือ soft · ใครตั้ง เก็บที่ไหน | Planner / HR | `PERSONAL_EXCEPTION` |
| Q-10 | | อบรมที่จองแต่ยังรอยืนยัน นับชั่วโมงในการตรวจกฎไหม · Training ยกเลิกแล้วช่องกลับเป็นอะไร | Training | #15 |
| Q-11 | ★ | สิทธิ์ export (ตาราง / สรุป / ข้อมูล HR) และบทบาท Training / Commercial / ผู้ดู เห็นตารางระดับไหน | IT / HR | §2 |
| Q-12 | | มุมมองที่บันทึก แชร์ให้คนอื่น / ตั้งเป็นค่าเริ่มต้นของสถานีได้ไหม | Planner | #5–8 |
| Q-13 | ★ | Rotate ชั่วคราวต้องมีผู้อนุมัติไหม · เจ้าของข้อมูลคือหน้าแผนกำลังคน (`05`) หรือหน้าจัดตาราง · ช่วงที่ทับรอบที่ publish แล้วทำอย่างไร | Planner / LM Manager | #20–23 |
| Q-14 | | เกณฑ์ "สูงกว่าเฉลี่ยมาก" ใน 25e | Planner | `highlight` |
| Q-15 | ★ | รูปแบบไฟล์และคอลัมน์ข้อมูลสำหรับ HR, รอบเงินเดือน (ข้อกำหนด §14) | HR | #25 `HR_DATA` |
| Q-16 | | ลิงก์ ICS แบบไม่ต้องล็อกอินผ่านนโยบาย PDPA / IT ไหม (มีชื่อสถานี / เวลางานของคน) | IT / PDPA | #27–29 |
| Q-17 | | "แจ้งปัญหา" ต้องมีการตอบกลับ / ปิดเรื่องอย่างเป็นทางการไหม · ระหว่างนั้นถือว่ารับทราบหรือยัง | Planner | #53 |
| Q-18 | | สรุปการแก้ท้ายกะ ส่งให้ใคร อัตโนมัติไหม รวมการเปลี่ยนคนรายเที่ยว (`01`) ไหม | หัวหน้าสถานี | #55 |
| Q-19 | | Auto-roster: คำนวณใหม่ = run ใหม่หรือทับ run เดิม · ทางเลือก OT / เรียกคน เมื่อยอมรับแล้วสร้างอะไร (คำขอ OT ที่วางแผน?) | Planner | #35, #39 |
| Q-20 | ★ | Human OS มี API รับข้อเสนอแก้ (ระยะ 1) / รับตารางและล็อก (ระยะ 2) หรือใช้ไฟล์ · ระยะ 2 จะทำหรือไม่ (ข้อกำหนด §3.1, §18) · ระยะ 1 ยังต้องมีขั้นอนุมัติ / รับทราบใน Platform ไหม | HR / IT | §10, §8.7 |
| Q-21 | | ลาครึ่งวัน / หลายรายการในวันเดียวมีไหม | HR | `leave` เป็น array |
| Q-22 | | "ปิดรอบ" เกิดเมื่อไร (หลังสิ้นรอบ? หลังส่ง Human OS? หลังปิดเดือนเงินเดือน?) และหลังปิดแก้ได้ไหม | HR | `RosterPeriod.status` |
| Q-23 | ★ | กำหนดเวลา (ทำร่าง 1–10, อนุมัติ 15, publish 20, รับทราบ 23, ช่วงห้ามแก้ 7 วัน) เป็นค่าตั้งต่อสถานีหรือทั้งองค์กร · ระบบบังคับ (เลยกำหนดแล้วทำอะไร) หรือแค่เตือน | HR | `milestones` |
| Q-24 | | หน้าต่าง duty engineer "เวรตัวเองและกะถัดไป ภายใน 24 ชม." นับจากเวลาปัจจุบันหรือจากเริ่มเวร · DE ที่ไม่อยู่เวรแก้ได้ไหม | หัวหน้าสถานี | #9 `OUTSIDE_DUTY_WINDOW` |
