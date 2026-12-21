# วิเคราะห์หน้าจอ · 03 คำขอ & เหตุการณ์ และหน้าเว็บ "งานของฉัน"

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 · 6 Dec 2026
**API:** [`../api-spec/03-requests-and-my-work.md`](../api-spec/03-requests-and-my-work.md) (อ้างเลข endpoint เป็น `#n` ตามตารางสรุปในไฟล์นั้น) · ข้อตกลงร่วม [`../api-spec/00-conventions-and-data-model.md`](../api-spec/00-conventions-and-data-model.md)
**ต้นแบบ:** หน้า 28, 28a, 28b, 28c, 28d, 28e, 5b · หน้า 5 (แอปช่าง) **พักไว้** ไม่ทำในเฟสแรก (ใช้ 5b + การแจ้งเตือนอีเมล / ปฏิทิน / LINE แทน)

---

## 0. สถานะปัจจุบันของแอป

- **ยังไม่มีหน้าใดในกลุ่มนี้** ใน repo (`app/[locale]/(protected)/roster/` มีแค่ `flight-roster`, `certifying-staff`, `mech-staff`, `manpower`, `manpower-analysis`, `aircraft-type-summary`)
- ยังไม่มีเมนู "คำขอ & เหตุการณ์" ใน `lib/menus.ts` และยังไม่มี menuCode ใน `MENU` / `MENUS_DB`
- ของที่ใช้ซ้ำได้: `app/[locale]/(protected)/roster/components/RosterUi.tsx` (`RosterHeader`, `StationSelect`, `StatTile`, `Pill`, `LoadingBlock`, `EmptyBlock`, class `th` / `td`) และ `components/ui/*` (shadcn: `tabs`, `badge`, `sheet`, `drawer`, `dialog`, `alert-dialog`, `table`, `textarea`, `select`, `scroll-area`, `skeleton`, `sonner`)
- ข้อความ UI ทั้งหมดเป็นภาษาอังกฤษใน `messages/` (ตามแนวทางของโปรเจกต์) · API ส่งรหัส frontend แปลเอง

### เส้นทางที่เสนอ (สมมติฐาน)
| หน้า | route | menuCode (สมมติฐาน) |
|---|---|---|
| 28 กล่องงานรวม | `/roster/requests` | `ROSTER_REQUESTS` |
| 28a ลา | `/roster/requests/leave` (+ `?leaveRef=` สำหรับลิงก์จาก Human OS) | `ROSTER_REQUEST_LEAVE` |
| 28b แลกกะ | `/roster/requests/swap` | `ROSTER_REQUEST_SWAP` |
| 28c Open shift | `/roster/requests/open-shift` | `ROSTER_REQUEST_OPEN_SHIFT` |
| 28d OT | `/roster/requests/ot` | `ROSTER_REQUEST_OT` |
| 28e เหตุการณ์ด่วน | `/roster/requests/urgent` | `ROSTER_REQUEST_URGENT` |
| 5b งานของฉัน | `/me` (layout มือถือ ไม่มีเมนูซ้าย) | ไม่ใช้ menuCode · ใช้สิทธิ์ "ตัวเอง" (สมมติฐาน · ดูคำถามเปิดใน API §15) |

ทุกหน้าใน 28x ใช้ **component หน้าเดียว** (`RequestsWorkspace`) โดยเปลี่ยนแค่ type ที่กรองและปุ่มสร้างด้านบน · route แยกเพื่อให้เมนูซ้ายและสิทธิ์รายเมนูทำงาน · เพิ่มเมนูแล้วต้องอัปเดต MENU, แถว DB, sidebar, route map, ปุ่ม และ `PERMISSION_CHECKLIST.md`

---

## 1. โครงร่วมของหน้า 28–28e (`RequestsWorkspace`)

```
┌ RosterHeader: "Requests & events · BKK"  คำอธิบาย: everything that changes a published roster ┐
│ [StationSelect BKK ▾]                                        [+ ปุ่มสร้างตาม type]            │
├───────────────────────────────────────────────────────────────────────────────────────────────┤
│ TypeTabs:  All 8 | Leave 2 | Swap 2 | Open shift 1 | OT 2 | Urgent 1                            │
│ QuickFilter chips:  All · Urgent · Pending approval · Rule issue    [☐ Needs my action]  [search]│
├──────────────────────────────┬────────────────────────────────────────────────────────────────┤
│ RequestList (ซ้าย ~40%)       │ RequestDetailPanel (ขวา ~60%)                                   │
│  RequestCard × n              │  DetailHeader (type · ชื่อ · วัน · Pill สถานะ)                   │
│                               │  StageStepper                                                  │
│                               │  KeyValueGrid (ข้อมูลเฉพาะ type)                                │
│                               │  เนื้อหาเฉพาะ type (ตาราง ก่อน/หลัง · ผู้สมัคร · OT จริง ...)     │
│                               │  CheckResultList ("ระบบตรวจ")                                   │
│                               │  LinkedChain ("เรื่องที่เชื่อมกัน")                               │
│                               │  ReasonInput + ActionBar (ปุ่มตาม myActions)                    │
└──────────────────────────────┴────────────────────────────────────────────────────────────────┘
```

