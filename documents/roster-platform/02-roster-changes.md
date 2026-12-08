# Roster · สรุปการเปลี่ยนแปลงทั้งหมด (ปัจจุบัน → ref-2)

**ฉบับ:** v0.1 · 6 Dec 2026 · branch `feat/roster-platform`
**อ้างอิง:** `documents/ref-2/` · แผนงาน `01-analysis-and-plan.md` · API spec `api-spec/`

---

## 1. ภาพรวม

| | ปัจจุบัน (`main`) | เป้าหมาย (ref-2) |
|---|---|---|
| ขอบเขต | ดูข้อมูล: เที่ยวบิน, รายชื่อช่างตามใบอนุญาต, สรุปแบบเครื่อง, หน้า manpower (ข้อมูลจำลอง) | แพลตฟอร์มจัดคน line maintenance ครบวงจร: assign เที่ยวบิน, ตารางเข้างาน, publish, คำขอ, คุณสมบัติ, วางกำลังคน, รายงาน, ตั้งค่ากฎ |
| เมนูใต้ Roster | 5 รายการ | 7 กลุ่ม ~35 รายการ |
| หน้าจอ | 8 หน้า (~5,200 บรรทัด, บางส่วนเป็น mock) | ~60 หน้าจอตามต้นแบบ (86 artboard รวมฉบับเก่า / component) |
| API | 6 endpoint (`/roster/certifying-staff*`, `/roster/mech-staff*`, `/roster/engine-summary`) | 6 กลุ่ม API ใหม่ (ดู `api-spec/`) + ใช้ของเดิมต่อ |
| สิทธิ์ | menuCode 6 ตัว (canView ฯลฯ) | menuCode เพิ่ม + **บทบาท × สถานี** (ใหม่) |
| การแก้ข้อมูล | ไม่มี (อ่านอย่างเดียว) | มีการเขียนจำนวนมาก ทุกการเขียนผ่าน rule engine และ audit |

---

## 2. โครงเมนู: ก่อน → หลัง

### 2.1 ปัจจุบัน
```
Roster (ROSTER · 800)
├─ Flight Roster          /roster/flight-roster            FLIGHT_ROSTER          801
├─ Certifying Staff       /roster/certifying-staff         CERTIFYING_STAFF       802
├─ Mech Staff             /roster/mech-staff               MECH_STAFF             803
├─ Engine Summary         /roster/aircraft-type-summary    AIRCRAFT_TYPE_SUMMARY  804
└─ Manpower               /roster/manpower/planning        MANPOWER_ANALYSIS      805
   ├─ Planning            /roster/manpower/planning
   └─ Scheduling          /roster/manpower/scheduling
```

### 2.2 เป้าหมาย (เสนอ · route และ menuCode รอยืนยัน)
สถานะ: **คง** = ใช้ของเดิม · **ขยาย** = หน้าเดิมเพิ่มฟังก์ชัน · **แทน** = เขียนใหม่ทับหน้าเดิม · **ใหม่**

