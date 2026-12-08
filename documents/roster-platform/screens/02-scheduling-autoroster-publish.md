# วิเคราะห์หน้าจอ · 02 จัดตารางเข้างาน · Auto-roster · Draft & Publish

**สำหรับ:** ทีม frontend · **ฉบับ:** v0.1 · 7 Dec 2026
**API:** `../api-spec/02-scheduling-autoroster-publish.md` (อ้างเลข endpoint เป็น `#n` ตามตารางสรุป §3 ของไฟล์นั้น · รวม 60 endpoint) · ข้อตกลงร่วม `../api-spec/00-conventions-and-data-model.md`
**ต้นแบบ:** `documents/ref-2/Roster-Platform-Prototype.html` หน้า 25a, 25b, 25c, 25d, 25e, 25f, 20, 3a, 27 และแถบตัวเลือกตารางเข้างาน (TB)
**route / menuCode:** ตาม `../02-roster-changes.md` (`/roster/schedule` · `/roster/auto-roster` · `/roster/publish`)

ข้อความใน UI เป็นภาษาอังกฤษ (ตามกติกาของ repo) · ต้นแบบเขียนเป็นไทย ใช้เป็นแนวทางเนื้อหาเท่านั้น · คำว่า "สมมติฐาน" = ต้นแบบหรือข้อกำหนดไม่ได้บอก ต้องยืนยันก่อนทำจริง

---

## 0. ภาพรวมและโครงหน้า

### 0.1 เส้นทาง (route)
| หน้า | route | menuCode | ต้นแบบ |
|---|---|---|---|
| จัดตารางเข้างาน | `/roster/schedule?view=week\|month\|summary&station=BKK&from=YYYY-MM-DD&groupBy=…&viewId=…` | `ROSTER_SCHEDULE` | 25a–25e, 20 |
| 25b สลับกะ | dialog ใน `/roster/schedule` | `ROSTER_SCHEDULE` + `canEdit` | 25b |
| 25f Export | dialog ใน `/roster/schedule` | `ROSTER_SCHEDULE` + `canExport` | 25f |
| Auto-roster | `/roster/auto-roster` (รายการ run) · `/roster/auto-roster/[runId]` (stepper) | `ROSTER_AUTO_ROSTER` | 3a |
| Draft & Publish | `/roster/publish?station=…&month=YYYY-MM&periodId=…` | `ROSTER_PUBLISH` | 27 |