| ส่วน | รายละเอียด | ข้อมูล / endpoint |
|---|---|---|
| TypeTabs | แท็บ + ตัวนับ · คลิกเปลี่ยน route (28 ↔ 28a…e) · ตัวนับมาจาก `counters.byType` | `#1` |
| QuickFilter | 4 ชิป + ตัวนับ `counters.byQuick` · สวิตช์ "Needs my action" + badge `counters.needsMyAction` | `#1` |
| RequestCard | บรรทัด 1: ป้าย type (สี), ชื่อเรื่อง (แปลจาก `title.code`), `Pill` สถานะ · บรรทัด 2: วัน/กะ (LT) · บรรทัด 3: ป้ายเตือน (`URGENT` แดง, `ruleIssue` ส้ม, `checkOutcome = PASS` เขียว "Passed all rules") · การ์ดที่เลือกมีขอบ | item ของ `#1` |
| DetailPanel | โหลดเมื่อเลือกการ์ด · URL เก็บ `?id=` เพื่อแชร์ลิงก์ได้ | `#3` |
| StageStepper | ขั้นจาก `steps[]` · DONE / CURRENT / TODO · แสดงเวลา LT ใต้ขั้นที่ DONE | `#3` |
| CheckResultList | แต่ละ `items[]` → ไอคอน ✓ (INFO/PASS) / ! (WARN) / ✕ (BLOCK) + ข้อความที่ frontend สร้างจาก `ruleCode` + `params` + ป้าย `source` | `checkResult` |
| LinkedChain | ลูกโซ่ `A → B → C` แต่ละโหนดคลิกได้ (เปิด id นั้น) | `linked` |
| ReasonInput | dropdown หมวดเหตุผล + textarea · แสดงเมื่อ action ต้องมีเหตุผล | `GET /roster/lookups/reason-codes?context=…` |
| ActionBar | ปุ่มแสดง**เฉพาะ**ที่อยู่ใน `myActions` · ปุ่มยืนยันหลักเรียก dryRun ก่อนเสมอ แล้วเปิด `ConfirmCheckDialog` | ตาม type |

**รีเฟรช:** list และ counter poll ทุก 60 วินาที (เหตุด่วนที่เปิดอยู่: ทุก 15 วินาที · สมมติฐาน) · หลัง action สำเร็จ invalidate list + counters + detail

**มือถือ / จอแคบ (< 1024px):** list เต็มจอ · แตะการ์ดเปิด detail เป็น `Sheet` จากขวา (เต็มจอบนมือถือ) · ActionBar ติดขอบล่าง

---

## 2. หน้า 28 · กล่องงานรวม

**จุดประสงค์:** ทุกเรื่องที่ทำให้ตารางที่ publish แล้วต้องเปลี่ยน ในที่เดียว เรียงด่วนก่อน
**ผู้ใช้:** Planner (ทุกสถานี) · หัวหน้าสถานี / หัวหน้ากะ (สถานีตัวเอง) · HR (ดู) · QA (ดูเหตุด่วน)

| องค์ประกอบ | พฤติกรรม |
|---|---|
| ปุ่ม "+ Log event" | เปิด `UrgentEventCreateDialog` (§7) · แสดงเมื่อมีสิทธิ์สร้างเหตุด่วน |
| รายการ | ทุก type · เรียง `priority desc, dueAt asc` · OT จริงจากระบบลงเวลาแสดงเป็นการ์ดกลุ่มเดียว "Actual OT to confirm · 3" (สมมติฐาน: frontend รวมเองจาก `origin = SYSTEM_ATTENDANCE`) |
| detail | ใช้ panel ของ type นั้น (§3–§8) |

**State:** loading = skeleton การ์ด 5 ใบ · empty = `EmptyBlock` "No open requests or events" · error = แถบแดง + ปุ่ม Retry · ไม่มีสิทธิ์สถานี = ซ่อนใน `StationSelect`

---

## 3. หน้า 28a · ลา (อ่านอย่างเดียว · ผลกระทบต่อตาราง)

**จุดประสงค์:** ลายื่นและอนุมัติใน Human OS · หน้านี้แสดง**ผลกระทบ**ต่อตาราง ให้ Planner / หัวหน้า เตรียมการ และให้ผู้อนุมัติลาใน Human OS กดลิงก์มาดูก่อนอนุมัติ
**ผู้ใช้:** Planner · หัวหน้าสถานี · หัวหน้ากะ · HR · ผู้อนุมัติลาใน Human OS (เปิดผ่านลิงก์ `?leaveRef=`)