| กลุ่ม (ต้นแบบ) | เมนู | Route (เสนอ) | menuCode (เสนอ) | หน้าต้นแบบ | สถานะ |
|---|---|---|---|---|---|
| ภาพรวม | Today / Ops Dashboard | `/roster/today` | `ROSTER_TODAY` | 34, 34b | ใหม่ |
| Roster | Flight Roster | `/roster/flight-roster` (`?view=day\|week\|table\|people\|confirm`) | `FLIGHT_ROSTER` | 7b, 6, 6a, 8, 10, 9, 9a, 9b, 12, 12a, 26, 11 | **แทน** |
| Roster | จัดตารางเข้างาน | `/roster/schedule` (`?view=week\|month\|summary`) | `ROSTER_SCHEDULE` | 25a–25f, 20 | ใหม่ (แทน `manpower/scheduling`) |
| Roster | Auto-roster | `/roster/auto-roster` | `ROSTER_AUTO_ROSTER` | 3a | ใหม่ |
| Roster | Draft & Publish | `/roster/publish` | `ROSTER_PUBLISH` | 27 | ใหม่ |
| คำขอ & เหตุการณ์ | กล่องงานรวม + ลา / แลกกะ / Open shift / OT / เหตุการณ์ด่วน | `/roster/requests` (`?type=`) | `ROSTER_REQUESTS` | 28, 28a–28e | ใหม่ |
| บุคลากร & คุณสมบัติ | Certifying Staff | `/roster/certifying-staff` (แท็บ ภาพรวม · AMEL · รายชื่อ · สิทธิ์ลูกค้า) | `CERTIFYING_STAFF` | 13B, 14, 14a, 15 | **ขยาย** |
| บุคลากร & คุณสมบัติ | โปรไฟล์รายคน | `/roster/staff/[staffId]` | (ใช้สิทธิ์ของหน้าที่เปิดมา) | 14b | ใหม่ |
| บุคลากร & คุณสมบัติ | Mech Staff | `/roster/mech-staff` | `MECH_STAFF` | 17B, 18 | **ขยาย** |
| บุคลากร & คุณสมบัติ | ติดตามคุณสมบัติ | `/roster/qualifications` (แท็บ ใกล้หมดอายุ · Recency · แผนอบรม · รอยืนยัน · Registry) | `ROSTER_QUALIFICATIONS` | 35–35c, 4 | ใหม่ |
| บุคลากร & คุณสมบัติ | Engine Summary | `/roster/aircraft-type-summary` | `AIRCRAFT_TYPE_SUMMARY` | (ไม่มีในต้นแบบ) | **คง** · รอตัดสินว่ารวมเข้า 13B หรือไม่ |
| Manpower Planning | สรุป · แนวโน้ม · สถานการณ์ · แผน · สมมติฐาน | `/roster/manpower` (`?tab=`) | `MANPOWER_ANALYSIS` (เดิม) | 21, 21a, 21b, 22, 22B, 23-1…6 | **แทน** (`manpower/planning`) |
| Manpower Planning | นำเข้า Production Plan | `/roster/manpower/production-plan` | `MANPOWER_ANALYSIS` | 21c | ใหม่ |
| รายงาน | Coverage & SLA · OT · OT รายบุคคล · ความเป็นธรรม · ความล้า · คุณสมบัติ | `/roster/reports/[report]` | `ROSTER_REPORTS` | 33, 33a, 33a-2, 33b, 33c, 33d | ใหม่ |
| รายงาน | Audit log | `/roster/reports/audit` | `ROSTER_AUDIT_LOG` (แยก เพราะมีข้อมูลส่วนบุคคล) | 33e | ใหม่ |
| ตั้งค่า | กฎ & น้ำหนัก · กะ · ทีม · Manning · วันหยุด · ค่าตั้งสถานี · ประเทศ · เพิ่มสถานี · สถานะเชื่อมต่อข้อมูล · การแจ้งเตือน · คำศัพท์ | `/roster/settings/[section]` | `ROSTER_SETTINGS` | 30, 24, 24b, 29, 31, 32, 32b, 32c, 16, 36, 37 | ใหม่ |
| ตั้งค่า | บทบาท & สิทธิ์ | `/roster/settings/roles` | `ROSTER_ROLES` (แยก เพราะแก้สิทธิ์คนอื่นได้) | 32d | ใหม่ |
| (นอกเมนูหลัก) | งานของฉัน (ช่าง · มือถือ) | `/roster/my-work` | `ROSTER_MY_WORK` | 5b | ใหม่ |
| — | ค้นหารวม Ctrl K | component ใน header | — | Sidebar | ใหม่ |