- หน้า 20 (สถานีที่มีคน rotate เข้า) **ไม่ใช่หน้าแยก** = `/roster/schedule?view=week&station=HKT` ที่ grid มีกลุ่ม `ROTATE_IN` (ต้นแบบเขียนว่า "ตัวอย่างใหม่ · ยังไม่แทนที่หน้าเดิม")
- เก็บสถานะ toolbar ทั้งหมดใน URL (แชร์ลิงก์ได้ · back/forward ทำงาน) · มุมมองที่บันทึก (#5–8) แค่เติมค่าลง URL
- menuCode ใหม่ต้องเพิ่มใน `MENU`, `MENUS_DB` และ `PERMISSION_CHECKLIST.md` เมื่อสร้างหน้า (sortOrder ตามกลุ่ม Roster)

### 0.2 component ใช้ร่วม (สร้างครั้งเดียว)
| component | ใช้ที่ | หมายเหตุ |
|---|---|---|
| `ScheduleHeader` | 25a–25e | ชื่อหน้า + `PeriodStatusBadge` ("BKK Draft v3 · Not published · Last edited 10:42") + `SyncBadge` ("Leave from Human OS synced 06:00") + ตัวสลับ `Week / Month / Summary` + ตัวเลื่อนช่วง ‹ › + `Export ▾` + `Publish` |
| `PeriodStatusBadge` | 25a, 27 | ใช้ `periods[]` จาก #1 หรือ #42 · ช่วงข้ามสองรอบแสดง 2 badge |
| `SyncBadge` | ทุกหน้า | จาก `sync.*SyncedAt` · เกิน 24 ชม. สีส้ม (ไฟล์ 00 §3.4) |
| `RosterToolbar` (TB) | 25a–25e | ดู §1 |
| `RosterGrid` | 25a, 25c, 25d, 20 | grid คน × วัน · แถวกลุ่มพับได้ · virtualize แถว · โหมด `week` (ช่องใหญ่ แสดงเวลา) และ `month` (ช่องตัวอักษรเดียว) |
| `ShiftCell` | ใน `RosterGrid` | แสดง `shiftCode` + เวลา (week) · สีตาม `ShiftCode.type` · ไอคอน 🔒 (`locked`) · แถบอบรม (`trainingBlocks`, รอยืนยัน = เส้นประ) · ลา (อนุมัติ = ทึบ, รออนุมัติ = ลายทแยง) · rotate ("To HKT" สีเทา ล็อก) · กรอบแดง/ส้ม ตาม `checkSeverity` · กรอบม่วง (`SWAPPED_FROM_PATTERN`) / ส้มประ (`PERSONAL_EXCEPTION`) ในโหมดทีม · จุดฟ้า = `changedSincePublished` · `origin: PROPOSED` (ระยะ 1) = มุมขวาบนมีป้าย "Proposed" |
| `PersonCell` | คอลัมน์ซ้ายของ grid | `shortName` · employeeNo · ตำแหน่ง/ใบอนุญาต/type rating · "Total 60 / Net 55 h" จาก `hours` · ป้าย OJT / mentor / exception · ไอคอนคุณสมบัติใกล้หมด |
| `CoverageFooter` | 25c, 25a (สมมติฐาน), 25d | แถว "On shift D / N" ต่อวัน เทียบ `minimum` · แดงเมื่อ `status ≠ OK` · คลิก → ไปสัปดาห์นั้น / เปิด day panel |
| `CheckResultView` | 25b, เมนูช่อง, dialog ทุกอันที่บันทึก | ใช้ตัวเดียวกับไฟล์ screens 01 · แปลง `ruleCode + params` เป็นข้อความ i18n · WARN มีช่องเหตุผลต่อข้อ |
| `ReasonPicker` | ทุกการแก้หลัง publish, reject, submit (ORANGE) | หมวดจาก `GET /roster/lookups/reason-codes?context=ROSTER_EDIT` (สมมติฐาน context) |
| `HoursPair` | PersonCell, 25e, 25d | แสดง duty / net คู่กันเสมอ (ข้อกำหนด §12) · tooltip บอกนิยาม + ลิงก์หน้า 37 |
| `VersionDiffTable` | 27, 3a | ตัวชี้วัด base vs target จาก `VersionMetrics` · ลูกศรดีขึ้น/แย่ลง |
| `StaffName` | ทุกหน้า | `shortName` เสมอ ชื่อเต็มเมื่อ API ส่งมา (PDPA) |
| `AsyncJobProgress` | 3a compute, 25f export | poll + progress bar + ยกเลิก |

ของเดิมที่ใช้ต่อได้จาก `app/[locale]/(protected)/roster/components/RosterUi.tsx`: `RosterHeader`, `StationSelect`, `WeekNav` (ต้องเพิ่มโหมดเดือน → `PeriodNav`), `StatTile`, `Pill`, `LoadingBlock`, `EmptyBlock`, `th`/`td` · สี badge กะจาก `SHIFT_TYPES` ในหน้า mock เดิมย้ายเป็น token กลาง (map จาก `ShiftCode.type` ไม่ใช่จากตัวอักษร เพราะรหัสกะต่างกันต่อสถานี)

### 0.3 กติกาทั่วไป
- **สิทธิ์:** ปุ่มที่ไม่มีสิทธิ์ไม่แสดง · ใช้ `GET /roster/me` + `useMenuPermission(menuCode)` สำหรับระดับเมนู และ **ใช้ค่าที่ API ส่งต่อรอบ/ต่อช่อง** (`myPermissions` จาก #42, `GridCell.editable`, `options.editMode` จาก #3) สำหรับปุ่มแก้ · ไม่คำนวณกติกาช่วงห้ามแก้ / หน้าต่าง DE เองใน frontend
- **เวลา:** วันที่ในตารางเป็น LT ของสถานี (string `YYYY-MM-DD` ใช้ตรง ๆ ห้ามแปลง timezone) · เวลาจริง (`segmentsUtc`, `*At`) แปลงด้วย `timezone` ของ response · ปี พ.ศ. เมื่อภาษาไทย
- **ชั่วโมง:** API ส่งนาที → แสดงชั่วโมงทศนิยม 1 ตำแหน่ง · frontend **ไม่คำนวณ** duty / net / OT เอง (ต่างจากหน้า mock เดิม)
- **สถานะร่วม:** loading = skeleton ของ grid (แถว/คอลัมน์ตามช่วง) · error = แถบแดง + Retry · `503 UPSTREAM_UNAVAILABLE` = แสดงข้อมูลล่าสุด + แถบเตือน · sync เกิน 24 ชม. = `SyncBadge` ส้ม + ข้อความ "Leave data may be outdated" · `409 VERSION_CONFLICT` = dialog "This roster was changed by someone else" แสดงช่องที่ต่าง (`responseData.cells`) + ปุ่ม Reload · `422 RULE_BLOCKED` / `OVERRIDE_REASON_REQUIRED` = แสดง `CheckResultView` ใน dialog เดิม (ไม่ปิด) · `409 FROZEN_PERIOD` = ข้อความ + ปุ่ม "Request approval" (ส่งซ้ำด้วย `requestApproval: true`) · `403 OUTSIDE_DUTY_WINDOW` = ข้อความ + ปุ่ม "Send change request" (`03`)
- **dryRun ก่อนบันทึกเสมอ** สำหรับ #9 #10 #12 #15 #17 #21 · ปุ่มยืนยันเปิดเมื่อผล dryRun ไม่ใช่ BLOCK และเหตุผล WARN ครบ
- **ข้อมูลเก่า:** หลังบันทึกสำเร็จ invalidate query ของ #1 (ช่วงที่แสดง), #24 และ #42 · ไม่ poll grid (สมมติฐาน: ไม่ต้อง real-time ในหน้าจัดตาราง) แต่ refetch เมื่อกลับมาที่แท็บ (window focus)

---

## 1. แถบตัวเลือกตารางเข้างาน · `RosterToolbar` (TB · ใช้ร่วม 25a–25e)

**องค์ประกอบ (ตามลำดับในต้นแบบ)**
1. **Station** dropdown (`StationSelect` · `GET /roster/stations` เฉพาะที่มีสิทธิ์) + ลิงก์ข้าง ๆ "HKT · has rotated staff ↗" เมื่อมีคนของสถานีนี้ rotate ออก (จาก #20 `direction: OUT`, `activeOn` = ช่วงที่ดู) → เปลี่ยน station เป็นปลายทาง
2. **Group by** segmented: `Person · Team · Shift pattern · Position` → `groupBy`
3. **Position** dropdown (All / CS / Mech · B1 / B2) → `filters.positions`, `licenseCategories`
4. **Type rating** dropdown (multi) → `filters.aircraftTypeCodes` · รายการจาก `GET /roster/lookups` (สมมติฐาน: ใช้ aircraft types ของสถานี)
5. **Filter in grid** ช่องค้นหา (ชื่อ / employeeNo) → `filters.text` · debounce 300 ms · กรองฝั่ง server เพื่อให้ hours/coverage ถูก (สมมติฐาน: ถ้าช้า ให้กรองฝั่ง client แต่ coverage ยังเป็นของทั้งสถานี)
6. **Only staff on duty [date]** toggle → `filters.workingOnDate` (วันที่ = วันที่เลือกใน grid หรือวันนี้)
7. **Multi-select** toggle → เข้าสู่โหมดเลือกหลายช่อง (§2.4)
8. **Import CSV** → dialog (§2.5)
9. **Save as my view** → popover ชื่อ + "Set as default" → #6 (มี `viewId` ใน URL แล้ว = #7) · dropdown "My views" อยู่ข้างปุ่ม: รายการจาก #5, ลบด้วย #8

**สิทธิ์:** 1–6, 9 แสดงทุกคนที่ดูได้ · 7, 8 แสดงเมื่อ `myPermissions.canEdit` ของรอบที่แสดง และ `editMode` ∈ `DIRECT` (Import เฉพาะ `DRAFT` ตาม API §6.4) · มุมมองสรุป (25e) ซ่อน 7, 8 (ต้นแบบยังแสดง · สมมติฐาน: ซ่อนเพราะไม่มีช่องให้แก้)

**สถานะ:** ไม่มีสิทธิ์สถานีใด = EmptyBlock "No station access" · มุมมองที่บันทึกโหลดไม่ได้ = ซ่อน dropdown ไม่บล็อกหน้า

---

## 2. 25a · จัดตารางเข้างาน 7 วัน (+ เมนูเมื่อคลิกช่อง)

**จุดประสงค์ / ผู้ใช้หลัก** Planner จัดและแก้ตารางรายสัปดาห์ · หัวหน้าสถานี / หัวหน้ากะ ดูของสถานีตัวเองและแก้ตามสิทธิ์หลัง publish · HR / ผู้ดู ดูอย่างเดียว

### 2.1 Layout
1. `ScheduleHeader`: "Shift roster · BKK" + `PeriodStatusBadge` + `SyncBadge` + `Week | Month | Summary` + ‹ "14 – 20 Dec 2026" › + `Export ▾` + `Publish`
2. `RosterToolbar`
3. `RosterGrid` โหมด week: คอลัมน์ซ้าย `PersonCell` · 7 คอลัมน์วัน (หัว: วันในสัปดาห์ + วันที่ · วันหยุดนักขัตฤกษ์ชมพู · ช่องห้ามลามีขีดใต้ · ช่วงห้ามแก้มีไอคอน ❄ บนหัว) · ช่องแสดง "D 07–19", "S · split 07:30–10:30 · 15:30–21:00", "D + Training HF 13–15", "Training · pending", "Leave", "Off"
4. แถว open shift (จาก `openShifts`) ใต้กลุ่ม: "Open shift N · B1 A320" ลิงก์ไปคำขอใน `03` (สมมติฐาน: ต้นแบบ 25a ไม่มีแถวนี้ แต่ API มีข้อมูล)
5. `CoverageFooter` (สมมติฐาน: ต้นแบบ 25a ไม่มี แต่ 25c มี · แนะนำให้มีเพื่อเห็นผลกระทบตอนแก้)
6. คำอธิบายท้าย grid: "Click a cell to change the shift · drag a cell onto another person on the same day to swap · 🔒 = locked from auto-roster"

### 2.2 ข้อมูลและ endpoint
| ส่วน | endpoint | หมายเหตุ |
|---|---|---|
| grid ทั้งหมด | #1 `POST /roster/grid` `{from, to = from+6, include: {checkItems: true, coverage: true, hours: true}}` | ช่วงข้ามสองรอบได้ · หัวคอลัมน์ใช้ `days[].periodStatus` |
| header รอบ | `periods[]` จาก #1 · ปุ่ม Publish ใช้ #42 `myPermissions` | |
| เมนูช่อง | #3 (เรียกเมื่อคลิกช่อง) | |
| หาคนแทน | #4 | |
| ประวัติช่อง | #13 `{staffId, date}` | |

### 2.3 เมนูเมื่อคลิกช่อง (popover)
หัวเมนู: "Thanakorn S. · Sat 19 Dec · Now: N 19:00–07:00"
| รายการในต้นแบบ | แสดงจาก #3 | กดแล้ว |
|---|---|---|
| **Change to** · รายการรหัสกะ แต่ละอันมีผลตรวจย่อ ("D Day 07–19 ✓ Passes rules", "Off · B737 N short of CRS", "N (current) · HF expires 18 Dec") | `shiftOptions[]` (`outcome` → ไอคอน ✓ / ! / ✕) | #9 dryRun → ผลเป็น PASS = บันทึกทันที (ก่อน publish) · WARN/APPROVAL/หลัง publish = เปิด dialog ยืนยัน (§2.6) · ตัวเลือก BLOCK แสดงแต่กดไม่ได้ |
| **Swap with someone…** "drag or pick a name" | ทุกครั้งที่ `canEdit` | เลือกชื่อ → 25b (#10 dryRun) |
| **Find replacement** "3 available and qualified" | `candidateCount` | sheet รายการจาก #4 (ชื่อ · กะดึก · OT · พักก่อนกะ · CheckResult) → เลือก → #9 dryRun ด้วย `changes` ของ candidate |
| **Book training / In-station training** · "Leave comes from Human OS" (ข้อความ ไม่ใช่ปุ่ม) | ทุกครั้งที่ Planner | dialog จองอบรม (§2.7) หรืออบรมภายใน (§2.8) |
| **Lock this cell** "auto-roster won't change it" | `cell.locked` | #11 `{lock: !locked}` · สถานะ DRAFT เท่านั้น |
| **View history** "2 changes" | `historyCount` | drawer รายการ #13 |

- ไม่มีตัวเลือก Leave (planner สร้างลาไม่ได้) · ช่องที่เป็นลาที่อนุมัติ: เมนูแสดงแค่รายละเอียดลา (ประเภทตามสิทธิ์) + ประวัติ
- ช่อง rotate ออก: เมนูแสดง "Rotated to HKT until 31 Dec" + ลิงก์ไปสถานีปลายทาง · ไม่มีตัวเลือกแก้
- `editMode = REQUEST_ONLY` (DE นอกหน้าต่าง): แทน "Change to" ด้วยปุ่ม "Send change request" (`03`, type `SCHEDULE_CHANGE` payload ตาม API §8.11)
- `editMode = NONE`: เมนูเหลือแค่ข้อมูล + ประวัติ
- ถ้า #3 ช้า: เปิด popover ทันทีด้วยข้อมูลจาก `GridCell` แล้วเติม `shiftOptions` เมื่อมา · `outcome: null` = ไม่แสดงไอคอน

### 2.4 เลือกหลายช่อง (Multi-select)
- เปิด toggle ใน toolbar → คลิกช่องเพื่อเลือก · Shift+คลิก = เลือกเป็นช่วงสี่เหลี่ยม (คน × วัน) (ข้อกำหนด §6 "Shift = ช่วง")
- แถบลอยล่างจอ: "12 cells selected · Set to [shift ▾] · Lock · Unlock · Clear"
- Set to → #9 dryRun `{changes}` (หรือ `range` ถ้าเลือกเป็นสี่เหลี่ยมเดียว) → dialog ผลรวม: จำนวนช่องที่ผ่าน/เตือน/ติด, รายการ `checkResult.items` จัดกลุ่มตามคน, `hoursByStaff` ก่อน/หลัง, `coverageDelta` → Confirm
- เป็น transaction เดียว: ติด BLOCK ช่องเดียว = ไม่บันทึกทั้งหมด → dialog แสดงช่องที่ติด + ปุ่ม "Deselect blocked cells and retry"
- ช่วงที่เลือกข้ามสองรอบ: แยกเป็น 2 request ตาม `days[].periodId` และแจ้งผู้ใช้ว่า "Changes span two roster periods and will be saved separately" (สมมติฐาน · API ไม่รองรับข้ามรอบใน transaction เดียว)

### 2.5 Dialog นำเข้า CSV
1. ขั้นเลือกไฟล์: drop zone + ลิงก์ "Download template" (สร้างฝั่ง frontend: `employeeNo,date,code` · สมมติฐาน) + คำอธิบายรหัส D N O L T
2. อัปโหลด → #12 `dryRun: true` → ขั้นผลตรวจ: สรุป `totals` (rows / pass / warn / fail · staff passed / failed) · ตารางต่อคน (`byStaff`: สถานะ + ขยายดู `CheckResultView`) · ตารางรายแถว (`rows`: line · employeeNo · date · code · status · เหตุผล) กรองเฉพาะที่มีปัญหาได้ · ดาวน์โหลดผลเป็น CSV (สร้างฝั่ง frontend)
3. ถ้ามี WARN: ช่องเหตุผลเดียว (`warnOverride`) · ปุ่ม "Import N staff (M rows)" → #12 `dryRun: false`
4. ข้อความชัดเจน: "Rows are saved per person. A person with any blocking rule is skipped entirely." (ตามการตีความใน API §6.4 · Q-8)
- **สิทธิ์:** Planner + รอบ `DRAFT` · **ข้อผิดพลาด:** หัวคอลัมน์ผิด → แสดงที่ขั้นที่ 1 · `409 VERSION_CONFLICT` → ต้อง dryRun ใหม่

### 2.6 Dialog ยืนยันการแก้ (single / multi)
- แสดงเมื่อ outcome ไม่ใช่ PASS หรือรอบ publish แล้ว · ส่วนประกอบ: สรุปการเปลี่ยน (ก่อน → หลัง) · `CheckResultView` · `HoursPair` ก่อน/หลังของคนที่เกี่ยวข้อง · `coverageDelta`
- หลัง publish: `ReasonPicker` บังคับ + ข้อความ "Saving creates version vN+1 and notifies N affected staff" (`affectedStaffIds`)
- `APPROVAL_REQUIRED` (ช่วงห้ามแก้ของ Planner): ปุ่มหลักเป็น "Request station manager approval" (#9 `requestApproval: true`) → toast พร้อมลิงก์คำขอ
- `APPROVAL_REQUIRED` อื่น (ขยายกะ > 12 ชม.): ปุ่มเดียวกัน · ข้อความผู้อนุมัติจาก items

### 2.7 Dialog จองอบรม (สมมติฐาน: ต้นแบบมีแค่รายการเมนู)
- ฟิลด์: course (รายการจาก Training · สมมติฐาน lookup), session/วันที่ (หลายวันได้), ทั้งวัน / ช่วงเวลา (start–end)
- #15 dryRun → `CheckResultView` + ช่องในตารางที่จะเปลี่ยน → Book · ผลแสดงในช่องเป็น "Training · pending"
- รายการที่จองแล้วของคนนั้น (#14) + ปุ่ม Cancel (#16 + เหตุผล)

### 2.8 Dialog อบรมภายใน (OJT briefing)
- ฟิลด์: หัวข้อ, ผู้เข้าร่วม (multi-select คนในสถานี), วันที่, start–end · #17 dryRun → บันทึก · แก้/ลบจากเมนูช่อง (#18/#19)
- หลัง publish ต้องใส่เหตุผล (เหมือน §2.6)

### 2.9 Drag & drop สลับ
- ลากช่องไปวางบนคนอื่น **วันเดียวกัน** เท่านั้น (คอลัมน์อื่นไม่รับ drop) · ระหว่างลากไฮไลต์ช่องที่วางได้ · ช่องลาที่อนุมัติ / rotate ไม่รับ drop
- วาง → เปิด 25b · ไม่มีสิทธิ์แก้ = ไม่เปิด drag (cursor ปกติ)
- คีย์บอร์ด: เลือกช่อง → Enter เปิดเมนู → "Swap with…" (เพื่อ accessibility)

### 2.10 สิทธิ์ (role × station)
| บทบาท | เห็น | ปุ่ม / การโต้ตอบ |
|---|---|---|
| Planner | ทุกสถานีที่ได้รับ | ทั้งหมดตามสถานะรอบ (`editMode`) · Publish (เปิดเมื่อ `canPublish`) |
| หัวหน้าสถานี | สถานีตัวเอง | ก่อน publish: ดูอย่างเดียว · หลัง publish: แก้ + เหตุผล · ปุ่ม Publish ซ่อน · มีลิงก์ "Review & approve" ไป 27 เมื่อรอบ `IN_REVIEW` |
| หัวหน้ากะ / DE | สถานีตัวเอง | แก้ได้เฉพาะช่องที่ `editable` (หน้าต่างเวร) · ที่เหลือ "Send change request" · ไม่มี Multi-select / Import / Lock |
| HR | ทุกสถานีที่ได้รับ | ดู + Export |
| ผู้ดู (Executive) | ตามสิทธิ์ | ดูอย่างเดียว · ชื่อย่อ · ไม่มีรายละเอียดลา/ข้อยกเว้น |
| ช่าง | — | ไม่มีเมนูนี้ (ใช้ My Work `03`) |

### 2.11 สถานะ
| สถานะ | แสดง |
|---|---|
| loading | skeleton grid 7 คอลัมน์ |
| ไม่มีรอบในช่วงนี้ | EmptyBlock "No roster period for this week" + ปุ่ม "Create period" (Planner · ไป 27 / #41) |
| ไม่มีคนตรงตัวกรอง | EmptyBlock "No staff match the filters" + Clear filters |
| รอบ `IN_REVIEW` / `APPROVED` | แถบข้อมูล "Submitted for approval — editing is locked" · ช่องไม่ editable |
| ช่วงห้ามแก้ | แถบฟ้า "Freeze period from 25 Dec — changes need station manager approval" (ข้อความต่างตามบทบาทจาก `editMode`) |
| หลัง publish | แถบ "Published v3 · changes create a new version and require a reason" |
| ระยะ 1 | แถบ "Schedule is owned by Human OS. Changes here are proposals." + เวลาซิงก์ตาราง (`humanOsScheduleSyncedAt`) |
| ข้อมูลเก่า | `SyncBadge` ส้ม |
| version conflict | ดู §0.3 |
| error บางส่วน (เช่น coverage ไม่มา) | แสดง grid + ซ่อน footer + ข้อความเล็ก |

---

## 3. 25b · ยืนยันการสลับกะ (dialog)

**จุดประสงค์** แสดงผลการสลับก่อนบันทึก: ก่อน / หลัง, ผลตรวจกฎ, ข้อเสนอแก้ · **ผู้ใช้** ผู้ที่แก้ได้ (เหมือน #9)

**Layout**
1. หัว: "Confirm shift swap · Thu 17 Dec · Kittisak B. N ↔ Wiphawadee K. Off"
2. ตารางก่อน / หลัง: คอลัมน์วัน (`preview[].dates`) · 4 แถว (คน A ก่อน, A หลัง, คน B ก่อน, B หลัง) · ช่องที่เปลี่ยนไฮไลต์
3. "Rule check after swap" (`CheckResultView` + `improvements`): ✓ improved (soft) · ✕ HARD · ! warning · ✓ CRS coverage
4. กล่องข้อเสนอ (`suggestions[]`): ข้อความจาก `summary.code + params` + ไอคอนผล `checkResult.outcome` · มีหลายข้อให้เลือก radio (ต้นแบบมีข้อเดียว)
5. หลัง publish: `ReasonPicker` + จำนวนคนที่จะได้รับแจ้ง
6. ปุ่ม: `Cancel` · `Swap only` (disabled + tooltip "Blocked by a hard rule" เมื่อ `canSwapOnly = false`) · `Swap and apply suggestion` (แสดงเมื่อมีข้อเสนอ)

**endpoint** เปิด dialog = #10 `dryRun: true` (`context` ค่าเริ่มต้น −1/+2 วัน) · Swap only = #10 `dryRun: false` · Swap and apply = #10 `dryRun: false, applySuggestionId`
**สถานะ** loading = skeleton ตาราง · `410 SUGGESTION_EXPIRED` = รัน dryRun ใหม่อัตโนมัติ + ข้อความ "Suggestion refreshed" · `409 VERSION_CONFLICT` = ปิด dialog + reload grid · WARN ต้องเหตุผลครบก่อนปุ่มเปิด

---

## 4. 25c · มุมมอง 1 เดือน

**จุดประสงค์** เห็นภาพรวมทั้งเดือน หาวัน-กะที่ขาด · คลิกสัปดาห์เพื่อไปแก้ใน 7 วัน · **ผู้ใช้** Planner, หัวหน้าสถานี, HR, ผู้ดู

**Layout**
1. `ScheduleHeader` (‹ December 2026 ›) + `RosterToolbar`
2. การ์ด 4 ใบ (`StatTile`) จาก `kpis`: "Shifts assigned 195 · D + N · 14 staff" · "Shift-days below minimum 4" (คลิก → เลื่อนไปวันแรกที่ขาด) · "Public holidays 3 · 5 · 10 · 31 Dec" · "Qualification issues 1" (ชื่อ + รายการ)
3. `RosterGrid` โหมด month: ช่องตัวอักษรเดียว (D, N, L = leave, T = training, `HKT` = rotate) · 3 คอลัมน์ท้าย: Shifts · Nights · Hours (จาก `counts` และ `hours`) · แถว rotate ทั้งเดือนแสดง HKT ทุกช่อง ค่า 0
4. `CoverageFooter`: "On shift D" / "On shift N" ต่อวัน · แดงเมื่อต่ำกว่า `minimum`
5. Legend: D Day · N Night · L Leave · T Training · rotate · red border = rule issue · ข้อความ "Bottom rows = staff per D / N shift each day (minimum 3)" (ค่าขั้นต่ำจาก `coverage[].minimum`)

**endpoint** #1 `{from: 1st, to: last, include: {checkItems: false, coverage: true, hours: true}}` (checkItems ปิดเพื่อลดขนาด · ช่องใช้ `checkSeverity`)
**การโต้ตอบ** คลิกหัวสัปดาห์/ช่องใด → `view=week&from=` จันทร์ของสัปดาห์นั้น (ต้นแบบ: "Click any week to open the 7-day view and edit") · โหมดเดือนไม่แก้ในช่อง (สมมติฐาน · ตามข้อความต้นแบบ) แต่ Multi-select ยังใช้ได้ (ต้นแบบมีปุ่มใน toolbar)
**สถานะ** เหมือน §2.11 · เดือนที่ข้ามสองรอบ: แสดงเส้นแบ่งในหัวคอลัมน์ + badge ของแต่ละรอบ

---

## 5. 25d · เดือนจัดกลุ่มตามทีม + วันที่เลือก

**จุดประสงค์** ดูรอบหมุนเวียนของทีม ข้อยกเว้นรายคน และความครอบคลุมตามคุณสมบัติของวันที่เลือก · **ผู้ใช้** Planner, หัวหน้าสถานี / หัวหน้ากะ

**Layout (2 คอลัมน์)**
- **ซ้าย:** `RosterGrid` month + `groupBy=TEAM` · แถวกลุ่ม "▾ Team A · D D N N Off×4 · 4 staff" (จาก `groups[].pattern.display`, `memberCount`) แสดงแถวรูปแบบของทีมด้วย · สมาชิก `PersonCell` แบบย่อ: "Somchai R. B1 A320 · Total 192 / Net 176" · ป้าย "No night shifts" (exception) · "OJT · follows Somchai R." (`mentorStaffId`) · กลุ่ม "No team this month · rotate / full-month exception" (`NO_TEAM`) · legend: purple border = swapped from team pattern · orange border = personal exception · red border = rule issue · H = rotate
- **ขวา (panel):** "Selected day · Thursday 17 Dec 2026" + ลิงก์ "Flights today →" (`flightsLink` → `/roster/flight-roster?date=&station=`) · การ์ดต่อกะ: "Shift D · 07:00–19:00 · Team A" + รายชื่อ + "OJT (not counted)" + แถวคุณสมบัติ ✓ B1 A320 1/1 ✕ B2 0/1 (`coverage.requirements`) · "Not on duty today": อบรม, rotate, ทีมที่หยุดตามรอบ (`absent`) · กล่องข้อเสนอ (`suggestions`) + ปุ่ม "Apply" (Planner/ผู้แก้ได้)

**endpoint** ซ้าย #1 · ขวา #2 (เรียกเมื่อคลิกหัววัน · ค่าเริ่มต้นวันนี้ถ้าอยู่ในเดือน ไม่งั้นวันที่ 1) · Apply ข้อเสนอ = #9 dryRun ด้วย `changes` ของข้อเสนอ → dialog §2.6
**สิทธิ์** ปุ่ม Apply แสดงเมื่อช่องที่เกี่ยวข้อง `editable` · ผู้ดูไม่เห็นป้าย exception
**สถานะ** panel โหลดแยก (skeleton ของ panel) · ไม่มีทีม (สถานีใหม่) = ทุกคนอยู่ `NO_TEAM` + ข้อความ "No teams set up — configure in Settings › Teams" (ลิงก์ `06`)
**สมมติฐาน** groupBy `SHIFT_PATTERN` / `POSITION` ใช้ layout เดียวกันแต่ไม่มีแถวรูปแบบ

---

## 6. 25e · สรุปวันทำงาน กะ และชั่วโมง

**จุดประสงค์** ตรวจชั่วโมง duty / สุทธิ OT ความเป็นธรรม และ "สูงสุดใน 7 วัน" ต่อคน ก่อน publish และระหว่างเดือน · **ผู้ใช้** Planner, หัวหน้าสถานี (ใช้ประกอบการอนุมัติ), HR

**Layout**
1. `ScheduleHeader` + ตัวเลือกช่วง: "Whole month · Dec 2026 ▾" · "7 days · pick start ▾" · "Custom" → `range.mode` · ข้อความใต้หัว "Actual hours up to 17 Dec (month not closed)" (`actualsUntil`, `periodClosed`)
2. `RosterToolbar` (ไม่มี Multi-select / Import)
3. การ์ด 5 ใบจาก `kpis`: Total hours (plan / actual) + net · OT total + top person · Night shifts per person avg / max / min · Public holiday work (person-days + dates) · Rule issues (staff count + ประเภท)
4. ตาราง (`@tanstack/react-table`): แถวกลุ่มทีม (subtotal) + แถวคน · คอลัมน์: Work days · Off days · Public holiday work · D · N (และ S ถ้ามีในสถานี → จาก `shiftCounts`) · Leave (days) · Training (days) · Max consecutive nights · Shortest rest (h) · Plan h · Actual h · Net · OT · Max in any 7 days ("48 h · 1–7" = `maxRolling7d.dutyMinutes` + `from–to`) · Nights vs avg · Rule issues · Notes · แถวที่ `highlight` พื้นส้มอ่อน · ค่าเกินเกณฑ์ (rest < 9 ชม., 7 วัน > 72) ตัวแดง
5. Footnote จาก `definitions`: แหล่งชั่วโมงจริง · นิยาม OT · "Max in any 7 days = the 7 consecutive days with the most hours (72 h limit, IFA C.6.3)" · พักขั้นต่ำ 9 ชม. · Nights vs avg = กะดึกของคนนั้นลบค่าเฉลี่ยทีม

**endpoint** #24 · คลิกชื่อคน → `/roster/schedule?view=week&from=` ช่วงของ `maxRolling7d` และไฮไลต์แถว (สมมติฐาน) · คลิกช่อง "Max in any 7 days" ไปช่วงนั้นเช่นกัน
**สิทธิ์** ทุกคนที่ดูตารางได้ · คอลัมน์ Notes ที่เป็นข้อยกเว้นรายคนซ่อนเมื่อ API ไม่ส่ง
**สถานะ** `hours=PLAN` (ไม่มี attendance) → ซ่อนคอลัมน์ Actual · `attendanceSyncedAt` เกิน 24 ชม. → `SyncBadge` ส้มที่หัวคอลัมน์ Actual · เดือนยังไม่ปิด → แถบเหลือง
**หมายเหตุ** นิยาม OT ขัดกันระหว่างข้อกำหนด §7.1 กับ footnote 25e (API Q-3) → frontend แสดงข้อความตาม `definitions.otBasis` ไม่ hard-code

---

## 7. 25f · หน้าต่าง Export

**จุดประสงค์** ส่งออกตาราง / สรุปรายคน / ข้อมูล HR / ลิงก์ปฏิทินส่วนตัว · เปิดจาก `Export ▾` ทุกมุมมอง

**Layout**
1. "Choose report" (radio cards): **Roster** "Daily roster for the whole month, for teams or the notice board · Excel · PDF (A4/A3 landscape)" · **Per-person summary** "Summary table on this page with current filters · Excel" · **HR data** "Hours, OT, night shifts, holiday work in HR format · Excel · CSV" · **Personal calendar** "Link for staff to add their own shifts to their phone calendar"
2. ตัวเลือก (prefill จาก toolbar ปัจจุบัน): Date range · Station · Group (teams) · Type (CS + Mech) · Hours (Plan + Actual) · Grouping (by team, as on screen) · Format (ตามประเภท) · Paper (PDF) · **Language** (TH / EN · ค่าเริ่มต้นภาษา UI) · Version (Published / Working draft · สมมติฐาน: แสดงเมื่อรอบมีทั้งสอง)
3. คำเตือนเมื่อเดือนยังไม่ปิด (`periodClosed = false`): "December is not closed. Actual hours are up to 17 Dec. HR data should be exported after month close — the file will be labelled 'Month not closed'."
4. ตัวอย่างหัวไฟล์: "Roster BKK · Dec 2026 · v3 · actuals to 17 Dec · exported 17 Dec 2026 10:45 by Worachet P." (สร้างจากค่าที่เลือก + ผู้ใช้ปัจจุบัน · ค่าจริงจาก `header` ของ #26)
5. ปุ่ม `Cancel` · `Export Excel` (ข้อความตาม format)

**endpoint** Export → #25 (`202`) → `AsyncJobProgress` poll #26 ทุก 2 วินาที → `READY` = ดาวน์โหลดอัตโนมัติจาก `downloadUrl` + toast · `FAILED` = ข้อความ + Retry · ปิด dialog ระหว่างรอได้ → toast แจ้งเมื่อเสร็จ (สมมติฐาน)
**Personal calendar** แสดงลิงก์ของผู้ใช้เอง (#27) + Copy + QR + "Reset link" (#28 ยืนยันก่อน) + คำอธิบายสำหรับส่งให้ช่าง · ไม่มีปุ่มสร้างลิงก์ของคนอื่น
**สิทธิ์** ประเภทที่ไม่มีสิทธิ์ไม่แสดง (API §2 · สมมติฐาน Q-11): HR data เฉพาะ Planner / HR · Roster & summary: Planner, SM ◐, DE ◐, HR, ผู้ดู · Personal calendar: ผู้ที่มีตารางของตัวเอง · ใช้ `useMenuPermission(...).canExport` ร่วมด้วย

---

## 8. หน้า 20 · สถานีที่มีคน rotate เข้า

**จุดประสงค์** สถานีปลายทาง (เช่น HKT) เห็นคนที่มาช่วยแยกจากพนักงานประจำ · สถานีสังกัดเห็นว่าคนไปไหน
**Layout (HKT)** หัว: "Shift roster · HKT 16 – 22 Nov 2026 · 7 own staff + 2 rotated in = 9 available" · กลุ่มบน "Support from BKK (rotate) · 2 staff · not counted in HKT headcount" (`ROTATE_IN`, `countsInHeadcount = false`) · แต่ละคน: ชื่อ · employeeNo · "from BKK" · ใบอนุญาต/type · "until 31 Dec" (`rotation.endDate`) · กลุ่ม "HKT own staff · 7"
**Layout (BKK, สถานีสังกัด)** แถวคน rotate: ช่อง "To HKT" ทุกวัน ล็อก · ข้อความ "Still counted in BKK headcount; scheduling at BKK is locked during the rotation" · ชื่อ + "home BKK · rotate HKT 1 Nov – 31 Dec"
**endpoint** #1 (ข้อมูล rotate อยู่ใน `groups` / `cells[].rotation`) · #20 สำหรับรายการ rotate · สร้าง/แก้/ยกเลิก: dialog "Rotate staff" (สมมติฐาน: ต้นแบบไม่มี dialog) → ฟิลด์ คน · สถานีปลายทาง · วันที่เริ่ม-สิ้นสุด · เหตุผล → #21 dryRun แสดง `home.cellsToClear`, `coverageDelta`, `target.qualificationCheck` → บันทึก · แก้ #22 · ยกเลิก #23
**จุดเข้า** ปุ่ม "Rotate…" ในเมนูของ `PersonCell` (Planner) และลิงก์ "HKT · has rotated staff ↗" ใน toolbar
**สิทธิ์** Planner สร้าง/แก้ · หัวหน้าสถานีทั้งสองฝั่งดู · คน rotate เข้าแก้กะได้โดยผู้มีสิทธิ์ของสถานีปลายทาง (สมมติฐาน) · หลัง publish ของสถานีสังกัด ต้องใส่เหตุผล

---

## 9. 3a · Auto-roster

**จุดประสงค์** Planner สร้างร่างตารางด้วย solver แล้วตรวจและยอมรับเข้า draft · **ระยะ** "ภายหลัง" (ข้อกำหนด §17) → สร้าง UI ด้วย mock ก่อน
**หน้าแรก `/roster/auto-roster`** รายการ run (#31): Run # · สถานี · ช่วง · สถานะ · เวลา · ผู้สั่ง · version ที่ยอมรับ · ปุ่ม "New run" (Planner) → เลือกสถานี/รอบ (#40 เฉพาะ `DRAFT`)/ช่วง/base version → #30 → ไป `/roster/auto-roster/[runId]`

**หน้า run · Layout**
- หัว: "BKK · Period 4 – 31 Jan 2027 · 46 staff · 1,284 turnarounds" · "Auto-roster Run #18" · "Computed 11:06 · 2 min 14 s · 12 shifts locked" · "View result as Week | Month | Summary" (เปิด `/roster/schedule` ด้วยผล run · สมมติฐาน: ต้องมี `versionSelector` แบบ run preview → ยังไม่มีใน API · ทางเลือก: แสดงหลังยอมรับเป็น draft เท่านั้น → ส่งเป็นคำถาม)
- **Stepper 4 ขั้น** ตามต้นแบบ: ① Inputs ② Rules & weights ③ Compute ④ Review & accept (คำสั่งงานเขียน "6 steps" แต่ต้นแบบ 3a ฉบับปรับปรุงมี 4 ขั้น + 6 ส่วนเนื้อหา → ใช้ 4 ขั้น)

| ขั้น | เนื้อหา | endpoint | การกระทำ |
|---|---|---|---|
| ① Inputs | รายการ `inputCheck` แต่ละแถว: ไอคอน ✓ / ! / ✕ · ชื่อ (Flight schedule 4 customers · Manning standard 38 rules · Qualification registry · 3-tier authorization · Leave / training / availability "2 leave requests pending — treated as not on leave" · Shift patterns + exceptions · Rotate plan · Fairness balance (3 previous periods) · Locked shifts 12) · ลิงก์ไปแหล่งแก้ (Settings, Requests) | #32 · Re-check = #33 | มี ✕ = ปุ่ม Next ปิด |
| ② Rules & weights | HARD (อ่านอย่างเดียว · ลิงก์ "Edit in Rules →" `06`) · SOFT แต่ละข้อ slider 0–10 + ค่าเริ่มต้น + "Reset" · ข้อความ "Adjustable for this run only; defaults come from Rules" | `hardRules`, `softWeights` จาก #32 · บันทึก #34 | ปรับแล้วผลเดิม = ป้าย "Stale — recompute" |
| ③ Compute | ปุ่ม "Compute" / "Recompute with new weights" · `AsyncJobProgress` (`progress.pct`, `phase`, ETA) · Cancel | #35, poll #32 ทุก 3 วินาที, #36 | เสร็จ → ไปขั้น ④ อัตโนมัติ |
| ④ Review & accept | ตาราง "Result vs current roster" (`VersionDiffTable`: Manual vs Solver) · การ์ด "Unresolved 1 slot · needs your decision": วัน-เวลา · requirement · "3 eligible: 1 on type course · 2 insufficient rest" · ทางเลือก radio แต่ละอันมีไอคอนผล (✓ OT 4 h Piyapong M. · passes all rules · ✓ Call in Chaiwat P. · non-CRS only · ✕ Rotate from HKT · high season) · กราฟ "Night shift distribution" (stacked bar: สะสมเดิมเข้ม + รอบนี้อ่อน + เส้นประค่าเฉลี่ยทีม · `recharts`) · ลิงก์ "View 214 changed shifts" (drawer ตาราง #38) · ปุ่ม "Save as Draft v4 and review" | #37, #38, #39 | ดูด้านล่าง |

**ยอมรับ** "Save as Draft vN and review" = #39 `mode: ALL` + `unresolvedDecisions` ที่เลือก → นำทางไป `/roster/schedule?view=week&from=startDate` · "Accept partially" (สมมติฐาน: ต้นแบบไม่มี UI) → ใน drawer รายการเปลี่ยน เลือกคน/ช่วง หรือยกเลิกช่องรายตัว → #39 `mode: PARTIAL` · `422 RULE_BLOCKED` จากรอยต่อ → แสดง `CheckResultView` + ให้ปรับขอบเขต · `409 VERSION_CONFLICT` → dialog "The draft changed since this run started" + ปุ่ม "Recompute" / "Accept on top of latest"
**สิทธิ์** Planner ทำทุกขั้น · SM / DE ◐ / HR / ผู้ดู: ดูได้อย่างเดียว (ซ่อน slider, Compute, Accept) · ทั้งเมนู Auto-roster ซ่อนสำหรับบทบาทอื่น
**สถานะ** `FAILED` = แถบแดง + error code + Retry · `STALE` = แถบเหลือง · `ACCEPTED` = อ่านอย่างเดียว + ลิงก์ไปเวอร์ชันที่สร้าง · รอบไม่ใช่ `DRAFT` = สร้าง run ไม่ได้ (ปุ่ม New run disabled พร้อมเหตุผล) · `409 RUN_IN_PROGRESS` = ลิงก์ไป run ที่กำลังคำนวณ

---

## 10. 27 · Draft & Publish

**จุดประสงค์** ภาพรวมสถานะตารางทุกสถานี เวอร์ชัน การอนุมัติ การประกาศ และการรับทราบ · **ผู้ใช้** Planner (ทำร่าง ส่ง publish), หัวหน้าสถานี (อนุมัติ ติดตามรับทราบ), DE (ดูคำขอของตัวเอง)

### 10.1 Layout
1. หัว: "Draft & Publish" + `SyncBadge` (Human OS) + Station dropdown "All stations (5) ▾" + Month
2. **Timeline กำหนดเวลา** (จาก `milestones` #42 ของรอบที่เลือก · ป้าย "★ awaiting HR confirmation" ตามต้นแบบ): Draft 1–10 · Submit 15 · Publish 20 · All acknowledged 23 · Freeze 25–31 · ไฮไลต์ขั้นปัจจุบัน · ข้อความกติกา (leave before 1 Dec included; after publish approved leave creates open shift; phase 1 vs phase 2 — ข้อความตาม `integrationPhase`)
3. **ตารางสิทธิ์ตามช่วง** (Planner / Station manager / Duty engineer × Draft / After publish / Freeze / During month) · ตารางคงที่ (static content + i18n) · สมมติฐาน: ย่อเป็น collapsible "Who can edit when"
4. **การ์ดรอบที่ publish แล้ว** (สรุปบน): "After publish · v1 · 38 · Acknowledged 6 · Not acknowledged 2 · Reported problem" + ลิงก์ "Change requests from duty engineers · 2 ›" (`pendingChangeRequestCount` → `/roster/requests?type=SCHEDULE_CHANGE&periodId=`)
5. **รายการรอบ** (ซ้าย · #40): แท็บนับจำนวน All 8 · Draft 2 · Pending approval 1 · Published 2 · Closed 1 · แถว "BKK · Jan 2027 · Draft · v4 · publish due 15 Dec · hard rules OK" / "HDY · Jan 2027 · Not started · publish due 15 Dec" (ปุ่ม "Create period" #41 สำหรับ Planner) / "BKK · Dec 2026 · Published · v3 · 6 post-publish edits · ack 41/46"
6. **รายละเอียดรอบที่เลือก** (ขวา):
   - หัว "BKK · January 2027" + ลิงก์ "Open draft v4 in Shift roster →"
   - **Versions** (#43): v4 "Auto-roster #18 + 12 manual edits · Worachet P. · 10 Dec 11:20 · Current" · v3/v2/v1 พร้อมปุ่ม "Compare / Use this version" → compare = #44 · use = #45 `RESTORE` (ยืนยันก่อน)
   - **Compare v3 → v4** (#44): "214 cells changed · 31 staff affected · 202 from auto-roster · 12 manual" + `VersionDiffTable` (CRS coverage, CRS short hours, OT total, night spread max–min, hard rules) + "Manual edits in v4:" รายการ · ปุ่ม "Show all changed cells" (ตาราง `cells`)
   - **Published period panel** (เมื่อเลือกรอบ PUBLISHED): "v3 · published 15 Nov · 6 post-publish edits" · "Acknowledged 41 / 46" + ปุ่ม "Remind 5" (#54) · รายการแก้หลัง publish (#13 `afterPublishOnly`) แต่ละแถว: เวลา · คน · ก่อน → หลัง · เหตุผล · สถานะรับทราบ ("Acknowledged" / "Not opened") · ลิงก์ "Acknowledgement details" → drawer #51 (กรองสถานะ, ปัญหาที่แจ้ง)
   - **Pre-publish check · v4** (#46): รายการ ✓ / ! / ✕ (GREEN / ORANGE / RED) · ORANGE มีช่องเหตุผล (เก็บใน state ส่งไปกับ submit) · ส่วน "Compared with previous period" (`previousPeriodComparison`) สำหรับหัวหน้าสถานี
   - **ผู้เกี่ยวข้อง**: Prepared by · Approver (Station manager BKK) · Publish due "15 Dec 2026 · in 3 days" · "On publish, 46 staff are notified and acknowledgement tracking starts"
   - **ปุ่ม** (ตามสถานะและสิทธิ์ · ด้านล่าง)
7. Human OS (ระยะ 1, รอบ PUBLISHED): การ์ด "Proposals for Human OS · 12 open" → drawer #57 + "Send" (#58) + "Pull from Human OS" (#56) · (ระยะ 2) การ์ดสถานะส่ง (#59) + "Retry" (#60) เมื่อ `FAILED`

### 10.2 ปุ่มตามสถานะ × บทบาท
| สถานะรอบ | Planner | หัวหน้าสถานี ◐ | DE ◐ |
|---|---|---|---|
| ไม่มีรอบ | Create period (#41) | — | — |
| DRAFT | Submit for approval (#47 · disabled เมื่อมี RED หรือ ORANGE ยังไม่มีเหตุผล) · Revert to vN (#45) · Publish (disabled "Awaiting approval") | — | — |
| IN_REVIEW | (ข้อความ "Waiting for station manager") | Approve (#48) · Reject (#49 + `ReasonPicker` บังคับ) · ซ่อนเมื่อผู้ใช้เป็นผู้ส่งเอง (`SELF_APPROVAL_NOT_ALLOWED`) | — |
| APPROVED | Publish (#50 · dialog ยืนยัน: จำนวนคนที่จะแจ้ง + ผลระยะ 1/2) | — | — |
| PUBLISHED | Remind (#54) · ลิงก์แก้ในตาราง | Remind (#54) · ลิงก์แก้ในตาราง | ดูคำขอของตัวเอง |
| SUPERSEDED / Closed | อ่านอย่างเดียว | อ่านอย่างเดียว | — |
ค่าที่ใช้ซ่อน/แสดง: `myPermissions` จาก #42 (ไม่ใช้บทบาทจาก `GET /roster/me` อย่างเดียว เพราะขึ้นกับสถานะรอบ)

### 10.3 สถานะ
- loading: skeleton รายการ + panel · ไม่มีรอบในเดือนที่เลือก: EmptyBlock + Create period
- `422 CHECKLIST_BLOCKED` ตอน submit/publish: โหลด checklist ใหม่ + scroll ไปรายการแดง
- `409 VERSION_CONFLICT` ตอน approve (เวอร์ชันเปลี่ยนหลังส่ง): dialog "Version changed after submission" + reload
- `503 UPSTREAM_UNAVAILABLE` ตอน publish ระยะ 2: publish สำเร็จแต่การ์ด Human OS แสดง FAILED + Retry
- ช่วงห้ามแก้: badge "Freeze" บนรอบ
- ข้อมูล Human OS เก่า: `SyncBadge` ส้ม

### 10.4 สรุปการแก้ท้ายกะ (สมมติฐาน: ไม่มีในต้นแบบ 27)
แท็บย่อย/drawer "End-of-shift summary" เลือก วัน + กะ → #55 · แสดงรายการแก้ คำขอที่สร้าง และคนที่ยังไม่รับทราบ · ผู้ใช้ Planner, SM ◐, DE ◐ · อาจย้ายไปหน้า Today (`01`) เมื่อออกแบบหน้า DE

---

## 11. การรับทราบของช่าง (อ้างอิง · หน้าอยู่ใน `03` 5b)
- My Work แสดงตารางที่ publish + ปุ่ม "Acknowledge" (#52 พร้อม `versionNo` ที่เห็น) และ "Report a problem" (#53 · ฟอร์ม วันที่ + ข้อความ)
- `409 VERSION_CONFLICT` = ตารางมีเวอร์ชันใหม่ → reload แล้วให้รับทราบใหม่ · `409 ACK_NOT_REQUIRED` = ซ่อนปุ่ม
- ระบุไว้ที่นี่เพื่อให้ endpoint ตรงกัน · รายละเอียด layout ดู `screens/03-requests-and-my-work.md`

---

## 12. การเทียบกับหน้า `/roster/manpower/scheduling` ปัจจุบัน

| เรื่อง | หน้าเดิม (`app/[locale]/(protected)/roster/manpower/scheduling/page.tsx`) | หน้าใหม่ |
|---|---|---|
| ข้อมูล | mock ฝั่ง client: กะสร้างจากสูตร 3-on/3-off, รหัสกะคงที่ D N O L T (06:00–18:00), state ใน `useState` ไม่บันทึก | #1 จาก server · รหัสกะต่อสถานีจาก Human OS · บันทึกจริงผ่าน #9/#10 |
| การแก้ | คลิกวนรหัสกะ (`NEXT_SHIFT_CYCLE`) · "Auto-generate pattern" · "Reset all off" | เมนูช่อง (#3) + dryRun · auto-roster เป็นหน้าแยก (3a) · ไม่มีปุ่มล้างทั้งหมด (สมมติฐาน: ไม่อยู่ในข้อกำหนด) |
| ตรวจกฎ | แท็บ "FRMS Compliance" คำนวณในหน้า (`frmsAudits`: consecutive days, min rest, night fatigue, weekly hours) | rule engine ฝั่ง server · ผลอยู่ในช่อง (`checkSeverity`/`checkItems`) และ 25e · **ลบตรรกะ FRMS ในหน้า** (ข้อกำหนด §2 "ตรวจที่เดียว ใช้ทุกที่") |
| มอบหมายเที่ยวบินรายวัน | แท็บ Duty มีส่วน assign เที่ยวบินของวันที่เลือก (`flightAssignments`) | ย้ายไป Flight Roster (`01`) · 25d มีแค่ลิงก์ "Flights today →" |
| ช่วงเวลา | สัปดาห์เดียว (`WeekNav`) | สัปดาห์ / เดือน / สรุป / ช่วงกำหนดเอง |
| สิทธิ์ | `useMenuPermission(MENU.MANPOWER_ANALYSIS)` + `canEdit` | `ROSTER_SCHEDULE` + บทบาท × สถานี + `editable` ต่อช่อง |
| ใช้ต่อได้ | `RosterHeader`, `StationSelect`, `WeekNav`, `StatTile`, `Pill`, `LoadingBlock`, `EmptyBlock`, class `th`/`td`, ชุดสี badge กะ, โครง Card/Tabs | ทั้งหมดนี้ + component ใหม่ใน §0.2 |
| `useRosterStaff` / `useRosterFlights` / `analyzeManpower` | ใช้ข้อมูลช่างและเที่ยวบินเดิมคำนวณ peak | ไม่ใช้ในหน้าใหม่ (coverage มาจาก #1) · ยังใช้ในหน้า manpower อื่นจนกว่าจะเปลี่ยน |

**ข้อเสนอ:** **แทนที่** (ไม่ปรับปรุงหน้าเดิม) · สร้าง `/roster/schedule` ใหม่ แล้ว redirect `/roster/manpower/scheduling` → `/roster/schedule` (ตาม `../02-roster-changes.md`) · ระหว่างรอ backend ใช้ mock data layer ที่คืนรูปแบบตาม API spec (ไม่ใช้ state สูตรแบบหน้าเดิม) · เมื่อเปลี่ยนเมนู ต้องตรวจสิทธิ์ (MENU, แถว DB, sidebar, route map, ปุ่ม) และอัปเดต `PERMISSION_CHECKLIST.md`

---

## 13. สมมติฐานและเรื่องที่รอคำตอบ (ฝั่งหน้าจอ)

| # | เรื่อง | สมมติฐานที่ใช้ตอนนี้ | อ้างอิง API |
|---|---|---|---|
| S-1 | 25a มีแถว coverage และแถว open shift | มี (ต้นแบบ 25a ไม่มี) | #1 |
| S-2 | มุมมองเดือนแก้ในช่องได้ไหม | ไม่ได้ ไปแก้ใน 7 วัน · Multi-select ยังใช้ได้ | — |
| S-3 | Multi-select ข้ามสองรอบ | แยก 2 request + แจ้งผู้ใช้ | #9 |
| S-4 | ดูผล auto-roster เป็น Week / Month / Summary ก่อนยอมรับ | ต้องมี `versionSelector: { runId }` ใน #1 / #24 ซึ่ง API ยังไม่มี → เสนอเพิ่มหรือแสดงหลังยอมรับเท่านั้น | #1, #37 |
| S-5 | ยอมรับบางส่วน (UI) | เลือกใน drawer รายการเปลี่ยน | #39 |
| S-6 | dialog จองอบรม / อบรมภายใน / rotate | ออกแบบเอง (ต้นแบบมีแค่ปุ่ม) | #15, #17, #21 |
| S-7 | สรุปท้ายกะอยู่หน้าไหน | drawer ใน 27 ชั่วคราว | #55 |
| S-8 | toolbar ใน 25e แสดง Multi-select / Import | ซ่อน | — |
| S-9 | template CSV | frontend สร้าง | #12 |
| S-10 | grid poll อัตโนมัติ | ไม่ poll · refetch เมื่อ focus | #1 |
| S-11 | "6 steps" ของ auto-roster | ใช้ stepper 4 ขั้นตามต้นแบบ 3a ฉบับปรับปรุง | #30–39 |
| S-12 | คำถามด้านธุรกิจทั้งหมด | ดู API §13 (Q-1…Q-24) · ที่กระทบหน้าจอมาก: Q-3 (นิยาม OT ใน 25e), Q-5 (สีช่องเมื่อ coverage ขาด), Q-7 (เลขเวอร์ชันหลัง publish ใน 27), Q-8 (ข้อความผล CSV), Q-11 (ประเภท export ต่อบทบาท), Q-20 (การ์ด Human OS) | |