| ส่วน | รายละเอียด | ข้อมูล |
|---|---|---|
| ปุ่มบน | "Open Human OS ↗" (ลิงก์ออก ไม่มีปุ่มสร้างลา) | `humanOsUrl` จาก lookups |
| ป้ายที่มา | `SourceBadge`: "Human OS · synced 06:00" · เกิน 24 ชม. เป็นสีส้ม | `leave.syncedAt` |
| Stepper | Submitted in Human OS → Impact checked → Pending approval in Human OS → In roster | `steps` |
| KeyValueGrid | Type · Days · Leave balance (HR) `12 → 9` · Submitted · Affected shifts `D 8 · N 9 · N 10` · Blackout period (match / no match) · Approver (in Human OS) | `#7` `leave`, `affectedShifts` |
| CoverageTable | คอลัมน์: Date · Shift · Before · After approval · Required · แถวที่ `after < required` พื้นแดงอ่อน · หัวตารางบอกกลุ่ม "B1 A320 · Team D" | `#7` `coverage` |
| CRS remaining | แถวเล็กใต้ตาราง: "CRS remaining N 9 Jan: B1 0 · B2 1 · 6 flights need CRS" | `crsRemaining` |
| CheckResultList | ✓ balance · ✓ blackout · ! ลาพร้อมกัน · ✓ จะสร้าง open shift อัตโนมัติ (จาก `plannedFollowUps`) | `checkResult`, `plannedFollowUps` |
| LinkedChain | Leave → Open shift N 9 Jan → (if no taker) OT / call-in | `linked` |
| ActionBar | "Open in Human OS ↗" · "Send impact to approver" (`#8` · เปิด dialog ใส่หมายเหตุ) · ลาป่วยวันนี้ (`priority URGENT`): ปุ่ม "Open urgent event" → §7 พร้อม prefill | `#8`, `#24` |

**กรณีเปิดจากลิงก์ Human OS (`?leaveRef=`):** แสดงเฉพาะ detail panel เต็มจอ (ไม่มี list) · ถ้าผู้ใช้ไม่มีสิทธิ์ → หน้า 403 "You are not the approver for this leave" · ถ้ายังไม่ซิงก์ → เรียก `#7?refresh=true` อัตโนมัติ 1 ครั้ง
**State พิเศษ:** Human OS ใช้ไม่ได้ (`503 UPSTREAM_UNAVAILABLE`) → แสดงข้อมูลล่าสุดที่มีพร้อมแถบส้ม "Human OS unavailable · showing data synced at …" · `balance = null` → แสดง "—" พร้อม tooltip · ลาถูกยกเลิกใน Human OS → Pill เทา "Cancelled in Human OS" และซ่อนปุ่ม
**สิทธิ์:** ไม่มีปุ่มอนุมัติ/แก้ในหน้านี้สำหรับทุกบทบาท · ปุ่ม "Send impact" เฉพาะ PL / SM / DE

---

## 4. หน้า 28b · แลกกะ

**จุดประสงค์:** ตรวจและอนุมัติคำขอแลกกะ · ดูว่าระบบจะอนุมัติอัตโนมัติได้หรือไม่
**ผู้ใช้:** หัวหน้าสถานี / หัวหน้ากะ (อนุมัติ) · Planner (ดู · สร้างแทน = สมมติฐานรอยืนยัน) · HR (ดู)

| ส่วน | รายละเอียด | ข้อมูล |
|---|---|---|
| ปุ่มบน | "+ Create swap" → `SwapCreateDialog` (เลือกคน A + วัน, ระบบแสดงคู่ที่แลกได้จาก `#10`, เลือกคน B → dryRun `#11` → ยืนยัน) | `#10`, `#11` |
| หัว detail | "Somchai R. (D 22 Dec) ↔ Chaiwat P. (D 24 Dec)" · ป้าย origin "Submitted from My Work" | `payload.requester/counterparty` |
| Stepper | Submitted → Counterparty accepted → Checked → Pending approval → In roster | `steps` |
| KeyValueGrid | Requester (ตำแหน่ง ทีม) · Counterparty · Accepted at · Reason · Auto-approve: Yes/No (เหตุผลถ้า No) · Approver role | `payload`, `autoApproveEligible`, `approverRole` |
| BeforeAfterGrid | ตารางคน × วัน 2 แถวต่อคน (ก่อน / หลัง) · ช่องที่เปลี่ยนไฮไลต์ · ใช้ `ShiftChip` สีตามประเภทกะ | `beforeAfter` |
| CheckResultList | รวม OJT ที่ย้ายตาม mentor (`linkedMoves`) เป็นรายการ INFO | `checkResult`, `linkedMoves` |
| ActionBar | "Reject" (ต้องมีเหตุผล → `#5`) · "Approve" (dryRun `#4` → `ConfirmCheckDialog` → `#4`) | `myActions` |