**หน้าที่เลิกใช้:** `/roster/manpower/scheduling` (mock · แทนด้วย `/roster/schedule`), `/roster/manpower/planning` (แทนด้วย `/roster/manpower`), `/roster/manpower-analysis` (redirect เดิม) · ทำ redirect ไป route ใหม่เพื่อไม่ให้ลิงก์เก่าเสีย
**ไม่ทำ (ต้นแบบระบุว่าพักไว้หรือถูกแทนแล้ว):** แอปช่าง (5), ฉบับก่อนหน้า 1, 3, 7, 7a, 13, แนวคิดแรก 2, 19

---

## 3. สิทธิ์

### 3.1 สองชั้น
1. **menuCode ของ SAMS (เดิม):** เปิดหน้า / canCreate / canEdit / canDelete / canExport ผ่าน `useMenuPermission`, `PermissionActionGuard`, `route-permissions.ts`
2. **บทบาท × สถานี (ใหม่ · ข้อกำหนด §4):** Planner, หัวหน้าสถานี, หัวหน้ากะ, QA, HR, Training, Commercial, ผู้บริหาร, ช่าง · ◐ = เฉพาะสถานีตัวเอง · frontend อ่านจาก `GET /roster/me` แล้วซ่อนปุ่มตามบทบาทของสถานีที่เลือก · server ตรวจซ้ำทุก request

ต้องเพิ่ม hook ใหม่ เช่น `useRosterAccess(stationCode)` คืน `{ can(action) }` และใช้คู่กับ `useMenuPermission`

### 3.2 สิ่งที่ต้องแก้ตาม checklist สิทธิ์ (ทำในเฟส 0)
- `lib/permission-codes.ts`: เพิ่ม menuCode ใหม่ข้างบน
- `lib/menus.ts`: โครงเมนูใหม่ (กลุ่มย่อย) และ `permCode` ทุกรายการ
- `lib/route-permissions.ts`: route ใหม่ทุก route (เรียง path เฉพาะก่อน prefix · `/roster` ปิดท้าย)
- `documents/Technical/MENUS_DB.json` + SQL: แถวใหม่ตามกติกา sortOrder (กลุ่ม Roster = 800, กลุ่มย่อยใช้หลักสิบ 810–870) · **ไม่เปลี่ยนเลขแถวเดิม 801–805** แต่ย้าย `parentId` ไปอยู่ใต้กลุ่มย่อยใหม่ (รอยืนยัน)
- กลุ่มย่อย (parent) เป็นกลุ่มเท่านั้น ห้ามตรวจ code ของ parent โดยตรง
- `PERMISSION_CHECKLIST.md`: ตาราง §2, §3 ต่อหน้า และ Audit Log

---

### 3.3 สิ่งที่ทำแล้วในขั้น 0 (7 Dec 2026)
- menuCode ของหน้า 11 ตัว + menuCode กลุ่ม 5 ตัว (`ROSTER_OVERVIEW` 810, `ROSTER_OPERATIONS` 820, `ROSTER_STAFF` 840, `ROSTER_REPORTING` 860, `ROSTER_SETUP` 870 · เป็นกลุ่มเท่านั้น ห้ามเช็คตรง) · `ROSTER_REQUESTS` (830) และ `MANPOWER_ANALYSIS` (805) อยู่ใต้ `ROSTER` ตรงๆ
- Flight Roster ใหม่อยู่ที่ `/roster/flights` (ใช้ `FLIGHT_ROSTER`) คู่กับหน้าเดิมจนกว่าจะพร้อมสลับ (ตัดสินแล้ว)
- หน้าโปรไฟล์ `/roster/staff/[id]` เปิดได้ด้วย `CERTIFYING_STAFF` หรือ `MECH_STAFF` หรือ `ROSTER_QUALIFICATIONS` (ตัวเลือก `anyOf` ใหม่ใน route map)
- SQL สำหรับ DB: `sql/01-roster-platform-menus.sql` (อ้างอิง parent ด้วย menuCode) · หลังรันต้องตั้งสิทธิ์ในหน้า Role แล้ว Save
- ⚠️ ลำดับใน sidebar: เพราะไม่เปลี่ยนเลขเดิม 801–805 กลุ่มจะเรียง Roster → Staff → Manpower → Overview → Requests → Reports → Settings (ต้นแบบเรียง Overview ก่อน) · ถ้าต้องการตามต้นแบบ ต้องยอมเปลี่ยนเลขแถวเดิม (ขัดกติกา sortOrder · รอตัดสิน)

