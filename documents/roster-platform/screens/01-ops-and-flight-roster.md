# วิเคราะห์หน้าจอ · 01 Ops Dashboard และ Flight Roster

**สำหรับ:** ทีม frontend · **ฉบับ:** v0.1 · 6 Dec 2026
**API:** `../api-spec/01-ops-and-flight-roster.md` (อ้างเลข endpoint เป็น `#n` ตามตารางสรุป §3 ของไฟล์นั้น) · ข้อตกลงร่วม `../api-spec/00-conventions-and-data-model.md`
**ต้นแบบ:** `documents/ref-2/Roster-Platform-Prototype.html` (หน้า 34, 34b, 7b, 6, 6a, 8, 9, 9-EN, 9a, 9b, 10, 11, 12, 12a, 26 และแถบตัวกรองใช้ร่วม)

ข้อความใน UI เป็นภาษาอังกฤษ (ตามกติกาของ repo) · ต้นแบบเขียนเป็นไทย ใช้เป็นแนวทางเนื้อหาเท่านั้น · ตัวอย่าง 9-EN คือแนวทางคำภาษาอังกฤษ

---

## 0. ภาพรวมและโครงหน้า

### 0.1 เส้นทาง (route) ที่เสนอ
| หน้า | route (สมมติฐาน) | menuCode (สมมติฐาน · ต้องเพิ่มใน `MENU`, `MENUS_DB`, `PERMISSION_CHECKLIST.md`) |
|---|---|---|
| 34 / 34b Today | `/roster/today` (`?station=BKK` หรือ `?station=ALL`) | `ROSTER_TODAY` |
| Flight Roster (7b, 8, 9, 10, 12, 12a) | `/roster/flight-roster?view=day|week|table|people&mode=heatmap|timeline&stations=…&date=…` | `FLIGHT_ROSTER` (มีอยู่แล้ว) |
| 9a / 9b | dialog / sheet ใน `/roster/flight-roster` (ไม่ใช่หน้าแยก · ต้นแบบมีปุ่ม "‹ กลับไปตาราง" → ใช้ full-height sheet) | ใช้ `FLIGHT_ROSTER` + `canEdit` |
| 26 ยืนยัน assign | `/roster/flight-roster/confirm?team=…` | `FLIGHT_ROSTER_CONFIRM` (แยก เพราะสิทธิ์ต่างจากการดู) |
| 11 โหมดนำเสนอ | `/roster/flight-roster/present?station=…&week=…` | `FLIGHT_ROSTER` (`canView`) |

แถบสลับมุมมองในต้นแบบ ("วัน · สัปดาห์ · ตาราง · ตามคน · ยืนยัน assign [n]") ใช้ร่วมทุกหน้า Flight Roster · ป้ายตัวเลขบน "ยืนยัน assign" มาจาก #33 (จำนวน block `PENDING` + `OVERDUE` ที่ผู้ใช้ต้องทำ)

### 0.2 component ใช้ร่วม (สร้างครั้งเดียว)
| component | ใช้ที่ | หมายเหตุ |
|---|---|---|
| `FlightFilterBar` | 7b, 8, 9, 10, 12 | ดู §1 |
| `AirlineFilterDropdown` | ใน FilterBar (6a) | ใช้ `#10` facets |
| `StationMultiSelect` | FilterBar, 12, 12a | รายชื่อจาก `GET /roster/stations` |
| `ViewSwitcher` | ทุกหน้า Flight Roster | วัน / สัปดาห์ / ตาราง / ตามคน / ยืนยัน assign |
| `TimeBasisToggle` (LT / UTC) | FilterBar, 34b | เก็บใน URL + localStorage |
| `SyncBadge` | ทุกหน้า | แสดงเวลาซิงก์ AOG / HR / QA · เกิน 24 ชม. สีส้ม (`sync[].stale`) |
| `FlightBar` (แท่งเที่ยวบิน) | 7b, 10, 34 | สีตามแบบเครื่อง/สายการบิน · กรอบส้ม = ขาด CS หรือ Mech · กรอบแดง = ขาดทั้งคู่ · จาง = ผ่านไปแล้ว (`flags.isPast`) หรือค้างจากเมื่อวาน (`carriedOver`) · ป้าย `P` = Planning · ขีดฆ่า/"ยกเลิก" = Cancel |
| `HourlyOnGroundStrip` | 7b, 10, 8 | แถบจำนวนเครื่องบนพื้นรายชั่วโมง (แยกสีตาม family) |
| `FlightDetailPanel` | 7b, 9, 10, 34 | ดู §6 |
| `CandidateList` + `GateChecks` | 6, 9b, 26 | ✓ / ⚠ / ✕ ต่อด่าน ① องค์กร (gate 3) ② ลูกค้า (gate 5) ③ บุคคล (gate 4) + อยู่กะ (1) + ทับงาน (2) + พัก/ชั่วโมง (6) |
| `CheckResultView` | ทุก dialog ที่บันทึก | แปลง `CheckResult.items[].ruleCode + params` เป็นข้อความ (i18n) · WARN ต้องมีช่องเหตุผลต่อข้อ |
| `ReasonPicker` | 9a, 9b, 6, 26, dialog แก้เที่ยวบิน | หมวดจาก `GET /roster/lookups/reason-codes?context=…` + หมายเหตุ |
| `ImpactList` | 9a, 9b, dialog แก้เที่ยวบิน | แสดง `Impact[]` (✓ ยังทำได้ · ↺ ถูกปล่อย + ข้อเสนอ · ✕ ขาดคนเพิ่ม) |
| `StaffName` | ทุกหน้า | แสดง `shortName` เสมอ · ชื่อเต็มเฉพาะเมื่อ API ส่งมา (PDPA) |
| `InfoTip ⓘ` | ตัวเลขหลักใน 34 | ลิงก์ไปหน้าคำศัพท์ 37 ตาม `infoRef` |

### 0.3 กติกาทั่วไป
- **เวลา:** API ส่ง UTC เสมอ → แปลงเป็น LT ด้วย `Station.timezone` · ชี้ที่เวลาแสดงอีกแบบ (tooltip) · หลายสถานีแสดง LT ของแต่ละสถานี
- **ปุ่มที่ไม่มีสิทธิ์ไม่แสดง** (ข้อกำหนด §2) · ใช้ `GET /roster/me` (บทบาท × สถานี) ร่วมกับ `useMenuPermission(menuCode)` · หน้า 6 ใช้ `permissions` ที่ #14 ส่งมาโดยตรง
- **สถานะร่วม:** loading = skeleton ตามโครง (ไม่ใช่ spinner ทั้งหน้า) · error = แถบแดงพร้อมปุ่มลองใหม่ · `UPSTREAM_UNAVAILABLE` = แสดงข้อมูลล่าสุด + แถบเตือน · sync เกิน 24 ชม. = `SyncBadge` สีส้ม · 409 `VERSION_CONFLICT` = dialog "ข้อมูลถูกแก้โดยคนอื่น" แสดงค่าล่าสุดและให้เปิดใหม่ · 422 = แสดง `CheckResultView` ใน dialog (ไม่ปิด dialog) · 403 `OUTSIDE_DUTY_WINDOW` = ข้อความ + ปุ่ม "ส่งคำขอแก้ตาราง" (ไป `03`)
- **auto-refresh:** หน้า 34, 34b, 9 (และ 7b เมื่อดูวันนี้) poll #41 ทุก 60 วินาที → โหลด endpoint หลักใหม่เมื่อ `changed` · หยุดเมื่อแท็บซ่อน · แสดง "อัปเดต hh:mm" · ไม่รีเฟรชข้อมูลใน dialog ที่เปิดอยู่
- **ตัวเลขทุกตัวกดได้:** ใช้ `drilldown` จาก API แปลงเป็น URL (ไม่ประกอบตัวกรองเองใน frontend)