**สิทธิ์:** ปุ่ม Approve/Reject ซ่อนถ้าผู้ใช้เป็นผู้ขอหรือคู่แลก (server ตอบ `SELF_APPROVAL_NOT_ALLOWED` ด้วย) · Planner เห็นแต่ไม่มีปุ่มอนุมัติ
**State:** stage `AWAITING_COUNTERPARTY` → ปุ่มอนุมัติ disabled พร้อมข้อความ "Waiting for counterparty" · `AUTO_APPROVED` → แถบเขียว "Auto-approved by system (all rules passed)" ไม่มีปุ่ม · `ruleIssue` → แถบส้มด้านบนชี้ไปข้อที่ติด · `EXPIRED` → Pill เทา · `409 VERSION_CONFLICT` → toast "This request changed. Reloaded." แล้วโหลด detail ใหม่

---

## 5. หน้า 28c · Open shift

**จุดประสงค์:** หาคนรับกะว่าง (ส่วนใหญ่มาจากลาที่อนุมัติหลัง publish) โดยเรียงตามความเป็นธรรม
**ผู้ใช้:** Planner · หัวหน้าสถานี · หัวหน้ากะ

| ส่วน | รายละเอียด | ข้อมูล |
|---|---|---|
| ปุ่มบน | "+ Create open shift" → dialog: date, shift, role + aircraft type, slots, close at, selection mode, "send now" → dryRun → `#15` | `#15` |
| หัว detail | "Shift N · Fri 9 Jan 2027 · B1 A320 · BKK" | `payload` |
| Stepper | Created from leave → Sent to matching staff → Selecting → In roster | `steps` |
| KeyValueGrid | Source (ลิงก์ไปลา) · Sent to "6 qualified with enough rest" · Closes at · Selection method · If nobody takes it: "Suggest OT / call-in" · Interested: 2 | `payload` |
| CandidateTable | คอลัมน์: Name · team · Night shifts this month · OT this month (ชม.) · Rest before shift (ชม.) · Status (Interested / No response / Declined / At HKT) · ผลตรวจ (ไอคอน) · แถว `recommended` มีป้าย "Recommended" · แถว `availability ≠ AVAILABLE` จางลง · คลิกแถวขยาย CheckResult ของคนนั้น · สวิตช์ "Show ineligible" | `#16` |
| CheckResultList | สรุประดับรายการ | `#16` |
| ActionBar | "Send reminder" (`#17` mode REMIND) · "Select <name>" (ปุ่มตามแถวที่เลือก · dryRun `#19` → ยืนยัน) · เมนู ⋯: "Close" (`#20` + fallback) | `myActions` |

**State:** ไม่มีใครสนใจ → ข้อความ "No one has responded yet" + ปุ่ม reminder · เลยเวลาปิดรับ → Pill "Expired" + ปุ่ม "Create OT" / "Open urgent event" (`#27` หรือ `#20` fallback) · เลือกคนที่ไม่ใช่อันดับ 1 → บังคับเหตุผล · `FILLED` → แถบเขียว "Filled by Chaiwat P." · candidate list error → แสดงรายละเอียดอื่นได้ ตารางแสดง error + retry

---

## 6. หน้า 28d · OT

**จุดประสงค์:** อนุมัติ OT ที่วางแผน และยืนยัน OT จริงจากระบบลงเวลา ก่อนส่ง HR
**ผู้ใช้:** หัวหน้าสถานี (อนุมัติ) · Planner (สร้าง / ดู) · HR (ดู · ส่งซ้ำ)

| ส่วน | รายละเอียด | ข้อมูล |
|---|---|---|
| ปุ่มบน | "+ Request OT" → `OtCreateDialog`: person (ค้นหา), kind (extend shift / call in off-duty), start–end (LT), cause (เที่ยวบิน + ข้อความ) · ผลตรวจแบบสดเมื่อเปลี่ยนค่า (debounce 500 ms → dryRun `#21`) | `#21` |
| หัว detail (planned) | "Piyapong M. · Extend 4 h · Fri 22 Jan 19:00–23:00" · ป้าย "Planned" / "Unplanned" · origin "From auto-roster" | `payload` |
| Stepper | Created → Checked → Pending approval → Sent to HR | `steps` |
| OtMetrics | การ์ดเล็ก 4 ใบ (`StatTile`): OT this month `6 → 10 h` · OT in 7 days (net over 48) `4 / 36 h` (แถบ progress · ≥ 80% ส้ม) · Next shift `Sun 24 Jan 07:00` · Rest before next `32 h` | `payload.metrics` |
| ActualOtTable (การ์ดกลุ่ม) | คอลัมน์: Name · date · Planned · Actual · Recorded reason (แก้ได้ในแถว: dropdown + text) · Decision (Confirm / Not OT) · แถวไม่มีเหตุผลเป็นสีส้ม | search `type OT, origin SYSTEM_ATTENDANCE` + `#22` |
| CheckResultList | ✓ 36 ชม. · ✓ พัก · ! OT จริงไม่มีเหตุผล | `checkResult` |
| ExportStatus | ป้าย Not ready / Queued / Sent / Failed + ปุ่ม "Resend to Human OS" เมื่อ Failed | `exportStatus`, `#23` |
| ActionBar | "Reject" · "Confirm 3 actual OT" (`#22` · ปุ่ม disabled จนทุกแถวมีเหตุผล) · "Approve OT" (dryRun `#4` → `#4`) | `myActions` |