## 4. API

| สถานะ | Endpoint | ใช้ที่ |
|---|---|---|
| คง | `GET /roster/certifying-staff-summary`, `GET /roster/mech-staff-summary`, `POST /roster/certifying-staff/amel`, `POST /roster/mech-staff/amel`, `POST /roster/certifying-staff/aircraft-licence` | Certifying / Mech Staff (ขยายเพิ่มตาม `api-spec/04`) |
| คง | `POST /roster/engine-summary` | Engine Summary |
| ใหม่ | ข้อตกลงร่วม + โมเดลข้อมูล | `api-spec/00-conventions-and-data-model.md` |
| ใหม่ | Today, Flight Roster, assign 3 ระดับ, ตารางเวลาจริง | `api-spec/01-ops-and-flight-roster.md` |
| ใหม่ | ตารางเข้างาน, Auto-roster, Draft & Publish | `api-spec/02-scheduling-autoroster-publish.md` |
| ใหม่ | คำขอ & เหตุการณ์, งานของฉัน, การแจ้งเตือน | `api-spec/03-requests-and-my-work.md` |
| ใหม่ / ขยาย | บุคลากร & คุณสมบัติ | `api-spec/04-staff-and-qualifications.md` |
| ใหม่ | Manpower Planning | `api-spec/05-manpower-planning.md` |
| ใหม่ | รายงาน, Audit, ตั้งค่าทั้งหมด, บทบาท, `GET /roster/me` | `api-spec/06-reports-and-settings.md` |

---

## 5. ความสามารถใหม่ที่ใช้ทั้งระบบ

| เรื่อง | รายละเอียด | ผลต่อโค้ด |
|---|---|---|
| ผลตรวจกฎ (CheckResult) | ทุกการเขียนคืนผลตรวจรูปแบบเดียว · PASS / WARN (ต้องมีเหตุผล) / APPROVAL_REQUIRED / BLOCK | component แสดงผลตรวจ + หน้าต่างใส่เหตุผล ใช้ร่วมทุกหน้า |
| เวลา LT / UTC | เก็บ UTC แสดงเวลาท้องถิ่นของสถานี สลับได้ | util แปลงเวลาตาม `Station.timezone` (ต่างจากของเดิมที่ใช้เวลาเครื่องผู้ใช้) |
| ความสดของข้อมูล | ทุกหน้าที่ใช้ข้อมูลระบบอื่นแสดงเวลาซิงก์ · เกิน 24 ชม. สีส้ม | component ป้ายเวลาซิงก์ |
| Audit | ทุกการเขียน + การเปิดดูข้อมูลส่วนบุคคล | server ทำ · frontend ส่งเหตุผล |
| ค้นหารวม | Ctrl K: คน ID ใบอนุญาต เที่ยวบิน ทะเบียน | component ใน header |
| สองภาษา TH / EN | ข้อกำหนด §12 ต้องการสลับภาษาได้ | **ขัดกับกติกาปัจจุบันของโปรเจกต์ (UI เป็นภาษาอังกฤษ)** · รอตัดสิน (ดูแผนงาน §6) |
| PDPA | ผู้ดูทั่วไปเห็นชื่อย่อ · เปิดโปรไฟล์บันทึก audit | server ส่งชื่อตามสิทธิ์ |
| อัปเดตอัตโนมัติ | Today และตารางเวลาจริงอัปเดตทุกนาที | polling ผ่าน React Query (หรือ SSE ถ้า backend รองรับ) |