---

## 1. แถบตัวกรอง Flight Roster (component ใช้ร่วม)

**ใช้ที่:** 7b, 8, 9, 10, 12 (12a ใช้แถบย่อของตัวเอง §11)

**องค์ประกอบ (ตามลำดับในต้นแบบ)**
1. **Station** dropdown (`StationMultiSelect`): สถานีเดียวหรือหลายสถานี / "ทุกสถานี (n)" · รายการแสดงชื่อ สถานะ (ใช้งาน / เริ่ม เม.ย. 2027 · ยังไม่มีคน · UTC+9 / รออนุมัติจาก Compliance) และจำนวนเที่ยว (#8) · สถานีที่ยังไม่ ACTIVE เลือกได้แต่แสดง "—" · ปุ่ม "ตั้งเป็นค่าเริ่มต้น" (#40) และ "ใช้ (96 เที่ยว)"
2. **สายการบิน** "ทั้งหมด 12 · ขาดคน 5 ▾" → `AirlineFilterDropdown` (§3)
3. **แบบเครื่อง** "ทั้งหมด 7 แบบ · ขาดคน 5 ▾" → dropdown แบบเดียวกับสายการบิน (สมมติฐาน: จัดกลุ่มตาม family)
4. **สถานะเที่ยวบิน** checkbox chips พร้อมจำนวน: Current · Planning · Discussing · On hold · Suspended · Cancel · ไม่ให้บริการ (ค่าเริ่มต้นต้นแบบ: ติ๊กทั้งหมดยกเว้น On hold / Suspended) → `airlineStatuses` + `serviceStatuses`
5. **งาน** dropdown: ทั้งหมด / Full CRS / Nightstop / Marshalling / Towing / On Call → `workTypes`
6. **LT / UTC** toggle → `timeBasis`
7. **แสดงเฉพาะที่ขาดคน** checkbox → `shortStaffedOnly`

**ข้อมูล:** จำนวนในแต่ละตัวเลือกมาจาก `facets` ใน response ของมุมมองหลัก (#5, #6, #7, #4) · dropdown ที่ยังไม่กด "ใช้" ใช้ #10
**state:** เก็บใน URL query (แชร์ลิงก์ได้ · drilldown จาก Today ใช้ได้) · สลับมุมมองแล้วตัวกรองคงอยู่
**บรรทัด "‹ ก่อนหน้า ออกจากทัวร์ ถัดไป ›"** ในต้นแบบเป็นของทัวร์ต้นแบบ ไม่ต้องทำ

---

## 2. หน้า 34 · Today / Ops Dashboard (สถานีเดียว)

**วัตถุประสงค์:** หัวหน้ากะรู้ภายในหน้าเดียวว่าวันนี้เป็นอย่างไรและต้องทำอะไรตอนนี้
**ผู้ใช้หลัก:** หัวหน้ากะ / Duty engineer (เปิดมาเจอสถานีตัวเอง) · หัวหน้าสถานี · Planner (ดูได้ · เปิดมาเจอ 34b)

**Layout**
- **Header:** "Today · BKK · Thu 17 Dec 2026 · 10:11" · บรรทัดรอง: กะปัจจุบัน + ทีม + หัวหน้ากะ (`currentShift`) · `SyncBadge` (Human OS · ตารางบิน · QA) · ลิงก์ "ดูทุกสถานี" (→ 34b · แสดงเมื่อมีสิทธิ์มากกว่า 1 สถานี) · Station dropdown
- **แถบความคืบหน้า** (เต็มความกว้าง): บรรทัดหัว "เที่ยวบินวันนี้ 47 · ให้บริการ 44 · LT (UTC+7)" · stacked bar 4 ส่วน Completed / รอ THF / บนพื้น / กำลังจะมา (แต่ละส่วนกดได้) · แถวป้าย: Delayed · จอดนอนบนพื้น · AOG · Cancel · ไม่ให้บริการ (กดได้)
- **การ์ดตัวเลขหลัก 6 ใบ** (grid 3×2 บน desktop · 1 คอลัมน์บนมือถือ) แต่ละใบมี ⓘ: คนในกะตอนนี้ (9/9 · ลาป่วย 1 หาคนแทนแล้ว) · เที่ยวที่ยังขาดคน (2 · รายชื่อเที่ยว + ตำแหน่ง) · เหตุการณ์ด่วน AOG (ทะเบียน · สถานะ) · ยังไม่รับทราบ · CS ทำแทน Mech · ทับงานที่อนุญาต (นาที · มีเหตุผล)
- **คอลัมน์ซ้าย "ต้องทำตอนนี้"** (เรียงตามความเร่งด่วน · จาก #2): การ์ดต่อเรื่อง = หัวเรื่อง + ป้ายเวลา/อายุ + บรรทัดรายละเอียด + ปุ่มหลัก 1 ปุ่ม · 8 ชนิดตาม API §4.2
- **คอลัมน์ขวา:**
  - "เที่ยวบิน 3 ชม. ข้างหน้า" + ลิงก์ "Flight Roster →": รายการ เวลา · เที่ยวบิน · แบบ · ทะเบียน · stand · ชื่อ CS · ชื่อ Mech · ป้ายสถานะ (กำลังทำ / คนครบ / ETD +15 / ขาด Mech) · คลิกแถว → `FlightDetailPanel`
  - "ในกะตอนนี้ · 9 คน" (CS 4 · Mech 4 · OJT 1): ชื่อ + คุณสมบัติย่อ + ป้าย (หัวหน้ากะ / mentor / OJT ติดตาม X / D เท่านั้น) + สถานะ (ว่าง · ถัดไป 12:05 / กำลังทำ 5J929)
  - "กะถัดไป · N 19:00 · ทีม B": รายชื่อ + ช่องว่าง (ไม่มี B1 A320) + ข้อเสนอ + ปุ่ม "ส่ง open shift ด่วน"
- **Footer "ข้อมูล":** เวลาซิงก์แต่ละแหล่ง ✓ · "ไม่สอดคล้อง 2 รายการ →" (หน้า Data issues ใน `06`)

**Endpoint:** #1 (header, progress, kpis, upcoming, onShiftStaff, nextShift, sync) · #2 (ต้องทำตอนนี้) · #41 (polling)

**การกระทำ**
| ปุ่ม | ผล |
|---|---|
| ตัวเลข / ส่วนของแถบ / ป้าย | ไปหน้าที่กรองไว้ตาม `drilldown` |
| แนบ THF | dialog แนบ THF (§7.3) → #18, #19 |
| ยืนยัน (แบบเครื่องเปลี่ยน) | dialog ยืนยันไม่ให้บริการ: แสดงแบบเดิม→ใหม่ สัญญาครอบคลุมแบบไหน คนที่จะถูกคืน + เหตุผล → #21 (มีปุ่ม "ไม่ยืนยัน" → #22) |
| คัดลอกข้อความ LINE | คัดลอกข้อความ (สร้างจาก template i18n ตามภาษาผู้รับ) แล้วถาม "บันทึกว่าแจ้งแล้ว?" → #37 |
| เปิดหน้ายืนยัน | → หน้า 26 ของ block นั้น |
| ใช้ข้อเสนอ | dryRun #26 → แสดงผลตรวจ → ยืนยัน → #26 |
| ดูเหตุการณ์ | → รายละเอียดเหตุด่วนใน `03` |
| ดูทางแก้ (คุณสมบัติใกล้หมด) | เปิด `FlightDetailPanel` ของเที่ยวที่กระทบ → CandidateList (#23) |
| ยืนยัน OT | → หน้า OT ใน `03` |
| ส่ง open shift ด่วน | → สร้าง open shift ใน `03` (prefill จาก `nextShift.gaps`) |

**สิทธิ์:** ปุ่มใน "ต้องทำตอนนี้" แสดงตาม `primaryAction.allowed` · QA / HR / ผู้บริหาร เห็นตัวเลขแต่ไม่เห็นปุ่ม · แนบ THF ไม่แสดงสำหรับ Planner (ข้อกำหนด §4)
**States:** ไม่มีเที่ยววันนี้ → แถบว่าง "No flights today" · ไม่มีงานต้องทำ → "Nothing needs action" · ข้อมูลเก่า (`stale`) → `SyncBadge` ส้ม + ข้อความใต้ header · สถานีไม่มีตาราง publish → การ์ด "คนในกะ" แสดง "No published roster"
**สมมติฐาน:** ลำดับ / สีของการ์ด action ตาม `type` · Today ใช้ในเฟสแรกหรือไม่รอผู้บริหาร (★)

---

## 3. หน้า 6a · ตัวกรองสายการบิน (dropdown)

**Layout:** popover กว้าง ~360px · ช่องค้นหา · แท็บย่อย 3 อัน "ทั้งหมด · มีเที่ยวขาดคน (7) · ที่ฉันดูแล" · รายการ (checkbox) เรียงตามจำนวน: รหัส · เที่ยว · ขาดคน (— เมื่อ 0) · ส่วน "เลือกแล้ว" แสดง chip ✕ · footer: "ล้าง" · "บันทึกเป็นมุมมอง" · ปุ่มหลัก "ใช้ (132 เที่ยว)"
**ข้อมูล:** #10 (`facets.airlines`, `matchingFlights` คำนวณใหม่เมื่อติ๊ก · debounce 300ms)
**การกระทำ:** ใช้ → อัปเดต URL และโหลดมุมมองหลัก · บันทึกเป็นมุมมอง → #40
**สมมติฐาน:** "ที่ฉันดูแล" = `facets.airlines[].isMine` (★ นิยามการดูแลสายการบินยังไม่มีในข้อกำหนด · ซ่อนแท็บถ้าไม่มีข้อมูล)

---

## 4. หน้า 7b · Flight Roster วัน (มุมมองหลัก)

**วัตถุประสงค์:** เห็นเที่ยวบินทั้งวันเป็นไทม์ไลน์ต่อเครื่อง เห็นพีคและเที่ยวที่ขาดคน
**ผู้ใช้หลัก:** Planner · หัวหน้าสถานี · หัวหน้ากะ

**Layout**
- **Header:** "Flight Roster · BKK · Thu 17 Dec 2026 · ตารางบินอัปเดต 10:31" · ช่องค้นหาทะเบียน/เที่ยวบิน (`q`) · `ViewSwitcher` · ปุ่ม "ยืนยัน assign" · "+ เพิ่มเที่ยวบิน"
- **การ์ดสรุป 4 ใบ:** เที่ยวบินวันนี้ (47 · Current/Planning/Cancel) · เที่ยวบินสัปดาห์นี้ (321 · 14–20 Dec) · ลูกค้าวันนี้ (12 ราย · เครื่อง 19 ลำ · มีปัญหา 5 ราย) · ยังขาดคน (7 เที่ยว · ขาดบางตำแหน่ง 6 · ขาดทั้งคู่ 1)
- **ตาราง "สรุปตามแบบเครื่อง · วันนี้":** แบบเครื่อง · เที่ยว · ลำ · ช่วงพีค (เวลา · ลำ) · ขาดคน
- **"เครื่องบนพื้นรายชั่วโมง"** (`HourlyOnGroundStrip` · 24 ช่อง) + "พีคทั้งสถานี 20:00 · 6 ลำ"
- `FlightFilterBar`
- **ไทม์ไลน์:** แกน 00–22 (ทุก 2 ชม.) · หนึ่งแถว = เครื่องหนึ่งลำ (label = เลขเที่ยวบินแรก) · แท่ง `FlightBar` · เส้นแนวตั้ง "ตอนนี้" · legend ใต้ไทม์ไลน์ (สี family · ขาด CS หรือ Mech · ขาดทั้งคู่ · P = Planning · Cancel)
- **Hover card ของแท่ง** (ต้นแบบหน้า 6 ส่วนบน): เลขเที่ยวบิน · สายการบิน · ทะเบียน · แบบ · stand · STA · STD → ETD (+15) · ประเภท · เวลาจอด · กะ · สถานะ · CS 0/1 · Mech 1/1 ✓ · "คลิกเพื่อดูรายละเอียดและจัดคน"

**Endpoint:** #5 (ทุกอย่างในหน้า) · #10 (dropdown) · คลิกแท่ง → #14

**การกระทำ:** คลิกแท่ง → `FlightDetailPanel` (§6) · ตัวเลขในการ์ด → กรอง (ตั้ง `shortStaffedOnly` ฯลฯ) · แถวพีค → เลื่อนไทม์ไลน์ไปชั่วโมงนั้น · "+ เพิ่มเที่ยวบิน" → dialog สร้างเที่ยว ad-hoc (#39 · ★ ยังรอคำตอบ จะใช้ dialog เดิม `CreateProject` ชั่วคราวได้) · "ยืนยัน assign" → หน้า 26
**สิทธิ์:** "+ เพิ่มเที่ยวบิน" แสดงเมื่อ `canCreate` และบทบาท PL / SM◐ / SL◐ · "ยืนยัน assign" แสดงสำหรับ SL / SM / PL
**States:** ไม่มีเที่ยวตามตัวกรอง → empty + "Reset filters" · loading → skeleton แถว · หลายสถานี → ไทม์ไลน์จัดกลุ่มตามสถานี (สมมติฐาน · ต้นแบบหน้า 12 ใช้ตารางแทน)

---

## 5. หน้า 6 · แผงรายละเอียดเที่ยวบิน (`FlightDetailPanel`)

**รูปแบบ:** side sheet ด้านขวา (กว้าง ~480–560px · เต็มจอบนมือถือ) เปิดจาก 7b, 9, 10, 34
**ข้อมูล:** #14 · candidates #23 · solver #25

**Layout (บนลงล่าง)**
1. **Header:** รหัสสายการบิน (DRK) · "KB140 / KB141" · วันที่ · route (PBH → BKK → PBH) · ป้าย "เที่ยวบิน: Current" · ป้าย "จัดคน: ขาด CS · อีก 11 ชม. 39 นาที" (`staffingDeadline`) · ป้าย "เปลี่ยนเฉพาะวันนี้" ถ้ามี `dayExceptions` · ปุ่ม "จัดคน" (เลื่อนไปส่วนจัดคน)
2. **แท็บ:** รายละเอียด (ค่าเริ่มต้น) · เครื่อง & งาน MRO (★ ซ่อนจนมีแหล่งข้อมูล) · ประวัติ (audit จาก `06` กรอง entity FLIGHT)
3. **ข้อมูลเครื่อง (grid 2 คอลัมน์):** ทะเบียน · แบบ · เครื่องยนต์ · ประเทศจดทะเบียน (+ "ต้องมี approval") · ลูกค้าตามสัญญา · Stand · ประเภท
4. **ตารางเวลา (Local):** แถว ขาเข้า / ขาออก × คอลัมน์ Scheduled / Estimated / Actual · บรรทัด "จอด 8 ชม. 10 นาที · อยู่ในกะ N 17→18 ทั้งหมด" · ปุ่มแก้เวลา (เปิด dialog §7.2)
5. **Manning ตามสัญญา:** "DRK · Night-stop Daily check · ~3.5 MH" · ถ้าใช้ค่าเริ่มต้นองค์กรแสดงป้าย "Org default"
6. **ช่วงงาน:** จอดข้ามคืนแสดง 2 คอลัมน์ "รับเครื่อง · 17 · 21:50 · กะ N" และ "ปล่อยเครื่อง · 18 · 06:00 · กะ N เดียวกัน" + คำอธิบาย (คนเดิม / ส่งมอบงาน) · เที่ยวปกติแสดงช่วงเดียว
7. **ช่องตำแหน่ง (slots):** ต่อแถว: ตำแหน่ง (CS (B1) / B2 / Mech) · ข้อกำหนด (A319 · Customer auth DRK) · ชื่อคน ✓ / ⚠ / "ว่าง" · คลิกชื่อ → เปลี่ยนคน (9b) · ⚠ แสดงข้อความจาก `warnings` (เช่น "ถูกจัดให้ MH797 05:30–06:35 ทับช่วงท้าย 30 นาที")
8. **"ผู้ที่จัดเป็น CS ได้ · เรียงตามความเหมาะสม"** (`CandidateList` จาก #23 ของ slot ที่เลือก/ว่าง): ต่อคน ชื่อ · กะ · ช่วงว่าง · `GateChecks` (✓ ① approval ✓ ② ลูกค้า ✓ ③ ใบอนุญาต · ✓ พัก 11 ชม.) · เหตุผลถ้าไม่ผ่าน · ปุ่ม "Assign" เฉพาะคนที่ `eligible`
9. **"ข้อเสนอจาก solver":** ข้อความสรุปจาก `operations` + ผลรวม · ปุ่ม "ใช้ข้อเสนอ" · "ทางเลือกอื่น (2)"
10. **Footer:** แหล่งข้อมูล + เวลาซิงก์ + แก้ล่าสุดโดย · ปุ่ม "เรียกคนเพิ่ม" (→ #24 แล้วสร้าง CALLOUT ใน `03`) · "ขอ OT" (→ `03`) · "เพิ่มหมายเหตุ" · "บันทึก" (หมายเหตุ → #15)

**การกระทำ → endpoint:** Assign → dryRun #27 → `CheckResultView` (ใส่เหตุผลถ้า WARN) → #27 · ใช้ข้อเสนอ → #26 · เอาคนออก (เมนู ⋯ ในช่อง) → #30 · ยืนยันไม่ให้บริการ (ถ้ามี `serviceStatusProposal`) → #21/#22 · แนบ THF → #19
**สิทธิ์:** ใช้ `permissions` จาก #14 · `canAssign = false` → ซ่อน Assign / ใช้ข้อเสนอ / เรียกคน / ขอ OT · `withinEditWindow = false` (หัวหน้ากะ วันนอกเวร) → ปุ่มแสดงแต่ disabled พร้อมคำอธิบาย + "ส่งคำขอแก้ตาราง" · QA / HR อ่านอย่างเดียว
**States:** loading skeleton · เที่ยว Cancel / ไม่ให้บริการ → ซ่อนส่วนจัดคน แสดงเหตุ · ไม่มีใครผ่าน (`noEligible`) → แถบ "No eligible staff" + ปุ่มเหตุด่วน · 409 ระหว่าง assign → โหลด #14 ใหม่
**หมายเหตุ:** ต้นแบบใช้ชื่ออังกฤษ (Chaiwat P.) บางหน้าและไทยบางหน้า → ใช้ `StaffName` ตามภาษา UI

---

## 6. หน้า 8 · สัปดาห์ (heatmap)

**วัตถุประสงค์:** เห็นความหนาแน่นทั้งสัปดาห์และวันที่ต้องจัดคนก่อน · **ผู้ใช้:** Planner · หัวหน้าสถานี
**Layout**
- Header: "Flight Roster BKK · สัปดาห์ · LT (UTC+7)" · `SyncBadge` · Station · ตัวเลือกสัปดาห์ ‹ 16–22 Nov 2026 › · `ViewSwitcher` · "ยืนยัน assign 1"
- การ์ด 4 ใบ: เที่ยวบินสัปดาห์นี้ (321 · 7 วัน · 19 สายการบิน) · ขาด CS (48 ชม. ข้างหน้า) 10 + "อีก 214 เที่ยวยังไม่ถึงรอบจัด" · ขาด MECH (48 ชม.) · ข้อมูลไม่ครบ 40 (→ Data issues)
- `FlightFilterBar`
- แท็บย่อย: ภาพรวม (heatmap) · ไทม์ไลน์ (→ หน้า 10) · ปุ่ม "โหมดนำเสนอ" (→ 11)
- ตัวเลือก "แสดงในช่อง": เครื่องบนพื้น / CS ต้องการ / Mech ต้องการ (`cellMetric`) · legend สี: ครบ · ขาดบางส่วน · ขาดมาก · ยังไม่ถึงรอบจัด
- **Grid 7 แถว × 24 ชั่วโมง:** หัวแถว = วัน + จำนวนเที่ยว + สถานะ (ครบทุกเที่ยว / ขาด CS 2 · Mech 1 / ยังไม่จัด) · ช่อง = ตัวเลขตาม metric พื้นสีตาม `coverage` · กรอบน้ำเงิน = ชั่วโมงปัจจุบัน
- **แผงข้อสรุปด้านล่าง 3 ใบ:** ช่วงพีคประจำสัปดาห์ · ต้องจัดก่อน (ภายใน 48 ชม.) + ลิงก์ "เปิดวันนั้น" · เทียบกับกำลังคนในกะ + ลิงก์ "ส่งให้ Auto-roster" (`02`)
**Endpoint:** #6 (`mode: HEATMAP`) · **การกระทำ:** คลิกช่อง/ชื่อวัน → 7b วันนั้นเลื่อนไปชั่วโมงนั้น · การ์ด → drilldown
**States:** สัปดาห์ที่ยังไม่มีตาราง → แถวสีเทา "ยังไม่ถึงรอบจัด" · ไม่มีเที่ยว → empty

---

## 7. หน้า 9 / 9-EN · ตารางเวลาจริง

**วัตถุประสงค์:** หัวหน้ากะติดตามเที่ยวบินแบบเวลาจริง แก้เวลา / สถานะ แนบ THF เปลี่ยน/สลับคน
**ผู้ใช้หลัก:** หัวหน้ากะ · หัวหน้าสถานี

### 7.1 Layout
- Header: "Flight Roster BKK · Table · LT (UTC+7) · auto-refresh" · เวลาปัจจุบัน "12:20 LT · 05:20 UTC · Tue 17 Nov 2026" · `SyncBadge` (+ "ETA live" เมื่อ `etaLive`) · `ViewSwitcher`
- `FlightFilterBar`
- **Toolbar:** ค้นหา · "ช่วงวัน: วันนี้ ▾" (`range`) · chip กรองเร็ว "Short CS 2" / "Short Mech 3" / "Awaiting THF 1" (toggle `shortRoles` / `phases`) · ปุ่ม "สลับคน (เลือก 2 เที่ยว)" (เปิดโหมดเลือก checkbox → 9a) · toggle "แสดง Completed (18)" · "ส่งออก Excel" (#11)
- **ตาราง** คอลัมน์: FLIGHT · ROUTE | REG | A/C · ENGINE | STA | ETA ✎ (แก้ inline หรือเปิด dialog) | STD / ETD | TIME TO GO | WORK | CS | MECH | THF | STATUS | Edit
- แถวหัวกลุ่ม (ไม่ใช่ข้อมูล):
  - "✓ Completed 18 flights · hidden · Show" (พับไว้)
  - "1 · Awaiting THF · departed, not yet attached · sorted by actual departure"
  - "2 · On ground now · sorted by ETD, else STD · includes nightstops and multi-day stays"
  - "3 · Arriving · sorted by ETA, else STA"
  - "▸ Tomorrow Wed 18 Nov · 46 flights · Short CS 8 · Mech 5" (กางแล้วโหลด #7 ช่วงพรุ่งนี้)
- แถวจอดข้ามคืน: ช่อง CS / MECH แสดง 2 บรรทัด "Receive: ชื่อ" / "Release: ชื่อ"
- ช่อง CS / MECH: ชื่อ (คลิก → 9b) · "0/1" สีส้ม/แดงเมื่อขาด · ไอคอน ⚠ ถ้า `checkSeverity = WARN` · ไอคอนนาฬิกาถ้ายังไม่รับทราบ
- ช่อง THF: ✓ เลข THF / ปุ่ม "Attach" (เฉพาะ phase ≠ INCOMING)
- footnote ใต้ตาราง (กติกาการเรียง / Completed / จอดข้ามคืน / LT-UTC / ETA re-check / สถานะสายการบิน vs การให้บริการ) → แสดงเป็น ⓘ ที่หัวตารางแทนข้อความยาว (สมมติฐาน)

### 7.2 Dialog "Edit flight PR730 / PR731 · RP-XXP"
- ช่อง: ETA · ATA (actual) · ETD · ATD (actual) — datetime ตาม `timeBasis` · ส่งเป็น UTC
- สถานะเที่ยวบิน: Current / Planning / Discussing / Cancel (radio · เปลี่ยนเฉพาะวันนี้ → แสดงป้ายบอก)
- THF: ★ ต้นแบบเป็นช่องลากไฟล์ PDF / รูป · **เฟสนี้ทำเป็นตัวเลือก THF ที่มีอยู่** (#18) จนกว่าจะได้คำตอบเรื่องอัปโหลด (API §10 Q7)
- หมายเหตุ
- **บรรทัดผลตรวจสด:** เมื่อแก้ ETA/ETD → เรียก #15 `dryRun: true` (debounce 500ms) → แสดง "ETA 12:01 → assigned staff still in shift D, no overlap ✓" หรือรายการ `impacts` · ข้อความ "every change is recorded in the audit log"
- ปุ่ม Cancel / Save → #15 · ถ้ามีการเปลี่ยนสถานะต้องเลือกเหตุผล (`ReasonPicker`)
- 409 → แสดงค่าล่าสุดเทียบกับที่พิมพ์

### 7.3 Dialog แนบ THF
รายการ THF ที่จับคู่ได้ (#18: เลข THF · ทะเบียน · เวลาสร้าง · สถานะ) + ช่องพิมพ์เลข THF · Attach → #19 · ไม่มีรายการ → ข้อความ "No matching THF found" + ลิงก์ไปหน้า THF เดิมของ SAMS (สมมติฐาน)

**Endpoint:** #7 (ตาราง) · #15 (แก้) · #18/#19 (THF) · #11 (Excel) · #41 (polling 60s)
**สิทธิ์:** ETA ✎ / Edit / สลับคน / คลิกชื่อเปลี่ยนคน → PL, SM◐, SL◐ · Attach THF → SM◐, SL◐ เท่านั้น (Planner ไม่เห็น) · ส่งออก → `canExport` · QA / HR: ตารางอ่านอย่างเดียว
**States:** กลุ่มว่าง → ซ่อนหัวกลุ่ม (ยกเว้น "Arriving" แสดง "No more arrivals today") · stale AOG → แถบส้ม · แถวที่เปลี่ยนจาก polling → highlight สั้น ๆ · ระหว่างเปิด dialog ไม่ refresh แถวนั้น
**9-EN:** หน้าเดียวกันในภาษาอังกฤษ ใช้เป็นแหล่งคำแปล (Awaiting THF, On ground now, Arriving, Time to go, Short CS, Swap staff (select 2 flights), Show Completed) · ต้นแบบ 9-EN ยังมีตัวกรองเป็นภาษาไทย → ต้องแปลด้วย

---

## 8. หน้า 9a · สลับคนระหว่างสองเที่ยว

**เข้า:** เลือก 2 แถวในตาราง 9 แล้วกด "สลับคน" · **รูปแบบ:** full-height sheet มี "‹ กลับไปตาราง"
**Layout**
- Header: "Swap staff between two flights · BKK · Tue 17 Nov · 12:20 LT" · `SyncBadge` (QA)
- แถบ "สถานการณ์" (ข้อความอธิบายในต้นแบบเป็นตัวอย่าง ไม่ต้องทำ)
- **การ์ดเที่ยว A และ B เคียงกัน:** สายการบิน + เลขเที่ยว · สถานะ (Delayed · ETA 12:35 / Scheduled) · เวลา · แบบเครื่อง · งาน · แถวต่อตำแหน่ง: CS "Phaisal S. → Norasate P. after swap" / Mech "Tawatchai S. not swapped" / "ว่าง 0/1 ไม่มีคนให้สลับ" · checkbox เลือกตำแหน่งที่จะสลับ (disabled เมื่อ `swappable = false`)
- **"ผลตรวจหลังสลับ":** ต่อทิศทาง: "Norasate P. → AI2341 (12:35–13:45) Pass" + `GateChecks` · รายการ "ถ้าสลับ Mech … สลับไม่ได้" จาก `unswappableRoles` · บรรทัดสรุป "ตรวจผลต่อเที่ยวอื่นแล้ว ไม่มีเที่ยวไหนขาดคน" (`noOtherFlightBecomesShort`)
- **"บันทึกการสลับ":** `ReasonPicker` (เหตุด่วน/AOG · ดีเลย์ทำให้ทับ · ป่วย/ลากะทันหัน · งานเพิ่ม · เปลี่ยนแบบเครื่อง · อื่น ๆ) · หมายเหตุ · ข้อความแจ้งว่าจะแจ้งทั้งสองคนทันที และบันทึก audit รายการเดียว
- Footer: Cancel · ปุ่มหลัก "Swap CS 1 pair" (ข้อความตามจำนวนคู่ที่เลือก)
**Endpoint:** เปิด → #29 `dryRun: true, pairs: []` (ให้ server เสนอคู่) · เปลี่ยน checkbox → #29 dryRun ใหม่ · บันทึก → #29
**สิทธิ์:** PL · SM◐ · SL◐ (ภายในเวร) · ไม่มีสิทธิ์ → ปุ่ม "สลับคน" ในตารางไม่แสดง
**States:** 2 เที่ยวต่างสถานี → ปุ่มสลับ disabled ตั้งแต่ตาราง · ไม่มีคู่ที่สลับได้ → ปุ่มหลัก disabled + เหตุผล · 422 → แสดงผลตรวจ · 409 → โหลดใหม่

---

## 9. หน้า 9b · เปลี่ยนคนในเที่ยว

**เข้า:** คลิกชื่อในช่อง CS / Mech ของตาราง 9 หรือ "เปลี่ยนคน" ในแผง 6 · หรือจากการแจ้งเตือนว่าคนเดิมติดกฎหลังแก้เวลา
**Layout**
- Header + "‹ กลับไปตาราง" · แถบ "สาเหตุ" เมื่อเปิดจากระบบ (เช่น ETD เลื่อนทำให้ทับ · จาก `checkResult` ของ assignment เดิม)
- **การ์ดเที่ยว:** สายการบิน · งาน · เลขเที่ยว · เวลา · แบบเครื่อง · ทะเบียน
- **คนเดิม → คนใหม่:** "CS · current: Tanawat R. ✕ overlaps PR730 until 13:50" ↓ "CS · new: Pongsak W. passes all gates · free until 14:50"
- แถว Mech (ถ้าว่าง): "0/1 · เลือก Mech" + ข้อความ fallback "ไม่มี Mech ว่าง · CS ทำแทน Mech ได้ 1 คน (Norasate P.) · กะ D ยังมี CS พอเซ็น CRS" (`csAsMechFallback`)
- **"ผลต่อเที่ยวอื่น"** (`ImpactList`): ✓ คนใหม่ยังทำ LY081 ได้ · ↺ คนเดิมถูกปล่อย + ข้อเสนอ (checkbox "ทำตามข้อเสนอนี้ด้วย" → `applySuggestionsForReleased`) · ✓ ไม่มีเที่ยวอื่นขาดคนเพิ่ม
- **"เลือก CS คนใหม่"** (`CandidateList`): หัว "ผ่านด่าน 3 คน (1 คนทับไม่เกิน 15 นาที) · เรียงตามความเหมาะสม" · radio ต่อคน + `GateChecks` + ป้าย "แนะนำ" / "ทับไม่เกินเกณฑ์" (ต้องใส่เหตุผลทับงาน) · ส่วนพับ "ไม่ผ่านด่าน 3 คน (ดูเหตุผล)" แสดงชื่อ + เหตุข้อแรก
- `ReasonPicker` (ดีเลย์ทำให้เวลาทับ · ป่วย/ลากะทันหัน · ต้องไปงานอื่น/AOG · เปลี่ยนแบบเครื่อง · อื่น ๆ) · หมายเหตุ · ช่อง "ส่งมอบงาน" แสดงเมื่อเริ่มงานแล้ว (บังคับ)
- ข้อความ: แจ้งคนเดิมและคนใหม่ทันที · บันทึก audit · "ไม่มีใครผ่าน? เปิดทางเลือกเหตุการณ์ด่วน" (ลิงก์ → รายการ #24)
- Footer: Cancel · ปุ่มหลัก "Change to Pongsak W."
**Endpoint:** #23 (`replacingAssignmentId`) · เลือกคน → #28 dryRun (ได้ impacts + checkResult) · บันทึก → #28 · Mech ว่าง → #27 · เหตุด่วน → #24
**สิทธิ์:** PL · SM◐ · SL◐ · QA / HR คลิกชื่อแล้วเห็นเฉพาะข้อมูล (ไม่เปิด 9b)
**States:** ไม่มีผู้ผ่าน → ซ่อนรายการ แสดงปุ่มเหตุด่วนเด่น · ผู้สมัครที่ต้องอนุมัติ (ทับเกิน 15 นาที) → ป้าย "Needs approval" และปุ่มหลักเปลี่ยนเป็น "Submit for approval"

---

## 10. หน้า 10 · สัปดาห์ (ไทม์ไลน์)

**Layout:** header / การ์ด / `FlightFilterBar` เหมือนหน้า 8 · แท็บ "ไทม์ไลน์" active · ตัวเลือก "สีตาม: แบบเครื่อง / สายการบิน" · toggle "แถบจำนวนเครื่องบนพื้น" · toggle "แสดงชื่อเที่ยวบิน" · legend · แกน 00–23
- ต่อวัน: แถวหัวพับ/กางได้ "▾ Tue 17 · today · 47 flights · max 13 aircraft · 00:00" · เมื่อกาง: `HourlyOnGroundStrip` แยกสี family (กรอบที่ชั่วโมงสูงสุด) + แท่ง `FlightBar` ของทุกเที่ยว (แถบจางสำหรับเครื่องค้างจากเมื่อวาน) · ค่าเริ่มต้นกางวันนี้และพรุ่งนี้ (ตามต้นแบบ)
**Endpoint:** #6 (`mode: TIMELINE`) · คลิกแท่ง → `FlightDetailPanel` (#14)
**การนำกลับมาใช้:** `WeekFlightTimeline` เดิมเป็นฐานได้ แต่ต้องเพิ่มการพับรายวัน แถบรายชั่วโมง กรอบสถานะ และรับ `FlightRow` แทน `FlightItem`

---

## 11. หน้า 12 · หลายสถานี / ทุกสถานี

**Layout**
- Header: "Flight Roster · All stations · Tue 17 Nov 2026" · Station "ทุกสถานี (4)" · ‹ วันที่ › · `ViewSwitcher`
- **แถบการ์ดสถานี** (scroll แนวนอนบนมือถือ): "All stations 96 flights · Short CS 5 · Mech 2" + การ์ดต่อสถานี (เที่ยว · ขาด CS/Mech หรือ "ครบ") · คลิกการ์ด → กรองสถานีนั้น
- `FlightFilterBar` (Station = multi-select · dropdown ในต้นแบบแสดงรายชื่อสถานีพร้อมสถานะและจำนวน)
- Toolbar: chip "Short CS 5" · "Short Mech 2" · "Group by: Station / Time" · "Export Excel"
- **ตาราง:** STATION | FLIGHT | REG | ROUTE | A/C | STA | STD | CS | MECH | เปิด · แถวหัวกลุ่ม "▾ BKK · 47 flights (showing n) · Short …" พับได้ · เวลาแสดง LT ของแต่ละสถานี (หรือ UTC ทั้งหมดเมื่อเลือก UTC)
**Endpoint:** #8 (การ์ดสถานี) · #4 (`groupBy`) · #11 · #40 ("ตั้งเป็นค่าเริ่มต้น")
**การกระทำ:** "เปิด" → 7b ของสถานีนั้นวันนั้น · คลิกแถว → `FlightDetailPanel`
**สิทธิ์:** แสดงเฉพาะสถานีที่มีสิทธิ์ ("ทุกสถานีที่ฉันมีสิทธิ์ (n)") · SL / SM ที่มีสิทธิ์สถานีเดียวไม่เห็นตัวเลือก "ทุกสถานี"
**States:** สถานี SETUP / PENDING_APPROVAL แสดงในรายการเลือก แต่ไม่มีข้อมูล ("—") · แบ่งหน้าต่อกลุ่ม (perPage 100)

---

## 12. หน้า 12a · มุมมองตามคน

**วัตถุประสงค์:** ตอบคำถาม "วันนี้ใครทำ B737 / A350" · **ผู้ใช้:** Planner · หัวหน้าสถานี · หัวหน้ากะ · QA
**Layout**
- Header: "Flight Roster · Who works which flight" · `ViewSwitcher` (ตามคน active)
- แถบตัวกรองย่อ: วัน ("Today · Thu 17 Dec ▾") · Station (ทุกสถานี ▾) · chip แบบเครื่อง (ทั้งหมด · A320 family · B737 · A350 · B787 · ATR · multi-select) · "CS + Mech ▾" (positions) · toggle "กรองในตาราง" (`restrictAssignmentsToFilter`) · "Export ▾"
- แถบผล: "7 people · 7 flights · 2 stations" · "ยังไม่มีคน 1 เที่ยว" (กด → เลื่อนไปส่วน unstaffed) · ลิงก์ "บันทึกเป็นมุมมองของฉัน" (#40 + `searchAlias`) พร้อมคำอธิบายใช้จากค้นหารวมได้
- **ตาราง จัดกลุ่มตามสถานี** ("BKK 5 people · 5 flights"): ชื่อ · ID · เลขใบอนุญาต | ตำแหน่ง (CS · B1 / Mech) | กะ (D 07–19) | เที่ยวบินที่ได้รับ (chips: เวลา · เที่ยวบิน · ทะเบียน · แบบ · หน้าที่ CRS/B2/Mech · ป้าย night-stop · chip จางพร้อม "— not in filter" เมื่ออยู่นอกตัวกรอง)
- แถว unstaffed ท้ายกลุ่ม: "No CS · 21:30 XD711 · A350 · needs B1 A350 · Piyapong M. in training until 17 Dec"
**Endpoint:** #9 · Export → #11 (`view: PEOPLE`)
**การกระทำ:** คลิก chip เที่ยวบิน → `FlightDetailPanel` · คลิก unstaffed → `FlightDetailPanel` ที่ slot ว่าง
**สิทธิ์:** เลขใบอนุญาต / ชื่อเต็มแสดงตามที่ API ส่ง · Export ตาม `canExport`
**States:** ไม่มีคนตรงตัวกรอง → empty · หลายสถานีคนละ timezone → แสดงเวลา LT ต่อสถานีพร้อมป้าย UTC offset

---

## 13. หน้า 26 · ยืนยันการ assign ต้นช่วงทำงาน

**วัตถุประสงค์:** หัวหน้ากะตรวจและยืนยัน assignment ของทีมตลอดช่วงทำงาน (D D N N) ก่อน briefing
**ผู้ใช้หลัก:** หัวหน้ากะ (ทีมตัวเองเป็นค่าเริ่มต้น) · Planner (ดูทุกทีม)

**Layout**
- Header: "Confirm assignments · Team A · BKK · Thu 17 – Sun 20 Dec (D D N N) · Shift lead: Pongsakorn W." · ป้ายนับถอยหลัง "Confirm before briefing 06:45 · 35 min left" (`dueAt` · สีแดงเมื่อเลย) · `ViewSwitcher`
- **"สถานะทุกทีม · BKK":** chip ต่อทีม (ทีม · ช่วงวัน · สถานะ ค้าง/ยังไม่ถึงกำหนด/ยืนยันแล้ว เวลา/เลยกำหนด) · คลิกเปลี่ยน block · คำอธิบาย "planner เห็นทุกทีม · หัวหน้ากะเห็นทีมตัวเองเป็นค่าเริ่มต้น"
- **แถบวัน 4 การ์ด:** วัน + กะ · "8 flights · assigned 7/8" · "issues 1 · changed 3" / "ready" · คลิกเลือกวัน
- **ตารางของวันที่เลือก:** หัว "Thu 17 Dec · Shift D 07:00–19:00 · changed from forecast 3 · issues 1" · แท็บกรอง ทั้งหมด / เปลี่ยน / ปัญหา · คอลัมน์ เวลา | เที่ยวบิน · เครื่อง (ทะเบียน · แบบ · สายการบิน) | CS | Mech | สถานะ · ชื่อที่เปลี่ยนจากคาดการณ์ไฮไลต์ + "เดิม: X" · "ยังไม่มีคน" สีแดง · สถานะ (พร้อม · ETD +20 ยังไม่ชนเที่ยวถัดไป / เวลาเปลี่ยน STA 08:15 → 08:40 / ปรับให้แล้ว เดิมชนเวลา / ขาด Mech + เหตุ) · OJT แสดงใต้ชื่อ mentor · legend ใต้ตาราง · คลิกชื่อ → `CandidateList` (popover) → #28
- **แผงขวา "ต้องจัดการก่อนยืนยัน":** การ์ดต่อ issue + ข้อเสนอ + ปุ่ม "ใช้ข้อเสนอ" (#26) / "ส่งคำขอ" (ขอคนทีมอื่นที่หยุด → `03`) / "เลือกเอง" (`CandidateList`)
- **"ทีม A · จำนวนเที่ยวต่อคน":** ตาราง ชื่อ + หมายเหตุ (หัวหน้ากะ / mentor / HF หมดอายุ 18 ธ.ค. / D เท่านั้น / OJT ตาม X) × วัน · "–" = ไม่ได้ทำงาน
- **Footer:** ข้อความ "เมื่อยืนยัน ระบบส่งรายการเที่ยวของแต่ละคนให้ช่าง · หลังยืนยันยังแก้ได้ระหว่างกะ (ต้องใส่เหตุผล)" · ปุ่ม "Confirm whole block 17–20 Dec and notify team" (หลัก) · "Confirm today only"
**Endpoint:** #33 (สถานะทีม + ป้ายตัวเลขใน ViewSwitcher) · #34 (รายละเอียด) · #35 (ยืนยัน) · #23 / #28 / #26 (แก้ก่อนยืนยัน)
**สิทธิ์:** ปุ่มยืนยันแสดงเฉพาะหัวหน้ากะของทีมนั้น (★ Planner / หัวหน้าสถานียืนยันแทนได้หรือไม่) · Planner เห็นทุกทีมแต่ไม่เห็นปุ่มยืนยัน (สมมติฐานจนกว่าจะได้คำตอบ)
**States:** block `NOT_DUE` → อ่านอย่างเดียว + "ยังไม่ถึงกำหนด" · `CONFIRMED` → แถบเขียว "ยืนยันแล้ว เวลา โดย" และปุ่มยืนยันซ่อน · `OVERDUE` → แถบแดง · มี issue BLOCK → ปุ่มยืนยัน disabled · issue WARN → ยืนยันได้แต่ต้องใส่เหตุผล (dialog)
**หมายเหตุ:** ต้นแบบเขียนว่าส่งเข้า "แอปมือถือ" แต่ข้อกำหนด §10 ให้ใช้หน้าเว็บงานของฉันในเฟสแรก → ข้อความ UI ใช้ "My Work"

---

## 14. หน้า 34b · Today → ทุกสถานี

**ผู้ใช้หลัก:** ผู้บริหาร · Planner (เปิด Today มาเจอหน้านี้)
**Layout**
- Header: "Today · All stations · Thu 17 Dec 2026 · 10:11 LT of each station" · toggle LT / UTC
- **การ์ดรวม 5–6 ใบ:** เที่ยวบินวันนี้ (ให้บริการ) 99 + "103 รวม Cancel และไม่ให้บริการ" · Completed 31 (ออกแล้วและแนบ THF) · เหลือ 68 (บนพื้น 6 · กำลังจะมา 61 · รอ THF 1) · เที่ยวที่ขาดคน 9 (+ ข้อความเด่น "DMK no Mech 5 flights") · AOG 1 (BKK HS-XXG) · ยังไม่รับทราบ 2 (BKK)
- **ตารางสถานี:** สถานี | ความคืบหน้า (stacked bar 4 ส่วน) | เหลือ | รอ THF | ขาด CS / Mech | AOG | Delayed | Cancel · ไม่ให้บริการ | คนในกะ | ยังไม่รับทราบ | CS แทน Mech | เปิด · legend ใต้ตาราง · ตัวเลขที่ไม่ใช่ 0 ในคอลัมน์ปัญหาเน้นสี
- footnote: "Cancel และไม่ให้บริการไม่นับใน 'เหลือ' · อัปเดตทุกนาที · กดชื่อสถานีหรือ 'เปิด' เพื่อดู Today ของสถานีนั้น"
**Endpoint:** #3 · #41 (polling 60s)
**การกระทำ:** ชื่อสถานี / "เปิด" → 34 ของสถานีนั้น · ตัวเลขในแถว → 9 ของสถานีนั้นพร้อมตัวกรอง
**สิทธิ์:** ไม่มีปุ่มแก้ไขในหน้านี้ · ผู้มีสิทธิ์สถานีเดียวถูก redirect ไป 34
**States:** สถานีที่ยังไม่ ACTIVE → แถวสีเทาพร้อมสถานะ · stale → `SyncBadge` ส้มต่อแถว (สมมติฐาน)

---

## 15. หน้า 11 · โหมดนำเสนอ (ผู้บริหาร)

**วัตถุประสงค์:** สรุปปริมาณงานสัปดาห์สำหรับประชุม · ไม่มีชื่อคน
**Layout (เต็มจอ ไม่มี sidebar)**
- Header: "Line Maintenance · BKK · Workload week 16 – 22 Nov 2026" · Station · ปุ่ม "Export PDF" · "Share read-only link" · "Exit presentation"
- **KPI 4 ใบ:** เที่ยวบินทั้งสัปดาห์ (321 · เฉลี่ย 46/วัน) · สายการบินลูกค้า (19 · 6 รายใหญ่ 69%) · เครื่องบนพื้นพร้อมกันสูงสุด (15 ลำ · พุธ 18 22:00) · ช่วงหนาแน่นทุกวัน (20:00–24:00 · เฉลี่ย 8.6 ลำ)
- **กราฟแท่งซ้อน "เที่ยวบินรายวัน แยกตามสายการบิน"** (7 วัน · top 6 + อื่น ๆ · legend พร้อมจำนวน)
- **กราฟเส้น "จำนวนเครื่องบนพื้นพร้อมกัน รายชั่วโมง"** (เส้นจาง = แต่ละวัน · เส้นเข้ม = เฉลี่ย 7 วัน)
- **heatmap "ความหนาแน่นทั้งสัปดาห์"** (7 × 24 · สเกล น้อย–มาก)
- **"ข้อสรุปสำหรับการวางกำลังคน" 3 ข้อ** จาก `insights` (ข้อความ i18n จากรหัส) · ข้อ 3 ใช้ข้อมูลกำลังคนจริง (ต้นแบบระบุ "[ดึงจาก roster จริง]") · ไม่มีข้อมูล → ซ่อนข้อนั้น
**Endpoint:** #12 · #13 (แชร์ลิงก์) · Export PDF = พิมพ์จาก browser (สมมติฐาน · ★)
**สิทธิ์:** ปุ่มแชร์ลิงก์แสดงสำหรับ PL / SM / EX (★ นโยบายลิงก์ภายนอก)
**States:** สัปดาห์ไม่มีเที่ยว → empty · ลิงก์แชร์หมดอายุ → หน้า "Link expired"
**กราฟ:** ใช้ library chart ที่ repo มีอยู่ (ตรวจใน `package.json` ก่อนเพิ่มใหม่)

---

## 16. การเทียบกับหน้า `/roster/flight-roster` ปัจจุบัน

ไฟล์ `app/[locale]/(protected)/roster/flight-roster/page.tsx` (634 บรรทัด) ปัจจุบัน:
- 3 มุมมอง `week` / `day` / `table` · ข้อมูลจาก `useRosterFlights(stationCode, weekStart)` (`lib/roster/useRosterData.ts`) ซึ่งเรียก `/flight/listdata` ของระบบเดิม แล้วกรอง / นับ ขาด CS / Mech ฝั่ง frontend (`getMissingStaff` จาก `csList` / `mechList`)
- ตัวกรองแบบ chip (สายการบิน · แบบเครื่อง · Planning/Current) · `StatTile` 4 ใบ · `WeekNav` · `StationSelect`
- component: `WeekFlightTimeline`, `CustomFlightTimeline`, `TimelineLegend` (`components/flight-timeline/*`) · dialog `CreateProject` / `EditFlight` จาก `/flight`
- สิทธิ์: `useMenuPermission(MENU.FLIGHT_ROSTER)` (`canCreate` → ปุ่มเพิ่มเที่ยวบิน)

| ส่วน | ใช้ต่อ | ต้องเปลี่ยน / แทนที่ |
|---|---|---|
| route + menuCode `FLIGHT_ROSTER` | ใช้ต่อ | เพิ่ม view `people` · หน้าลูก `confirm`, `present` · menuCode ใหม่ `ROSTER_TODAY`, `FLIGHT_ROSTER_CONFIRM` (ตรวจ permission checklist ทุกจุด) |
| `RosterUi` (`RosterHeader`, `StatTile`, `StationSelect`, `WeekNav`, `Pill`, `EmptyBlock`, `LoadingBlock`) | ใช้ต่อ | `StationSelect` ต้องรองรับหลายสถานี / ทุกสถานี และสถานะสถานี |
| แหล่งข้อมูล `useRosterFlights` (`/flight/listdata`) | ใช้ได้ชั่วคราวก่อน API ใหม่พร้อม | แทนด้วย #5 / #6 / #7 · **ห้ามคำนวณขาดคนหรือ phase ฝั่ง frontend** เมื่อ API ใหม่พร้อม (ตัวเลขต้องตรงกับ Today) |
| `WeekFlightTimeline` | ฐานของหน้า 10 | เพิ่มพับรายวัน, แถบรายชั่วโมง, กรอบขาดคน, สีตามสายการบิน, รับ `FlightRow` |
| `CustomFlightTimeline` (day) | ฐานของหน้า 7b | เปลี่ยนเป็นแถวต่อเครื่อง (ทะเบียน), แท่งจาง, ป้าย P / Cancel, hover card, คลิกเปิด `FlightDetailPanel` |
| มุมมอง `table` เดิม | ไม่ใช้ | แทนด้วยตาราง 3 กลุ่ม (หน้า 9) |
| ตัวกรอง chip เดิม | ไม่ใช้ | แทนด้วย `FlightFilterBar` + dropdown 6a (state ใน URL) |
| `getFlightColors`, `formatFlightLabel`, `getFlightLocalRange` | ใช้ต่อได้ (สีและ format) | ปรับให้รับ `FlightRow` และ timezone ของสถานี (ไม่ใช่ timezone ของ browser) |
| `CreateProject` (เพิ่มเที่ยวบิน) | ชั่วคราว | รอคำตอบ ad-hoc (#39 · API §10 Q8) |
| `EditFlight` (แก้เที่ยวบินเต็ม) | ไม่ใช้ในหน้านี้ | แทนด้วย dialog แก้ ETA/ATA/ETD/ATD/สถานะ (§7.2) เพราะ roster แก้ได้เฉพาะ field หน้างาน |
| THF | ใช้ระเบียน THF เดิม (`lib/api/lineMaintenances/*`, `thfNumber`, `mappingStatus`) | dialog แนบ THF ใหม่เรียก #18/#19 (backend ผูกกับระเบียนเดิม) |
| ไม่มีในหน้าเดิม | — | สร้างใหม่: Today 34 / 34b, `FlightDetailPanel`, 9a, 9b, 12, 12a, 26, 11, `CandidateList`, `CheckResultView`, `ReasonPicker`, `ImpactList`, polling |

**ลำดับที่แนะนำ (ไม่บังคับ):** `FlightFilterBar` + `FlightRow` types → 9 (ตารางเวลาจริง) + dialog แก้เที่ยวบิน → `FlightDetailPanel` + `CandidateList` → 9b / 9a → 7b / 10 / 8 → 34 / 34b → 26 → 12 / 12a → 11

---

## 17. สมมติฐานและเรื่องที่รอคำตอบ (ฝั่งหน้าจอ)

- route / menuCode ทั้งหมดใน §0.1 เป็นข้อเสนอ ต้องอัปเดต `MENU`, `MENUS_DB`, sidebar, route map และ `PERMISSION_CHECKLIST.md` เมื่อสร้างจริง
- 9a / 9b เป็น sheet ในหน้าเดียวกัน ไม่ใช่ route แยก
- THF ในเฟสนี้ = เลือกระเบียนที่มีอยู่ ไม่ใช่อัปโหลดไฟล์ (API §10 Q7)
- ปุ่มยืนยันในหน้า 26 แสดงเฉพาะหัวหน้ากะของทีม (API §10 Q2)
- แท็บ "เครื่อง & งาน MRO" ซ่อนไว้ (API §10 Q9)
- Export PDF ของโหมดนำเสนอ = พิมพ์จาก browser (API §10 Q12)
- แท็บ "ที่ฉันดูแล" ในตัวกรองสายการบินซ่อนจนกว่าจะมีนิยาม
- ตัวเลขเกณฑ์ (delayed, ขาดบางส่วน/ขาดมาก, รับทราบเกินเวลา 30 นาที) มาจาก server ทั้งหมด frontend ไม่ hard-code (API §10 Q14)