**State:** `#22` partial success → แถวที่ล้มเหลวขึ้นข้อความในแถว ที่เหลือหายจากตาราง · ขยายกะเกิน 12 ชม. → แถบ "Senior Manager approval required" และปุ่มของ SM เปลี่ยนเป็น "Approve (step 1 of 2)" · ไม่แสดงจำนวนเงินทุกที่

---

## 7. หน้า 28e · เหตุการณ์ด่วน (AOG / call-out)

**จุดประสงค์:** หาคนด่วนจาก 4 แหล่งตามลำดับ (ในกะ → ยืดกะ → คนที่หยุด → สถานีใกล้เคียง · ไม่มีเวรสแตนบาย) เรียก ติดตามการรับทราบและการมาถึง แล้วจัดการผลต่อกะถัดไป
**ผู้ใช้:** หัวหน้ากะ / duty engineer (หลัก) · หัวหน้าสถานี · Planner · QA (ดู)

| ส่วน | รายละเอียด | ข้อมูล |
|---|---|---|
| ปุ่มบน | "+ Open AOG / call-out" → `UrgentEventCreateDialog`: kind, flight (ค้นหาเที่ยววันนี้ / ทะเบียน), bay, defect, needs (role + type + count, เติมจาก manning ของเที่ยว), response target · → `#24` แล้วเปิด detail ทันที | `#24` |
| หัว detail | "AOG HS-XXG (A320 · TGW) · bleed fault · bay 108" · Pill "In progress" · นาฬิกานับเวลาตั้งแต่เปิดเหตุเทียบ target "within 45 min" | `payload` |
| Stepper | Opened 02:10 → Selecting → Called 02:18 → Arrived → Closed | `steps` |
| KeyValueGrid | Needs · Sources · Response target · Called person · ETA (นาที) · Next-shift impact (แดงถ้าพักไม่พอ) | `payload.callees` |
| CandidateTiers | ตารางเรียง 4 แหล่ง: # · Name · Source (ป้ายสีต่อ tier) · Rest so far · Status · ผลตรวจ · หัวแต่ละ tier บอกผลค้นหา ("No B1 A320 in shift N, no shift ending soon to extend") · แถว tier 4 แสดงเป็น "HKT · B1 A320 · 1 person" | `#16` |
| CalleeTracker | การ์ดต่อคนที่ถูกเรียก: Called → Acknowledged → En route → Arrived · **นับถอยหลัง 10 นาที**สู่การโทร · เมื่อครบ: การ์ดแดง "No acknowledgement · call by phone" + ปุ่ม "Phoned" (`#26 PHONE_CALLED`) · ปุ่ม "Copy LINE message" (`#43`) + "Mark as notified" (`#44`) | `callees`, `#26`, `#43`, `#44` |
| Suggestions | การ์ด "! Suggest Pongsak W. takes shift D 17 Dec instead · waiting for shift lead" + ปุ่ม "Apply suggestion" (dryRun `#27` → ยืนยัน) | `suggestions` |
| LinkedChain | AOG → reassign 1 in shift + call in 1 off-duty → adjust shift D 17 Dec | `linked` |
| ActionBar | "Call" (เลือกแถวแล้วกด · dryRun `#25` → ConfirmCheckDialog · ข้าม tier ต้องเหตุผล) · "Record arrival" (`#26 ARRIVED`) · "Apply shift D suggestion" (`#27`) · "Close event" (`#20`) | `myActions` |

**State:** poll 15 วินาทีขณะเปิดอยู่ · คนที่ถูกเรียกปฏิเสธ → ไฮไลต์คนถัดไปที่ระบบเสนอ (`nextCandidate`) · DE นอกช่วง 24 ชม. → ปุ่มซ่อน + ข้อความ "Outside your duty window — send a schedule change request" (ลิงก์สร้าง `#28`) · ปิดเหตุไม่ได้ถ้ายังมีคนสถานะ Called → dialog บังคับเลือก Released/Arrived ก่อน
**คำขอแก้ตาราง (`#28`):** ไม่มีหน้าแยกในต้นแบบ (สมมติฐาน) · สร้างจาก dialog ในหน้านี้หรือหน้าจัดตาราง · แสดงในกล่องงานรวม type `SCHEDULE_CHANGE` และในหน้า 27 · detail ใช้ BeforeAfterGrid แบบเดียวกับ 28b

---

## 8. หน้า 5b · งานของฉัน (มือถือ)

**จุดประสงค์:** หน้าเว็บสำหรับช่าง แทนแอปช่างในเฟสแรก · ไม่ต้องติดตั้ง เข้าด้วยบัญชีบริษัท · เปิดจากลิงก์ในอีเมลหรือ LINE
**ผู้ใช้:** ช่าง CS / Mech (เห็นเฉพาะของตัวเอง) · ทุกคนที่มี `staffId` ใช้ได้ (สมมติฐาน)

### 8.1 Layout (mobile-first · กว้างสูงสุด 480px กลางจอบน desktop)
```
┌ TopBar: "My work · Somchai R."                         [TH | EN] ┐
│ Tue 17 Nov · Shift D 07:00–19:00 · Team A · BKK                    │
├ PendingAckSection (แสดงเมื่อมี) ──────────────────────────────────┤
│ ⚠ Changed · awaiting acknowledgement                               │
│   5J931/932 CS changed to you · 13:10–14:20 · A320                  │
│   Changed by shift lead 12:22 · Reason: delay caused overlap        │
│                                               [Acknowledge]         │
│ # Jan 2027 roster published · acknowledge by 23 Dec               │
│                          [Report problem]   [Acknowledge]           │
├ TodayFlights · 4 ──────────────────────────────────────────────────┤
│ 08:10  AI2337/2338 · A320 CS · bay 105          [Completed]         │
│ 12:01  PR730/731 · A320 CS · dep 13:20          [On ground]         │
│ 13:10  5J931/932 · A320 CS · changed to you     [Next]              │
│ 16:10  AI2350/2351 · A320 CS · bay 112          [Planned]           │
├ Next7Days (แถบเลื่อนแนวนอน 7 ช่อง) ────────────────────────────────┤
│ Wed18 D | Thu19 N | Fri20 N | Sat21 Off | Sun22 Off | Mon23 Trg? | Tue24 S │
│ S = 07:30–10:30 + 15:30–21:00 (net 7.5 h) · Trg? = booked, awaiting Training │
├ WeekTotals ────────────────────────────────────────────────────────┤
│ This week: 48 h total · 44 h net · OT 7 days 0 / 36                 │
├ ActionGrid (2×2 ปุ่มใหญ่) ─────────────────────────────────────────┤
│ [Request swap]  [Open shifts · 2]  [Request leave ↗ Human OS]  [Add to calendar] │
└ Footer: "Open from email or LINE links · no app needed" ───────────┘
```

### 8.2 ข้อมูลและ action
| ส่วน | ข้อมูล | Action → endpoint |
|---|---|---|
| ทั้งหน้า | `#29 GET /roster/me/work` (ครั้งเดียว) | pull-to-refresh / ปุ่ม refresh → `#29` |
| PendingAck: การเปลี่ยนคน | `pendingAcks[kind=ASSIGNMENT_CHANGE]` | Acknowledge → `#37` |
| PendingAck: เรียกด่วน | `pendingAcks` + notification template CALLOUT (การ์ดแดงด้านบนสุด) | Acknowledge → `#37 ACK` · Can't come → `#37 DECLINE` + เหตุผล |
| PendingAck: ตาราง | `pendingAcks[kind=ROSTER_VERSION]` | Acknowledge → `#32` · Report problem → `ProblemSheet` → `#33` |
| TodayFlights | `flightsToday` · เวลา LT ของสถานี · Pill ตาม `opsStatus` · `changeTag` เป็นป้ายสีส้ม | แตะแถว → รายละเอียดเที่ยว (bottom sheet · ทีมงานใช้ `shortName`) |
| Next7Days | `next7Days` · `ShiftChip` · อบรมรอยืนยันมี "?" | แตะวัน → ตารางเดือน (`#31`) |
| WeekTotals | `week` (นาที → ชม. ทศนิยม 1) | — |
| Request swap | — | `SwapSheet`: เลือกวันของฉัน → `#10` รายชื่อคู่ที่ผ่านกฎ → เลือก → dryRun `#11` → ยืนยัน `#11` |
| Open shifts | `counts.openShiftsAvailable` | `OpenShiftSheet`: `#34` รายการ → Interested / Take it (`#18`) |
| Request leave ↗ | `links.humanOsLeaveUrl` | เปิดแท็บใหม่ (Human OS) |
| Add to calendar | — | `CalendarSheet`: `#38` แสดง URL + ปุ่ม "Add to iPhone / Google Calendar" (`webcal://` และลิงก์ Google `cid=`) · "Reset link" → `#39` (ยืนยันก่อน) |
| TH / EN | `me.language` | `#41` แล้วเปลี่ยน locale ของ next-intl ทันที |
| คำขอของฉัน / แจ้งเตือน | `counts.myOpenRequests`, `counts.unreadNotifications` | ไอคอนกระดิ่งบน TopBar → `NotificationsSheet` (`#35`, อ่าน `#36`) · รายการคำขอของฉัน `#1 scope MINE` · ตอบคำขอแลกกะที่คนอื่นส่งมา `#12` |

### 8.3 State
- **loading:** skeleton ตามโครงหน้า (TopBar จริง + บล็อกเทา) · **ไม่ใช้ spinner เต็มจอ**
- **ไม่มีกะวันนี้:** TopBar "Off today" · TodayFlights ซ่อน แสดงกะถัดไปแทน
- **ไม่มีเที่ยว:** "No flights assigned today" · **FORECAST** (สมมติฐาน) แสดงป้าย "Preliminary"
- **รับทราบแล้ว:** การ์ดหายด้วย animation + toast "Acknowledged" · กดซ้ำ (idempotent) ไม่ error
- **เวอร์ชันใหม่ระหว่างกดรับทราบ** (`409 VERSION_CONFLICT`): ข้อความ "A newer roster version was published" แล้วโหลดใหม่
- **open shift มีคนรับแล้ว** (`409 OPEN_SHIFT_ALREADY_FILLED`): การ์ดเปลี่ยนเป็น "Already taken" สีเทา แล้วหายเมื่อรีเฟรช
- **หมดเวลา** (`409 REQUEST_EXPIRED`): "This offer has closed"
- **ติดกฎ** (`422 RULE_BLOCKED`): แสดงรายการข้อที่ติดแบบภาษาง่าย ไม่มีปุ่ม override (ช่าง override ไม่ได้)
- **ออฟไลน์ / เน็ตช้า:** แสดงข้อมูลล่าสุดที่โหลดไว้พร้อมแถบ "Offline · last updated 12:20" · ปุ่ม action disabled (สมมติฐาน: ไม่ทำ offline queue)
- **ข้อมูล Human OS เก่า > 24 ชม.:** แถบส้มเล็กใต้ TopBar
- **session หมดอายุ:** redirect SSO แล้วกลับมาที่ URL เดิม (รวม query เช่น `?ack=5501` จากลิงก์ LINE)

### 8.4 หมายเหตุมือถือ
- touch target ≥ 44px · ปุ่มหลักเต็มความกว้างในการ์ด · ตัวอักษรขั้นต่ำ 14px
- ใช้ `Sheet side="bottom"` (หรือ `Drawer`) สำหรับทุก flow ย่อย ไม่ใช้ dialog กลางจอ
- ลิงก์จากการแจ้งเตือนรูปแบบ `/me?ack=<notificationId>` เลื่อนไปและไฮไลต์การ์ดนั้น · `/me?openShift=<requestId>` เปิด OpenShiftSheet
- ไม่ใช้ layout หลักของ SAMS (ไม่มี sidebar / header ใหญ่) · ใช้ route group แยก เช่น `app/[locale]/(me)/me` (สมมติฐาน)
- ปีตามภาษา: TH = พ.ศ. · EN = ค.ศ.
- หน้า 5 (แอปช่าง) พักไว้ · ปุ่ม "แจ้งวันว่าง" และ "คุณสมบัติ" ของแอปช่างไม่อยู่ใน 5b เฟสแรก

---

## 9. Component ที่ใช้ร่วม (เสนอสร้างใน `app/[locale]/(protected)/roster/requests/components/` หรือ `roster/components/`)

| Component | ใช้ที่ | หน้าที่ |
|---|---|---|
| `RequestsWorkspace` | 28–28e | โครง list + detail, รับ `type` |
| `RequestTypeTabs` / `QuickFilterChips` | 28–28e | แท็บ + ตัวนับ |
| `RequestCard` | 28–28e, 5b (คำขอของฉัน) | การ์ดในรายการ |
| `StageStepper` | 28a–e | ขั้นตอนจาก `steps` (แนวนอน · มือถือแนวตั้ง) |
| `CheckResultList` | ทุกหน้า + ใช้ร่วมกับ Flight Roster (01) และจัดตาราง (02) | แปล `ruleCode` + `params` เป็นข้อความ · ไอคอนตาม severity · แสดง `source` · ควรเป็น component กลางของ roster |
| `ConfirmCheckDialog` | ทุก action ที่มี dryRun | แสดงผล dryRun · ช่องเหตุผลต่อข้อ WARN (`overrideReasons`) · ปุ่มยืนยัน disabled ถ้า BLOCK |
| `ReasonPicker` | ทุก action ที่ต้องมีเหตุผล | หมวดเหตุผลจาก lookups + ข้อความ |
| `LinkedChain` | 28a–e | ลูกโซ่เรื่องที่เชื่อมกัน |
| `BeforeAfterGrid` | 28b, SCHEDULE_CHANGE | ตารางคน × วัน ก่อน / หลัง |
| `ShiftChip` | 28b, 5b, 02 | รหัสกะ + สีตามประเภท (DAY / NIGHT / OFF / LEAVE / TRAINING / SPLIT) |
| `CandidateTable` | 28c, 28e (แบบ tier) | รายชื่อผู้รับ + ผลตรวจขยายได้ |
| `SourceBadge` | 28a, 5b | ที่มาข้อมูล + เวลาซิงก์ (ส้มเมื่อ > 24 ชม.) |
| `ManualNotifyActions` | 28e, 9a/9b (01) | คัดลอกข้อความ LINE (`#43`) + บันทึกว่าแจ้งแล้ว (`#44`) |
| `AckCountdown` | 28e, Ops (01) | นับถอยหลัง 10 / 30 นาที เปลี่ยนสีเมื่อเกิน |
| hooks | ทุกหน้า | `useRequestSearch`, `useRequestDetail`, `useRequestAction(id, action)` (จัดการ dryRun → confirm → invalidate), `useMyWork` |

**การจัดการ error กลาง:** map `errorCode` → ข้อความภาษาอังกฤษใน `messages/` · `RULE_BLOCKED` / `OVERRIDE_REASON_REQUIRED` เปิด `ConfirmCheckDialog` ด้วย CheckResult จาก response · `VERSION_CONFLICT` โหลดใหม่ + toast · `SELF_APPROVAL_NOT_ALLOWED` toast "You cannot approve your own request" · `UPSTREAM_UNAVAILABLE` แถบส้มไม่บล็อกหน้า

---

## 10. สิทธิ์บนหน้าจอ (สรุป)

| การทำงาน | Planner | หัวหน้าสถานี | หัวหน้ากะ | QA | HR | ช่าง (5b) |
|---|---|---|---|---|---|---|
| เห็นกล่องงานรวม | ✓ | ◐ | ◐ | เหตุด่วนเท่านั้น | ดู | ของตัวเอง |
| ลา: ดูผลกระทบ · ส่งให้ผู้อนุมัติ | ดู · ส่ง | ◐ | ◐ | — | ดู | ลิงก์ไป Human OS |
| แลกกะ: สร้าง | สมมติฐาน ★ | สมมติฐาน ★ | — | — | — | ✓ (ตัวเอง) |
| แลกกะ: อนุมัติ | — | ◐ | ◐ | — | — | — |
| Open shift: สร้าง · ส่ง · เลือก · ปิด | ✓ | ◐ | ◐ | — | — | สนใจ / รับ |
| OT: สร้าง | ✓ | ◐ | ◐ | — | — | — |
| OT: อนุมัติ · ยืนยัน OT จริง | — | ◐ | — | — | ดู / ส่งซ้ำ | เห็นของตัวเอง |
| เหตุด่วน: เปิด · เรียก · ปิด | ✓ | ◐ | ◐ (เวรตัวเอง + 24 ชม.) | ดู | — | รับทราบ / ปฏิเสธ |
| คำขอแก้ตาราง: ส่ง | — | — | ◐ | — | — | — |
| คำขอแก้ตาราง: อนุมัติ | ✓ | ◐ | — | — | — | — |

ปุ่มที่ไม่มีสิทธิ์**ไม่แสดง** (ไม่ใช่ disabled) · ใช้ `myActions` จาก API เป็นหลัก + สิทธิ์เมนู SAMS (canView / canCreate / canEdit) เป็นชั้นนอก · server ตรวจซ้ำทุกครั้ง

---

## 11. สมมติฐานและเรื่องที่ต้องยืนยัน (ด้านหน้าจอ)

- สมมติฐาน: route และ menuCode ตาม §0 · 28–28e ใช้ component เดียว
- สมมติฐาน: OT จริงแสดงเป็นการ์ดกลุ่มเดียวในกล่องงาน (frontend รวม)
- สมมติฐาน: หน้า 5b ใช้ route group แยกไม่มี sidebar และไม่ต้องมีเมนูสิทธิ์ SAMS
- สมมติฐาน: ไม่มีหน้าแยกสำหรับคำขอแก้ตาราง (ใช้ dialog + กล่องงานรวม)
- สมมติฐาน: poll 60 วินาที (เหตุด่วน 15 วินาที) จนกว่าจะมี push / websocket
- สมมติฐาน: 5b ไม่รองรับ offline queue
- ★ ดูคำถามเปิดทั้งหมดใน API §15 (สิทธิ์สร้างแลกกะของ Planner, วิธีเลือก open shift, ICS vs invite, LINE OA)
