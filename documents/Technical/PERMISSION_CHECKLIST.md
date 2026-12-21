# Permission Validation Checklist (Frontend)

> **กติกา:** อัปเดตไฟล์นี้ทุกครั้งที่ (1) มีการตรวจสอบ permission ของเมนู/ปุ่ม หรือ (2) มีเมนู / หน้า / ปุ่ม action ใหม่ระหว่างพัฒนา — เพิ่ม/แก้แถวในตาราง และบันทึกใน [Audit Log](#audit-log) ท้ายไฟล์
>
> สถานะปัจจุบัน: **Phase 0–3 ทำในโค้ดเสร็จแล้ว (2026-11-11) · เหลือ Phase 4 (ยืนยันกับ backend + ทดสอบด้วย role จริง)**

## 1. กลไก permission

| ชั้น | ไฟล์ | ทำอะไร |
|---|---|---|
| Code กลาง | [lib/permission-codes.ts](../../lib/permission-codes.ts) | `MENU.*` = menuCode ทุกตัว · `MENU_REF.*` = code + fallback |
| Logic กลาง (pure, มี test) | [lib/permission-utils.ts](../../lib/permission-utils.ts), [lib/permission-utils.test.ts](../../lib/permission-utils.test.ts) | `normalizeMenuCode`, `buildPermissionIndex`, `resolvePermission`, `hasPermission` |
| โหลดสิทธิ์ | [hooks/use-permission-hydration.ts](../../hooks/use-permission-hydration.ts), [PermissionGuard.tsx](../../components/partials/auth/PermissionGuard.tsx) | ดึงสิทธิ์จาก `getMenuPermissions(roleId)` ลง Redux |
| เมนู sidebar | [lib/menus.ts](../../lib/menus.ts) (`permCode`) + [hooks/use-filtered-menu-list.ts](../../hooks/use-filtered-menu-list.ts) | ซ่อนเมนูที่ไม่มี `canView` · **เมนูกลุ่มไม่มี `permCode`** — แสดงเมื่อมีลูกอย่างน้อย 1 ตัวที่ดูได้ |
| หน้า Role | [lib/permission-tree.ts](../../lib/permission-tree.ts) (`recalcParents`, มี test) | คำนวณสิทธิ์แถวกลุ่มจากลูก แบบล่างขึ้นบน (รองรับกลุ่ม 3 ชั้น) |
| Route | [lib/route-permissions.ts](../../lib/route-permissions.ts) + [RoutePermissionGuard.tsx](../../components/partials/auth/RoutePermissionGuard.tsx) | menuCode + `action` ต่อ route (default `canView`) · **route ที่ไม่อยู่ใน map = เปิดให้ทุกคนที่ login** |
| ปุ่ม/action | [PermissionActionGuard.tsx](../../components/partials/auth/PermissionActionGuard.tsx), [hooks/use-menu-permission.ts](../../hooks/use-menu-permission.ts) | `useMenuPermission(MENU.X)` → `{canView, canCreate, canEdit, canDelete, canExport}` · ไม่พบ code = `false` |

**กติกา fallback (`MENU_REF`)** — code แรกในลิสต์ที่ **มีอยู่ใน DB** เป็นตัวตัดสิน (ไม่ใช่ "อันไหนก็ได้"). ใช้กับหน้าที่ code ของตัวเองอาจยังไม่ได้ลงทะเบียนใน DB:

| Ref | ลำดับ code | ใช้ที่ |
|---|---|---|
| _(ว่าง — ทุก code มีใน DB แล้ว ตั้งแต่ 2026-11-11)_ | | |

**Mapping มาตรฐาน**
- Add / New / Import / Create version / Upload ใหม่ → `canCreate`
- Edit / Save / Toggle active / Approve / Reject / Assign / Send email / Submit score / Enroll / Remove ผู้เข้าอบรม → `canEdit`
- Delete → `canDelete`
- Export / Download / Print / PDF → `canExport` · Download template (ใช้คู่กับ Import) → `canCreate` หรือ `canExport`

**สัญลักษณ์:** ✅ ทำแล้ว · 🟡 บางส่วน · ❌ ยังไม่ได้ทำ · ⚪ ไม่มี action ที่ต้องกัน (ดูอย่างเดียว / stub / state ในเครื่อง) · ❓ ต้องยืนยันกับ backend

---

## 2. สรุปภาพรวมรายเมนู

| เมนู | Permission ref | Route guard | ปุ่ม action | สถานะรวม |
|---|---|---|---|---|
| Flight List | `MENU.FLIGHT_LIST` (DB: `Flight_List`) | ✅ | ✅ | ✅ |
| Flight Timeline (fullscreen) | `MENU.FLIGHT_TIMELINE` | ✅ | ✅ | ✅ |
| THF Create (`/flight/thf/create`) | `MENU.THF` (แยกสิทธิ์จาก Flight List, ไม่มี fallback) | ✅ canCreate/canEdit | ✅ (ทั้งหน้า) | ✅ |
| Contract | `MENU.CONTRACT` | ✅ | ✅ | ✅ |
| Invoice | `MENU.INVOICE` | ✅ | ✅ | ✅ |
| Report | `MENU.REPORT` | ✅ | ✅ | ✅ |
| PP · Dashboard | `MENU.PRODUCTION_DASHBOARD` | ✅ | ✅ | ✅ |
| PP · Production Plan | `MENU.PRODUCTION_PLAN` | ✅ | ✅ | ✅ |
| PP · Revenue Plan | `MENU.REVENUE_PLAN` | ✅ | ✅ | ✅ |
| PP · Customer Service Type | `MENU.CUSTOMER_SERVICE_TYPE` | ✅ | ✅ | ✅ |
| QA · Monitoring | `MENU.QA_TRAINING_MONITORING` | ✅ | ✅ | ✅ |
| QA · Course Management | `MENU.QA_COURSE_MANAGEMENT` | ✅ | ✅ | ✅ |
| QA · Training Scheduler (+ `[id]`) | `MENU.QA_TRAINING_SCHEDULER` | ✅ | ✅ | ✅ |
| QA · Instructor | `MENU.QA_INSTRUCTOR` | ✅ | ✅ | ✅ |
| QA · Authorization | `MENU.QA_AUTHORIZATION` | ✅ | ✅ | ✅ |
| QA · Work Experience Records | `MENU.QA_DOC_WORK_EXPERIENCE` | ✅ | ✅ | ✅ |
| QA · Employee History Training | `MENU.QA_DOC_EMPLOYEE_HISTORY` | ✅ | ⚪ | ✅ |
| HR · Staff List | `MENU.HR_STAFF` | ✅ | ✅ | ✅ |
| HR · New Staff (`/hr/staff/new`) | `MENU.HR_STAFF` | ✅ canCreate | ✅ | ✅ |
| HR · Staff Detail (`/hr/staff/[id]`) | `MENU.HR_STAFF` | ✅ | ✅ | ✅ |
| HR · Employee Income | `MENU.HR_STAFF_INCOME` | ✅ | ✅ | ✅ |
| HR · Document Verification | `MENU.HR_DOCUMENT_VERIFICATION` | ✅ | ✅ | ✅ |
| HR · Workload | `MENU.HR_WORKLOAD` | ✅ | ⚪ | ✅ |
| HR · Shift Schedule (`/hr/shift-schedule`) | `MENU_REF.HR_SHIFT_SCHEDULE` = `[HR_SHIFT_SCHEDULE, HR_STAFF]` (⚠️ ยังไม่มีใน DB: ระหว่างนี้ใช้สิทธิ์ Staff List) | ✅ | ✅ | ✅ |
| HR · Leave (`/hr/leave`) | `MENU_REF.HR_LEAVE` = `[HR_LEAVE, HR_STAFF]` (⚠️ ยังไม่มีใน DB: ระหว่างนี้ใช้สิทธิ์ Staff List) | ✅ | ✅ | ✅ |
| Roster · Flight Roster | `MENU.FLIGHT_ROSTER` | ✅ | ✅ | ✅ |
| Roster · Certifying Staff / Mech Staff / A/C Type Summary | `MENU.CERTIFYING_STAFF` / `MECH_STAFF` / `AIRCRAFT_TYPE_SUMMARY` | ✅ | ✅ (A/C Type Summary ⚪) | ✅ |
| Roster · Manpower Planning | `MENU.MANPOWER_ANALYSIS` | ✅ | ✅ | ✅ |
| Roster · Manpower Scheduling | `MENU.MANPOWER_ANALYSIS` | ✅ | ✅ | ✅ |
| Roster · Today | `MENU.ROSTER_TODAY` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · My Work | `MENU.ROSTER_MY_WORK` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Flight Roster (New) `/roster/flights` | `MENU.FLIGHT_ROSTER` (code เดิม) | ✅ | ✅ | ✅ |
| Roster · Work Schedule | `MENU.ROSTER_SCHEDULE` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Auto-roster | `MENU.ROSTER_AUTO_ROSTER` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Draft & Publish | `MENU.ROSTER_PUBLISH` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Requests & Events | `MENU.ROSTER_REQUESTS` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Qualification Tracking | `MENU.ROSTER_QUALIFICATIONS` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Staff Profile `/roster/staff/[id]` | `CERTIFYING_STAFF` หรือ `MECH_STAFF` หรือ `ROSTER_QUALIFICATIONS` (`anyOf`) | ✅ | ✅ | ✅ |
| Roster · Reports (Coverage, OT, Fairness, Fatigue, Qualifications) | `MENU.ROSTER_REPORTS` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Audit Log | `MENU.ROSTER_AUDIT_LOG` (แยก เพราะมีข้อมูลส่วนบุคคล) | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Settings (10 หน้า) | `MENU.ROSTER_SETTINGS` | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| Roster · Roles & Access | `MENU.ROSTER_ROLES` (แยก เพราะแก้สิทธิ์คนอื่นได้) | ✅ | ✅ | 🟡 staging มีแล้ว · production รอ SQL |
| MD · Organization › Company (`/master-data/department`, แท็บ Departments; แท็บ Positions ซ่อนไว้ก่อน (2026-12-18); แท็บ Levels / Units ใช้ code ของตัวเอง) | `MENU.MASTER_DATA_DEPARTMENT` | ✅ | ✅ | ✅ |
| MD · Organization › AMO145 (`/master-data/department-amo145`, แท็บ Departments / Positions; แท็บ Levels ใช้ code ของตัวเอง) | `MENU.MASTER_DATA_DEPARTMENT_AMO145` | ✅ | ✅ | ✅ |
| MD · Organization › Company › แท็บ Units (ไม่มีใน sidebar แล้ว · `/master-data/staff-unit` redirect ไป `/master-data/department?tab=units`) | `MENU.MASTER_DATA_STAFF_UNIT` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · Organization › Company › แท็บ Divisions (ไม่มีใน sidebar · `/master-data/staff-division` redirect ไป `?tab=divisions`) | `MENU_REF.MASTER_DATA_STAFF_DIVISION` = `[MASTER_DATA_STAFF_DIVISION, MASTER_DATA_DEPARTMENT]` (⚠️ ยังไม่มีใน DB: ระหว่างนี้ใช้สิทธิ์ Company) | ✅ | ✅ | ✅ |
| MD · Organization › Company › แท็บ Job Titles (ไม่มีใน sidebar · `/master-data/staff-job-title` redirect ไป `?tab=jobTitles`) | `MENU_REF.MASTER_DATA_STAFF_JOB_TITLE` = `[MASTER_DATA_STAFF_JOB_TITLE, MASTER_DATA_DEPARTMENT]` (⚠️ ยังไม่มีใน DB: ระหว่างนี้ใช้สิทธิ์ Company) | ✅ | ✅ | ✅ |
| MD · Organization › Company › แท็บ Levels (ไม่มีใน sidebar แล้ว · `/master-data/position-level` redirect ไป `/master-data/department?tab=levels`) | `MENU.MASTER_DATA_POSITION_LEVEL` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · Organization › AMO145 › แท็บ Levels (ไม่มีใน sidebar แล้ว · `/master-data/position-level-amo145` redirect ไป `/master-data/department-amo145?tab=levels`) | `MENU.MASTER_DATA_POSITION_LEVEL_AMO145` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · Organization › Organization Chart (เดิม Department Mapping, `/master-data/staff-department-mapping`) | `MENU.MASTER_DATA_STAFF_DEPARTMENT_MAPPING` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · Aircraft Engine | `MENU.MASTER_DATA_AIRCRAFT_ENGINE` | ✅ | ✅ | ✅ |
| MD · Customer Airline | `MENU.MASTER_DATA_CUSTOMER_AIRLINE` | ✅ | ✅ | ✅ |
| MD · Authority | `MENU.MASTER_DATA_AUTHORITY` | ✅ | ✅ | ✅ |
| MD · Station | `MENU.MASTER_DATA_STATION` | ✅ | ✅ | ✅ |
| MD · User Login | `MENU.MASTER_DATA_USER_LOGIN` | ✅ | ✅ | ✅ |
| MD · Role / Set Permission | `MENU.MASTER_DATA_ROLE` | ✅ | ✅ | ✅ |
| MD · Role › Permission Menu (`/master-data/permission-menu`) | `MENU.MASTER_DATA_ROLE` (ใช้ code เดียวกับหน้า Role — ไม่ต้องเพิ่มแถว DB) | ✅ | ✅ | ✅ |
| MD · Training › Venues | `MENU.MASTER_DATA_TRAINING_VENUE` (DB ต้องเพิ่มแถว — ดู MENUS_DB.json id 48–49) | ✅ | ✅ | ✅ |
| MD · HR › Career Track (`/master-data/career-track`) | `MENU.MASTER_DATA_CAREER_TRACK` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · HR › Job Grade (`/master-data/job-grade`) | `MENU.MASTER_DATA_JOB_GRADE` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · HR › National Type (`/master-data/national-type`) | `MENU.MASTER_DATA_NATIONAL_TYPE` (เพิ่มใน DB staging แล้ว 2026-12-14) | ✅ | ✅ | ✅ |
| MD · HR › Employment Status (`/master-data/employment-status`) | `MENU.MASTER_DATA_EMPLOYMENT_STATUS` (เพิ่มใน DB staging แล้ว 2026-12-15: id 74, parentId 70, sortOrder 955 · ให้สิทธิ์ admin และ HR ครบ) | ✅ | ✅ | ✅ |
| MD · HR › Time Tables (`/master-data/time-table`) | `MENU_REF.MASTER_DATA_TIME_TABLE` = `[MASTER_DATA_TIME_TABLE, MASTER_DATA_EMPLOYMENT_STATUS]` (⚠️ ยังไม่มีใน DB) | ✅ | ✅ | ✅ |
| MD · HR › Leave Types (`/master-data/leave-type`) | `MENU_REF.MASTER_DATA_LEAVE_TYPE` = `[MASTER_DATA_LEAVE_TYPE, MASTER_DATA_EMPLOYMENT_STATUS]` (⚠️ ยังไม่มีใน DB) | ✅ | ✅ | ✅ |

**ตัวเลขรวม (45 แถว):** ✅ 45 · ⚪ 0 · 🟡 0 · ❌ 0 — Department Mapping และกลุ่ม HR เพิ่มใน DB staging แล้ว, production ยังไม่ได้เพิ่ม · ไม่มี fallback

---

## 3. รายละเอียดรายปุ่ม

> `P/` = `app/[locale]/(protected)/`

### 3.1 Flight — `FLIGHT_LIST`, `FLIGHT_TIMELINE`, `THF`
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Add Flight / Import Excel | `P/flight/list/components/list-table.tsx` | FLIGHT_LIST canCreate | ✅ |
| Download Template (ปุ่ม + เมนู) | list-table.tsx | FLIGHT_LIST canCreate หรือ canExport | ✅ |
| Bulk Delete | list-table.tsx | FLIGHT_LIST canDelete | ✅ |
| Open Timeline | list-table.tsx | FLIGHT_TIMELINE canView | ✅ |
| Row: Edit Flight / Cancel Flight / Delete | `.../columns.tsx` | FLIGHT_LIST canEdit / canDelete / canDelete · แถว LOCKED ซ่อน Edit Flight และ Cancel Flight | ✅ |
| Row: THF create / edit / view / Request Unlock | columns.tsx | THF canCreate/canEdit/canView · แถว LOCKED ซ่อน Request Unlock (Request Edit) | ✅ |
| Row: "Revision Required" badge (เปิด THF) | columns.tsx | THF canEdit (ไม่มีสิทธิ์ = badge กดไม่ได้) | ✅ |
| Row: ไอคอนสถานะ THF (Done / Draft / Mapped / Locked) → Preview THF | columns.tsx (`ThfStatusButton`) | THF canView (ไม่มีสิทธิ์ หรือ flight ถูก Cancel = ไอคอนกดไม่ได้ แสดงแค่ tooltip) | ✅ |
| Row: Send Email | columns.tsx | FLIGHT_LIST canEdit · แสดงเมื่อ THF เป็น save / submitted / LOCKED | ✅ |
| Row: ปุ่ม "..." (เมนู action) | columns.tsx (`FlightActionsMenu`) | ซ่อนทั้งปุ่มถ้าไม่มีสิทธิ์รายการไหนในเมนูเลย | ✅ |
| Route `/flight/thf/create` | `lib/route-permissions.ts` | THF canCreate หรือ canEdit | ✅ |
| Timeline: Add Flight / Import / Template | `components/flight-timeline/FlightTimelineWrapper.tsx` | FLIGHT_TIMELINE canCreate / canExport | ✅ |
| Timeline: Edit Flight menu | `components/flight-timeline/FlightTable.tsx` | FLIGHT_TIMELINE canEdit · แถว LOCKED ซ่อน | ✅ |
| Timeline: inline cell edit (Check / Time / Staff / Remarks) | FlightTable.tsx (`canEditFlight`: handler return และซ่อนตัวบ่งชี้การแก้ไข) | FLIGHT_TIMELINE canEdit · แถว LOCKED แก้ไม่ได้ | ✅ |

### 3.2 Contract — `CONTRACT`
| New Contract / Edit / Delete | `P/contract/page.tsx`, `ContractTable.tsx` | canCreate / canEdit / canDelete | ✅ |
|---|---|---|---|
| เมนูแถว › View Log → หน้า Contract Log (`/contract/log?contractNo=…`, ปุ่ม Load older, Show unchanged values) | `ContractTable.tsx`, `P/contract/log/page.tsx` | canView (route `/contract` ครอบ `/contract/log` แล้ว) · อ่านอย่างเดียว | ✅ (❓ backend ต้องเช็คสิทธิ์ `contractLogList`) |

### 3.3 Invoice — `INVOICE`
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Export (Pre-Invoice) | `P/invoice/page.tsx` | canExport | ✅ |
| แท็บ Draft-Invoice (เปิดหน้าต่าง Draft Invoice Preview) | `P/invoice/page.tsx`, `components/PrintPreviewModal.tsx` | canView (สิทธิ์เข้าหน้า) · อ่านอย่างเดียว | ✅ |
| Draft Invoice Preview › Print | `components/PrintPreviewModal.tsx` | canExport | ✅ |
| Create Invoice (bulk + row) | `components/ThfDocumentTable.tsx` | canCreate | ✅ |
| Create Invoice All (แสดงเมื่อติ๊ก Select all · เรียก `POST /lineMaintenances/mapping-contracts-create-all` ด้วยเงื่อนไขค้นหาเดียวกับรายการ รวม Mapping Status) | `components/ThfDocumentTable.tsx`, `lib/api/contract/mappingContractsV2.ts` | canCreate | ✅ (❓ backend ต้องเช็คสิทธิ์ซ้ำ) |
| Create Invoice › หน้าต่าง Select Engineer / Mechanic (Set all, เลือกต่อ THF, Skip this THF / Invoice this THF, Cancel, Create Invoice → บันทึก role ลง THF แล้ว mapping) | `components/SelectServiceTypeRoleModal.tsx`, `lib/api/contract/useCreateInvoice.ts` | canCreate (เปิดได้จากปุ่ม Create Invoice เท่านั้น) | ✅ (❓ backend ต้องเช็คสิทธิ์ซ้ำ) |
| Review Unlock (badge + row menu) → Approve / Reject | ThfDocumentTable.tsx | canEdit | ✅ |
| Request Revision | ThfDocumentTable.tsx | canEdit | ✅ |
| Lock THF (row menu, แถว MAPPED) → Confirm | ThfDocumentTable.tsx, `LockThfModal.tsx` | canEdit | ✅ (❓ backend ต้องเช็คสิทธิ์ซ้ำ) |
| Pre-Invoice: เมนูแถว › Preview THF (เปิดหน้าต่าง Preview เดียวกับ Flight List / THF Document) | PreInvoiceTable.tsx, `P/flight/list/components/PreviewThfModal.tsx` | `MENU.THF` canView (ซ่อนเมนูถ้าไม่มีสิทธิ์) · อ่านอย่างเดียว | ✅ |
| Pre-Invoice: เมนูแถว › Audit (ดูข้อมูล THF / สัญญา / ราคา / Overwrite Log รวมปุ่มกรองหมวดราคา, Latest 5 / All, Close) | `components/PreInvoiceTable.tsx`, `PreInvoiceAuditModal.tsx`, `PreInvoiceOverwriteLogTab.tsx` | canView (สิทธิ์เข้าหน้า) · อ่านอย่างเดียว | ✅ |
| Pre-Invoice: เมนูแถว › Edit Price → Save (แก้เฉพาะราคา · แถว LOCKED แสดงแบบกดไม่ได้) | PreInvoiceTable.tsx, `EditPreInvoicePriceModal.tsx`, `lib/api/contract/preInvoiceUpdate.ts` | canEdit | ✅ (❓ backend ต้องเช็คสิทธิ์ซ้ำ) |
| Pre-Invoice: เมนูแถว › Lock THF (แถว MAPPED) → Confirm · แถว LOCKED แสดงแบบกดไม่ได้ | PreInvoiceTable.tsx, `LockThfModal.tsx` | canEdit | ✅ (❓ backend ต้องเช็คสิทธิ์ซ้ำ) |
| Pre-Invoice: ปุ่มไอคอน Columns ข้างปุ่ม Export (เปิด/ปิดคอลัมน์, Show all / Hide all) | `P/invoice/page.tsx`, `components/PreInvoiceColumns.tsx` | canView (สิทธิ์เข้าหน้า) · เปลี่ยนแค่การแสดงผลในเบราว์เซอร์นี้ ไม่เรียก API | ✅ |
| `PreInvoiceModal.tsx` | — | ไม่มีที่ใช้งาน | ⚪ |

### 3.4 Report — `REPORT`
| Download (Excel / CSV / ZIP) | `P/report/components/CardList.tsx` | canExport | ✅ |
|---|---|---|---|

### 3.5 Production Planner
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Dashboard: Export | `P/production-planner/dashboard/_module/components/RevenueComparisonDashboard.tsx` | PRODUCTION_DASHBOARD canExport | ✅ |
| Dashboard: Save Comment | `.../shared/CommentBox.tsx` | — (เก็บใน localStorage ของเครื่องตัวเอง) | ⚪ |
| Plan: Import | `P/production-planner/_plan/PlanWorkspace.tsx` | PRODUCTION_PLAN / REVENUE_PLAN canCreate | ✅ |
| Plan: Export / Download Template | PlanWorkspace.tsx | canExport | ✅ |
| Plan: Create New Version / Add Station | PlanWorkspace.tsx | canCreate | ✅ |
| Plan grid: แก้ cell / aircraft / station / airline | `_plan/PlanGrid.tsx` (`canEdit`) | canEdit + version lock | ✅ |
| Plan grid: Add airline / type group | PlanGrid.tsx (`canCreate`) | canCreate + version lock | ✅ |
| Plan grid: Delete station / airline / type group | PlanGrid.tsx (`canDelete`) | canDelete + version lock | ✅ |
| Customer Service Type: Import / Export / Add / Edit | `P/production-planner/customer-service-type/page.tsx` | CUSTOMER_SERVICE_TYPE | ✅ |

### 3.6 QA
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Monitoring: Edit / Enroll Course | `P/qa/monitoring/components/TrainingDetailModal.tsx` | QA_TRAINING_MONITORING canEdit | ✅ |
| Course Mgmt: Add / Import / Download Template / Edit / Delete | `P/qa/course-management/**` | QA_COURSE_MANAGEMENT (Template + Import + Add อยู่ใน guard canCreate เดียวกัน) | ✅ |
| Course Mgmt: Export (`/migration/courses-export`) | `P/qa/course-management/page.tsx` | QA_COURSE_MANAGEMENT canExport (guard แยกจาก canCreate) | ✅ |
| Course Mgmt: Training Needs Matrix role cell (isRequired) — ทุก category | `TrainingNeedsMatrix.tsx` | QA_COURSE_MANAGEMENT canEdit | ✅ |
| Course Mgmt: Training Needs Matrix › Aircraft Type cell (Edit Aircraft Types) | `TrainingNeedsMatrix.tsx` | QA_COURSE_MANAGEMENT canEdit + Type Course row เท่านั้น | ✅ |
| Scheduler: New Session / Edit / Delete | `P/qa/training-scheduler/page.tsx`, `SessionDetail.tsx` | QA_TRAINING_SCHEDULER | ✅ |
| Scheduler `[id]`: เปลี่ยนสถานะ (→ Evidence Upload), Enroll, Submit Score, Remove staff, Send email / Send All / Manager & Instructor report | `P/qa/training-scheduler/[id]/page.tsx` (ซ่อนปุ่ม + handler return) | QA_TRAINING_SCHEDULER canEdit | ✅ |
| Scheduler `[id]`: Issue Certificates / Print Attendance | `[id]/page.tsx` | QA_TRAINING_SCHEDULER canExport | ✅ |
| Instructor: Add | `P/qa/instructor/page.tsx` | QA_INSTRUCTOR canCreate | ✅ |
| Instructor: Active switch / Edit | page.tsx | QA_INSTRUCTOR canEdit | ✅ |
| Instructor: Delete | page.tsx | QA_INSTRUCTOR canDelete | ✅ |
| Authorization: SAMS / Customer / Authority tab | `P/qa/authorization/components/tabs/*` | QA_AUTHORIZATION canEdit | ✅ |
| Authorization: Mech tab | `MechAuthTab.tsx` | — (state ในหน้าเท่านั้น ไม่บันทึก) | ⚪ |
| Authorization: CRS tab | `CrsTab.tsx` | (มีแค่ filter) | ⚪ |
| Work Experience: Print | `.../work-experience-records/components/*Preview.tsx` | QA_DOC_WORK_EXPERIENCE canExport | ✅ |
| Staff Records › เมนู Work Experience (Maintenance Experiences Logbook Records, SAMS-FM-CM-041) | `.../work-experience-records/components/MaintenanceLogbookPreview.tsx` | เปิด Preview: QA_DOC_WORK_EXPERIENCE canView (เหมือนเมนู Employee Profile / Certifying Staff) · Print + PDF: canExport | ✅ |

### 3.7 HR
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Staff list: New Staff / Import Excel / Download Template | `P/hr/staff/page.tsx` | HR_STAFF canCreate | ✅ |
| Staff list › Import Excel dialog: Export (ไฟล์ตรวจทานที่ระบายสีและมีคอลัมน์ Remark) | `P/hr/staff/components/StaffExcelImportModal.tsx` | HR_STAFF canCreate (อยู่ใน dialog ที่เปิดได้จากปุ่ม Import Excel เท่านั้น · ส่งออกเฉพาะแถวที่ผู้ใช้อัปโหลดเอง) | ✅ |
| Staff list: Export (`/migration/staffs-export`) | `P/hr/staff/page.tsx` | HR_STAFF canExport (guard แยกจาก canCreate) | ✅ |
| Staff list: Action › Delete (`POST /master/staff-management/delete`) | `P/hr/staff/page.tsx`, `P/hr/staff/components/DeleteStaffDialog.tsx` | HR_STAFF canDelete (ซ่อนเมนู + `DeleteStaffDialog` เช็ค `perm.canDelete` ซ้ำก่อนเรียก API) | ✅ |
| Detail: Delete (มุมขวาบน ข้างปุ่ม Back) → ลบแล้วกลับ Staff List | `P/hr/staff/[id]/components/StaffProfileView.tsx`, `DeleteStaffDialog.tsx` | HR_STAFF canDelete · ไม่แสดงในหน้า `/profile` (`isSelf`) | ✅ |
| Route `/hr/staff/new` | `lib/route-permissions.ts` | HR_STAFF canCreate | ✅ |
| Detail: Section edit (Personal / Contact / Employment), Docs edit, Aircraft edit, License edit | `P/hr/staff/[id]/components/ProfileTab.tsx` | HR_STAFF canEdit | ✅ |
| Detail: Add aircraft | ProfileTab.tsx | HR_STAFF canCreate | ✅ |
| Detail: Delete doc / Delete AMEL doc | ProfileTab.tsx | HR_STAFF canDelete | ✅ |
| Detail › User Account tab: view account details | `P/hr/staff/[id]/components/UserAccountTab.tsx` | MASTER_DATA_USER_LOGIN canView (or own account) | ✅ |
| Detail › User Account tab: Create User Account | UserAccountTab.tsx | MASTER_DATA_USER_LOGIN canCreate | ✅ |
| Detail › User Account tab: Link existing account (หลังเช็ค email) | CreateUserAccountDialog.tsx | MASTER_DATA_USER_LOGIN canCreate (เปิด dialog) + canEdit (ปุ่ม Link Account) | ✅ |
| Detail › User Account tab: Change Password | UserAccountTab.tsx | Own account only (API ใช้ token + currentPassword) · คนที่มี MASTER_DATA_USER_LOGIN canEdit เห็นข้อความให้ไปรีเซ็ตที่ Master Data › User Login | ✅ |
| Header profile menu › Account Settings (`/account-settings`): ดูบัญชีตัวเอง + Change Password | `P/account-settings/page.tsx`, `components/partials/header/profile-info.tsx` | ทุกคนที่ login (ไม่อยู่ใน `ROUTE_PERMISSION_MAP` โดยตั้งใจ · ไม่มี menuCode / DB row) | ✅ |
| Header profile menu › My Profile (`/profile`): โปรไฟล์พนักงานของตัวเอง (แสดงเมนูเฉพาะบัญชีที่ผูกพนักงาน `users.staffId`) · landing ของคนที่ไม่มีเมนูที่ดูได้เลยแต่ผูกพนักงานแล้ว (`getNoMenuLandingRoute`) | `P/profile/page.tsx`, `P/hr/staff/[id]/components/StaffProfileView.tsx`, `profile-info.tsx`, `lib/auth/resolveAuthRedirect.ts` | ทุกคนที่ login (ไม่อยู่ใน `ROUTE_PERMISSION_MAP` โดยตั้งใจ · ไม่มี menuCode / DB row) · เจ้าของแก้เองได้โดยไม่ต้องมีสิทธิ์ HR_STAFF (`isSelf` → `SelfProfileContext`): รูปโปรไฟล์, Documents (อัปโหลด/แทนที่/ลบ), AMEL Attachment (อัปโหลด/ลบ), Contact (Email ล็อก แก้ไม่ได้), Logbook Records (บันทึก/แก้ไข) · ส่วนอื่น (Personal Info, Employment, AMEL License, Aircraft License, Training, Experience) ยังใช้ HR_STAFF เหมือนหน้า Staff Detail · ไม่มีปุ่ม Back | ✅ |
| IT Support (`/it-support`): หน้าติดต่อ IT · landing ของคนที่ไม่มีเมนูที่ดูได้เลย (`FALLBACK_ROUTE`) · ปลายทางของปุ่ม Contact IT Support ในหน้า Access Denied | `P/it-support/page.tsx`, `RoutePermissionGuard.tsx`, `lib/auth/resolveAuthRedirect.ts` | ทุกคนที่ login (ไม่อยู่ใน `ROUTE_PERMISSION_MAP` โดยตั้งใจ — ต้องเข้าได้แม้ไม่มีสิทธิ์ใดเลย) | ✅ |
| Header › Tutorials (ไอคอนหมวก): รายการ tutorial / Replay / What's New | `components/tutorials/tutorial-launcher.tsx`, `components/partials/header/index.tsx` | ทุกคนที่ login (ไม่มี menuCode / DB row โดยตั้งใจ — ไม่ใช่หน้าหรือ action ที่แก้ข้อมูล) · **รายการ tutorial กรองด้วยสิทธิ์จริง** (`lib/tutorials/access.ts`: `permissions` ของ tutorial/step + `canAccessRoute` ของทุก route ที่ tutorial ไป) · step ที่ไม่มีสิทธิ์ถูกตัดก่อนส่งให้ NextStep · tutorial ไม่เรียก API (มี test กัน) | ✅ |
| Detail: Experience / Education add / edit / delete | `ExperienceTab.tsx` | canCreate / canEdit / canDelete | ✅ |
| Detail: Previous Training add / edit / delete | `TrainingTab.tsx` | canCreate / canEdit / canDelete | ✅ |
| Detail: Logbook Record / Skip | `LogbookTab.tsx` | canCreate / canEdit | ✅ |
| Detail: Avatar upload | `[id]/components/StaffProfileView.tsx`, `ProfileAvatar.tsx` (`onUpload` optional) | canEdit | ✅ |
| Detail: Print / PDF | `[id]/page.tsx` | canExport | ✅ |
| Employee Income: Add Rule / Edit / Delete | `P/hr/employee-income/page.tsx` | HR_STAFF_INCOME | ✅ |
| Document Verification: Approve / Reject (row menu + preview) | `P/hr/document-verification/page.tsx` | HR_DOCUMENT_VERIFICATION canEdit | ✅ |
| Shift Schedule: Assign Shift (header) / คลิกช่องว่างในตาราง | `P/hr/shift-schedule/page.tsx`, `ShiftAssignDialog.tsx` | HR_SHIFT_SCHEDULE canCreate (ช่องว่างกดไม่ได้ถ้าไม่มีสิทธิ์ · handler เช็คซ้ำ · ถ้าวันนั้นมีกะอยู่แล้วจะแก้กะเดิมและต้องมี canEdit) | ✅ |
| Shift Schedule: เปลี่ยนกะ (คลิกช่องที่มีกะ / List › Edit) | `P/hr/shift-schedule/page.tsx`, `ShiftAssignDialog.tsx` | HR_SHIFT_SCHEDULE canEdit (ไม่มี canEdit = เปิดดูได้อย่างเดียว) | ✅ |
| Shift Schedule: Remove Shift (ใน dialog / List › Remove) | `P/hr/shift-schedule/page.tsx`, `ShiftAssignDialog.tsx` | HR_SHIFT_SCHEDULE canDelete | ✅ |
| Shift Schedule: Export (`/migration/timetable-assignments-export`) | `P/hr/shift-schedule/page.tsx` | HR_SHIFT_SCHEDULE canExport | ✅ |
| Shift Schedule: Template (`/migration/timetable-assignments-template`) | `P/hr/shift-schedule/page.tsx` | HR_SHIFT_SCHEDULE canCreate | ✅ |
| Shift Schedule: Import Excel (preview → POST `/migration/import-list-staff-timetable-assignments`) | `P/hr/shift-schedule/page.tsx`, `P/hr/_components/ExcelImportPreviewDialog.tsx` | HR_SHIFT_SCHEDULE canCreate (เปิดไฟล์และ preview ในเบราว์เซอร์ บันทึกเมื่อกด Import เท่านั้น · แถวที่วันนั้นมีกะบันทึกไว้แล้วถูกข้ามเสมอ เพราะ endpoint เพิ่มได้อย่างเดียว) | ✅ |
| Leave: Add Leave | `P/hr/leave/page.tsx`, `LeaveFormDialog.tsx` | HR_LEAVE canCreate | ✅ |
| Leave: Edit / Approve / Reject (เฉพาะ Pending) | `P/hr/leave/page.tsx` | HR_LEAVE canEdit (handler เช็คซ้ำ · reviewedBy = userName ของคนที่ login) | ✅ |
| Leave: Delete | `P/hr/leave/page.tsx` | HR_LEAVE canDelete | ✅ |
| Leave: Export (`/migration/leaves-export`) | `P/hr/leave/page.tsx` | HR_LEAVE canExport | ✅ |
| Leave: Template (`/migration/leaves-template`) | `P/hr/leave/page.tsx` | HR_LEAVE canCreate | ✅ |
| Leave: Import Excel (preview → POST `/migration/import-list-staff-leaves`) | `P/hr/leave/page.tsx`, `P/hr/_components/ExcelImportPreviewDialog.tsx` | HR_LEAVE canCreate (เปิดไฟล์และ preview ในเบราว์เซอร์ บันทึกเมื่อกด Import เท่านั้น · ใบลาสถานะ Approved / Rejected ต้องมี canEdit ไม่งั้นถูกข้าม · Pending ไม่ส่งช่องผู้อนุมัติ) | ✅ |

### 3.8 Roster
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Flight Roster: Add Flight / Edit Flight | `P/roster/flight-roster/page.tsx` | FLIGHT_ROSTER canCreate / canEdit · แถว LOCKED ซ่อน Edit Flight | ✅ |
| Manpower Settings (หน้าเดิม `?live=1`): ทุก input / Add / Delete / Save / Reset | `P/roster/manpower/planning/SettingsTab.tsx` (`<fieldset disabled>`) | MANPOWER_ANALYSIS canEdit | ✅ |
| Manpower Scheduling: Auto Generate / Reset all / คลิกเปลี่ยนกะ | `P/roster/manpower/scheduling/page.tsx` | MANPOWER_ANALYSIS canEdit | ✅ |
| Roster Platform (ทุกหน้าใหม่): ค้นหารวม Ctrl K · เลือกสถานี · สลับ LT / UTC | `components/roster/RosterPageShell.tsx` | สิทธิ์เข้าหน้า · อ่านอย่างเดียว (LT / UTC บันทึกค่าส่วนตัวผ่าน `/roster/me/preferences`) | ✅ |
| Roster Platform: ปุ่มที่เขียนข้อมูล | หน้าใหม่แต่ละหน้า (ขั้น 1–7) | menuCode ของหน้า (canCreate / canEdit / …) **และ** บทบาท × สถานี ผ่าน `useRosterAccess().can(code)` ตามภาคผนวก A ของ `documents/roster-platform/api-spec/06-reports-and-settings.md` | ✅ ขั้น 1–7 เสร็จ (แถวด้านล่าง) |
| Flight Roster (New): Add flight | `P/roster/flights/views/day/DayView.tsx` | FLIGHT_ROSTER canCreate + บทบาท (`FLIGHT_ADD_PLANNING` หรือ `ASSIGNMENT_EDIT`) | ✅ |
| Flight Roster (New) ตาราง: เปลี่ยนคน / Swap / Edit / Attach THF | `P/roster/flights/views/table/TableView.tsx` | FLIGHT_ROSTER canEdit + บทบาท × สถานี | ✅ |
| Flight Roster (New) แผงรายละเอียด: Add / Change / Remove person, Edit, Attach THF, Review type change | `P/roster/flights/_shared/FlightDetailPanel.tsx` | FLIGHT_ROSTER canEdit + `permissions` จาก server | ✅ |
| Flight Roster (New) Confirm: ยืนยัน / เปลี่ยนคน | `P/roster/flights/views/confirm/ConfirmView.tsx` | FLIGHT_ROSTER canEdit + บทบาท (ยืนยัน: `ASSIGNMENT_CONFIRM` หรือ SHIFT_LEAD) | ✅ |
| Flight Roster (New): Export | `P/roster/flights/_shared/useExport.ts` | FLIGHT_ROSTER canExport | ✅ |
| Flight Roster (New) Presentation: แชร์ | `P/roster/flights/views/presentation/PresentationView.tsx` | สิทธิ์เข้าหน้า + บทบาท PLANNER / STATION_MANAGER / EXECUTIVE | ✅ |
| Today: Attach THF / Review / View proposal | `P/roster/today/ActionList.tsx` | FLIGHT_ROSTER canEdit + `allowed` จาก server | ✅ |
| Today: Copy LINE message (บันทึกว่าแจ้งแล้ว) | `P/roster/today/ActionList.tsx` | ROSTER_TODAY canEdit + `allowed` จาก server | ✅ |
| Work Schedule: เปลี่ยนกะ / สลับ (เมนูหรือลาก) / หาคนแทน / Training / Lock / Multi-select / Apply suggestion | `P/roster/schedule/_shared/CellMenu.tsx`, `ScheduleBoard.tsx`, `DayPanel.tsx` | ROSTER_SCHEDULE canEdit + `editable` / `editMode` จาก server | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Work Schedule: Import CSV | `P/roster/schedule/_shared/FileDialogs.tsx` | ROSTER_SCHEDULE canEdit + รอบเป็น DRAFT และ `editMode` = DIRECT | ✅ |
| Work Schedule: Rotate ไปสถานีอื่น / เปลี่ยนวันจบ / ยกเลิก | `P/roster/schedule/_shared/StaffDialogs.tsx` | ROSTER_SCHEDULE canEdit + บทบาท `ROSTER_EDIT` ที่สถานีต้นสังกัด | ✅ |
| Work Schedule: Export · แบบ HR data | `P/roster/schedule/_shared/FileDialogs.tsx` | ROSTER_SCHEDULE canExport · HR data ต้องมี `canExportHr` จาก server ด้วย | ✅ |
| Work Schedule: Saved views (มุมมองส่วนตัว) · ดูประวัติ | `P/roster/schedule/_shared/Toolbar.tsx`, `EditDialogs.tsx` | สิทธิ์เข้าหน้า | ✅ |
| Draft & Publish: Create period | `P/roster/publish/_shared/PublishBoard.tsx` | ROSTER_PUBLISH canCreate + บทบาท `ROSTER_EDIT` ที่สถานี | ✅ |
| Draft & Publish: Submit / Approve / Reject / Publish / Use this version / Revert / Remind / Human OS Send, Pull | `P/roster/publish/_shared/PeriodView.tsx`, `AfterPublish.tsx` | ROSTER_PUBLISH canEdit + `myPermissions` จาก server (คนส่งอนุมัติเองไม่ได้) | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Requests & Events: ปุ่มสร้าง (Swap / Open shift / OT / AOG / Roster change) | `P/roster/requests/_shared/RequestsBoard.tsx`, `CreateDialogs.tsx` | ROSTER_REQUESTS canCreate + บทบาท `PLANNER` / `STATION_MANAGER` / `SHIFT_LEAD` · Roster change เฉพาะ `SHIFT_LEAD` | ✅ |
| Requests & Events: Approve / Reject / Assign / Call / Close / ยืนยัน OT จริง และปุ่มอื่นในรายละเอียด | `P/roster/requests/_shared/RequestDetail.tsx`, `OtBody.tsx`, `OpenShiftBody.tsx`, `CalloutBody.tsx`, `LeaveBody.tsx` | ROSTER_REQUESTS canEdit + `myActions` จาก server | ✅ (❓ backend ต้องเช็คซ้ำ) |
| My Work: รับทราบ / ตอบเรียกด่วน / ขอสลับ / สมัคร Open shift / ยกเลิกคำขอ / ปฏิทิน | `P/roster/my-work/_shared/MyWorkView.tsx`, `MySheets.tsx` | สิทธิ์เข้าหน้า (ROSTER_MY_WORK canView) เพราะทำได้เฉพาะงานของตัวเอง · คำขอใช้ `myActions` จาก server | ✅ (❓ backend ต้องจำกัดข้อมูลให้เป็นของผู้ใช้เอง) |
| Settings · Rules: Add / Edit / Send / Retire · Approve / Reject · น้ำหนัก | `P/roster/settings/_shared/RulesPage.tsx` | ROSTER_SETTINGS canCreate (Add) / canEdit + `RULE_PROPOSE` และ `canPropose` / `canApprove` จาก server · น้ำหนัก `SOFT_WEIGHT_EDIT` (ค่าบริษัทต้องมีสิทธิ์ทุกสถานี) | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Shifts: กะ รูปแบบหมุนเวียน ข้อยกเว้น Copy | `P/roster/settings/_shared/ShiftsPage.tsx` | ROSTER_SETTINGS canCreate / canEdit / canDelete + `SHIFT_SETUP_EDIT` · HR อนุมัติกะ `SHIFT_CODE_APPROVE` · อนุมัติข้อยกเว้น canEdit + `canApprove` จาก server | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Teams: ย้ายคน / Save / Auto-draft | `P/roster/settings/_shared/TeamsPage.tsx` | ROSTER_SETTINGS canEdit + `TEAM_EDIT` · Auto-draft ต้องมี canCreate ด้วย | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Manning: Add / Edit / Send / Review · Approve / Reject | `P/roster/settings/_shared/ManningPage.tsx` | ROSTER_SETTINGS canCreate (Add) / canEdit + `MANNING_EDIT` · อนุมัติ `MANNING_APPROVE` และ `canApprove` จาก server | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Holidays: ช่วงห้ามลา Add / Edit / Delete · Fairness | `P/roster/settings/_shared/HolidaysPage.tsx` | ROSTER_SETTINGS canCreate / canEdit / canDelete + `HOLIDAY_SETTING_EDIT` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Stations: Save / Copy · New station · ขั้นตอนเปิดสถานี · Activate | `P/roster/settings/_shared/StationsPage.tsx` | ROSTER_SETTINGS canEdit + `STATION_PROFILE_EDIT` · New station canCreate + `COUNTRY_EDIT` · ขั้นตอน canEdit + `canEditStep` / `canApproveStep` จาก server · Request template canCreate · Activate canEdit + `STATION_ACTIVATE` และ `canActivate` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Countries: Add country / New station / Edit · กลุ่มการจ้าง Add / Edit | `P/roster/settings/_shared/CountriesPage.tsx` | ROSTER_SETTINGS canCreate / canEdit + `COUNTRY_EDIT` · กลุ่มการจ้างและการผูกชุดกฎแรงงาน `EMPLOYMENT_GROUP_EDIT` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Data sync: Check again · Tell owner / Add note | `P/roster/settings/_shared/DataSyncPage.tsx` | ROSTER_SETTINGS canEdit · Tell / Note + `DATA_ISSUE_NOTIFY` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Settings · Notifications: Save · By hand | `P/roster/settings/_shared/NotificationsPage.tsx` | ROSTER_SETTINGS canEdit + `NOTIFICATION_SETTING_EDIT` · By hand `NOTIFICATION_MANUAL_RECORD` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Roles & Access: Give / Edit / Remove · Approve / Reject | `P/roster/settings/_shared/RolesPage.tsx` | ROSTER_ROLES canCreate / canEdit / canDelete + `ROLE_ASSIGN` · อนุมัติ canEdit + `ROLE_APPROVE` และ `canApprove` จาก server (ขอเองอนุมัติเองไม่ได้) | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Certifying Staff / Mech Staff / Qualification Tracking / Staff Profile: Notify, Remind, Ask, Propose / Send list to QA (ส่งข้อความถึงเจ้าของข้อมูล) | `P/roster/staff/_shared/common.tsx` (`useCanNotify`) | ROSTER_QUALIFICATIONS canEdit + บทบาท `PLANNER` / `STATION_MANAGER` / `SHIFT_LEAD` ที่สถานี · Remind, Send list to QA และอบรมที่ชนกะ เฉพาะ `PLANNER` / `STATION_MANAGER` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Qualification Tracking › Recency: Send to auto-roster / Remove | `P/roster/qualifications/_shared/TrackingBoard.tsx` | ROSTER_QUALIFICATIONS canEdit + บทบาท `PLANNER` | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Certifying Staff: Export Excel · List for customer (Excel / PDF) | `P/roster/certifying-staff/_shared/` | CERTIFYING_STAFF canExport · รายชื่อให้ลูกค้าต้องมีบทบาท `PLANNER` หรือ `QA` ด้วย | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Certifying Staff / Mech Staff: Columns (ค่าส่วนตัว) · Staff Profile: Check authorization (อ่านอย่างเดียว) | `P/roster/staff/_shared/ColumnPicker.tsx`, `ProfileView.tsx` | สิทธิ์เข้าหน้า · ข้อมูลส่วนบุคคลซ่อนตามที่ server ส่งมา | ✅ |
| Roster › Reports: Export, Send on a schedule, แก้ / ลบ Saved report | `P/roster/reports/_shared/common.tsx`, `SaveDialogs.tsx` | ROSTER_REPORTS canExport (หน้า Audit Log ใช้ ROSTER_AUDIT_LOG canExport) · แก้ / ลบได้เฉพาะของตัวเอง | ✅ |
| Roster › Reports: OT รายคนรายเดือน (`/roster/reports/ot?view=people`) | `P/roster/reports/_shared/OtReport.tsx` | ROSTER_REPORTS canView + `REPORT_PERSONAL_VIEW` ที่สถานี | ✅ |
| Roster › Reports: Export for HR (รอบเงินเดือน) | `P/roster/reports/_shared/OtReport.tsx` | ROSTER_REPORTS canExport + `REPORT_PERSONAL_VIEW` + บทบาท HR / PLANNER / STATION_MANAGER | ✅ |
| Roster › Reports: รายการเหตุการณ์ Fatigue | `P/roster/reports/_shared/Reports.tsx` | ROSTER_REPORTS canView + บทบาท PLANNER / STATION_MANAGER / QA / HR | ✅ |
| Roster › Audit Log: แท็บหมวด | `P/roster/reports/_shared/AuditLog.tsx` | ROSTER_AUDIT_LOG canView + `AUDIT_VIEW.categories` | ✅ |
| Roster › Audit Log: ค้นว่าใครดูแลเครื่อง | `P/roster/reports/_shared/AuditLog.tsx` | ROSTER_AUDIT_LOG canView + บทบาท PLANNER / STATION_MANAGER / QA / COMPLIANCE | ✅ |
| Roster › Auto-roster: New run | `P/roster/auto-roster/_shared/AutoRoster.tsx` | ROSTER_AUTO_ROSTER canCreate + `ROSTER_EDIT` ที่สถานี | ✅ |
| Roster › Auto-roster: ตรวจข้อมูล, น้ำหนัก, คำนวณ / หยุด, Save as draft | `P/roster/auto-roster/_shared/AutoRoster.tsx` | ROSTER_AUTO_ROSTER canEdit + `ROSTER_EDIT` ที่สถานี + ตารางเป็น Draft | ✅ |
| Roster › Manpower Planning: New draft, New scenario, คัดลอก Assumptions ไปปีใหม่ | `P/roster/manpower/planning/_shared/ManpowerBoard.tsx`, `ScenariosTab.tsx`, `AssumptionsTab.tsx` | MANPOWER_ANALYSIS canCreate + flag จาก server (บทบาท × สถานี); New scenario ใช้สิทธิ์เมนูอย่างเดียว | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Roster › Manpower Planning: Recalculate, Submit / Approve / Reject, แก้แผนและย้ายคน, Scenario, Assumptions | `P/roster/manpower/planning/_shared/ManpowerBoard.tsx`, `PlanTab.tsx`, `CellPanel.tsx`, `ScenariosTab.tsx`, `AssumptionsTab.tsx` | MANPOWER_ANALYSIS canEdit + flag จาก server (บทบาท × สถานี) | ✅ (❓ backend ต้องเช็คซ้ำ) |
| Roster › Manpower Planning: ลบรายการในแผน, ลบ / Archive scenario · Export | `P/roster/manpower/planning/_shared/CellPanel.tsx`, `ScenariosTab.tsx`, `PlanTab.tsx` | MANPOWER_ANALYSIS canDelete · canExport | ✅ |
| Roster › Manpower Planning › Import Production Plan (`/roster/manpower/planning/production-plan`): Upload, Confirm | `P/roster/manpower/planning/_shared/ImportPlan.tsx` | MANPOWER_ANALYSIS canCreate + `canImport` จาก server | ✅ (❓ backend ต้องเช็คซ้ำ) |

### 3.9 Master Data
| ปุ่ม | ไฟล์ | ต้องการ | สถานะ |
|---|---|---|---|
| Company / AMO145 › แท็บ Departments: Add Department / Edit / Delete (Delete ปิดเมื่อมี Position ID ใช้อยู่) | `P/master-data/_components/organization/DepartmentsPanel.tsx` (เรียกจาก `OrganizationSetupPage.tsx`) | MASTER_DATA_DEPARTMENT / MASTER_DATA_DEPARTMENT_AMO145 canCreate / canEdit / canDelete (handler เช็คซ้ำ) | ✅ |
| Company › Departments › Department Chiefs: Add Chief / Remove (เฉพาะแผนกของ Company · แผนกที่มี chief ลบไม่ได้) | `P/master-data/_components/organization/DepartmentChiefsSection.tsx` (เรียกจาก `DepartmentsPanel.tsx`) | MASTER_DATA_DEPARTMENT canCreate (Add Chief) / canDelete (Remove) | ✅ |
| AMO145 › แท็บ Positions (Company › Positions ซ่อนไว้ก่อน): Add / Edit / Delete (Delete ปิดเมื่อมี Position ID ใช้อยู่) | `P/master-data/_components/CodeNameMasterPage.tsx` (embedded ใน `OrganizationSetupPage.tsx`) | MASTER_DATA_DEPARTMENT / MASTER_DATA_DEPARTMENT_AMO145 canCreate / canEdit / canDelete | ✅ |
| Company › Job Titles, Company › Levels, Company › Units, Company › Divisions, AMO145 › Levels: Add / Edit / Delete (แท็บแสดงเฉพาะคนที่มี canView ของ code นั้น · Delete ปิดเมื่อมี Position ID ใช้อยู่) | `P/master-data/_components/CodeNameMasterPage.tsx` (embedded ใน `OrganizationSetupPage.tsx`) | MASTER_DATA_STAFF_JOB_TITLE / MASTER_DATA_POSITION_LEVEL / MASTER_DATA_STAFF_UNIT / MASTER_DATA_STAFF_DIVISION / MASTER_DATA_POSITION_LEVEL_AMO145 canCreate / canEdit / canDelete (handler เช็คซ้ำ · Divisions และ Job Titles ใช้ `MENU_REF` fallback ไป MASTER_DATA_DEPARTMENT จนกว่า DB จะมีแถว) | ✅ |
| Career Track / Job Grade / National Type / Employment Status / Leave Types: Add / Edit / Delete (View ทุกคนที่เข้าหน้าได้) | `P/master-data/_components/CodeNameMasterPage.tsx` (หน้าที่ใช้ร่วมกัน) | MASTER_DATA_CAREER_TRACK / MASTER_DATA_JOB_GRADE / MASTER_DATA_NATIONAL_TYPE / MASTER_DATA_EMPLOYMENT_STATUS / MASTER_DATA_LEAVE_TYPE canCreate / canEdit / canDelete (handler เช็คซ้ำ) | ✅ |
| Time Tables: Add / Edit / Delete (View ทุกคนที่เข้าหน้าได้) | `P/master-data/time-table/page.tsx`, `TimeTableFormDialog.tsx` | MASTER_DATA_TIME_TABLE canCreate / canEdit / canDelete (handler เช็คซ้ำ) | ✅ |
| Organization Chart (เดิม Department Mapping): Add / Edit / Delete (View ทุกคนที่เข้าหน้าได้) | `P/master-data/staff-department-mapping/page.tsx` | MASTER_DATA_STAFF_DEPARTMENT_MAPPING canCreate / canEdit / canDelete (handler เช็คซ้ำ) | ✅ |
| Organization Chart › View Chart: Export PDF | `P/master-data/staff-department-mapping/components/OrgChartDialog.tsx` | MASTER_DATA_STAFF_DEPARTMENT_MAPPING canExport (handler เช็คซ้ำ) | ✅ |
| Aircraft Engine: ทุกแท็บ | `P/master-data/aircraft-engine/components/*` | MASTER_DATA_AIRCRAFT_ENGINE | ✅ |
| Customer Airline / Station / User Login: Add / Edit / Delete | page.tsx ของแต่ละเมนู | code ของเมนูนั้น | ✅ |
| Authority: Add / Edit / Delete | `P/master-data/customer-airline/authority/page.tsx` | MASTER_DATA_AUTHORITY | ✅ |
| Role: Add / Edit / Delete / Save permission | `P/master-data/role/page.tsx` | MASTER_DATA_ROLE | ✅ |
| Permission Menu: Add Menu / Add child (canCreate) · Edit / Drag reorder / Save Order / Reset (canEdit) — Sort Order แสดงอย่างเดียว | `P/master-data/permission-menu/page.tsx` | MASTER_DATA_ROLE (handler เช็คซ้ำ) | ✅ |
| Training Venues: Add Venue / Edit / Delete (View ทุกคนที่เข้าหน้าได้) | `P/master-data/training-venues/page.tsx` | MASTER_DATA_TRAINING_VENUE canCreate / canEdit / canDelete (handler เช็คซ้ำ) | ✅ |

---

## 4. ปัญหาเชิงโครงสร้าง (สถานะ)

1. ✅ menuCode ไม่ตรงกัน — แก้ด้วย `MENU_REF` (code ของตัวเอง + fallback) · `QA_STAFF` → `HR_STAFF`
2. ✅ route map entry ค้าง (`aircraft-type*`, `aircraft-group`) — ลบแล้ว
3. ✅ route ที่เป็น action ใช้แค่ canView — เพิ่ม `action` ใน route map (`/hr/staff/new`, `/flight/thf/create`)
4. ✅ normalize 3 แบบ — รวมเป็น `normalizeMenuCode` ใช้ทั้ง sidebar / route / ปุ่ม
5. ✅ ไม่มี constant กลาง — `lib/permission-codes.ts`
6. ✅ hardcode `/en/` — ใช้ `useLocale()` (hr/staff, hr/staff/new, hr/staff/[id], qa/dashboard)
7. ❓ backend ต้องตรวจสิทธิ์ทุก endpoint (ยังไม่ได้ยืนยัน — ดู Phase 4) · สิทธิ์ฝั่ง frontend เป็นแค่การซ่อน UI (cache อยู่ใน `localStorage.user.menuPermissions` ซึ่งผู้ใช้แก้เองได้)
8. ✅ หน้า landing หลัง login — `getFirstViewableRoute` เคยเลือกแถวกลุ่ม (FLIGHT, HR, QA…) ซึ่ง route ชี้ไปหน้าลูกตัวแรก ทำให้ role ที่ได้สิทธิ์แค่บางเมนูในกลุ่มเจอ Access Denied ทันทีหลัง login → ข้ามแถวกลุ่ม และเลือกเฉพาะ route ที่ route guard ให้เข้า (2026-11-11)
10. ✅ เมนู Master Data ไม่แสดง — (a) หน้า Role คำนวณแถวแม่รอบเดียวจากบนลงล่าง กลุ่ม 3 ชั้น (MASTER_DATA → MASTER_ORGANIZATION / MASTER_AIRCRAFT_CONFIG / MASTER_AIRLINE_AUTHORITY / MASTER_SYSTEM → หน้า) จึงใช้ค่าเก่าของกลุ่มย่อย แล้วบันทึก MASTER_DATA เป็น false (b) sidebar เช็ค code ของเมนูกลุ่มตรงๆ (`MASTER_DATA`, `QA`, `QA_TRAINING`, `HR`, `ROSTER`, `PRODUCTION_PLANNER`) ผิดกฎ "ห้ามเช็ค code แม่" → แก้ทั้งสองจุด (2026-11-11) · ค่าที่ผิดใน DB จะถูกแก้เมื่อกด Save ในหน้า Role อีกครั้ง
9. ❓ ข้อมูลในตาราง `menus` ที่ควรแก้ฝั่ง DB (frontend ทำงานได้อยู่แล้ว): `PRODUCTION_PLANNER.route` = `/production-planner/` ไม่มีหน้านี้ (ควรเป็น `/production-planner/dashboard`) · `Flight_List` ควรเป็น `FLIGHT_LIST` ตามกฎ menuCode · `QA_TRAINING_TRAINING` (id 16) ไม่มีที่ใช้

---

## 5. แผนปรับปรุง

### Phase 0 — Foundation ✅
- [x] 0.1 `lib/permission-codes.ts` + ใช้ใน menus.ts, route-permissions.ts และปุ่มทั้งหมด
- [x] 0.2 รวม normalize เป็น `normalizeMenuCode` + fallback AMO145 ใน route guard (ผ่าน `MENU_REF`)
- [x] 0.3 ยืนยัน menuCode ใน DB: `THF` (**จำเป็น** — ไม่มี fallback ถ้าไม่มี code นี้ ปุ่ม THF และ `/flight/thf/create` จะถูกปิดสำหรับทุกคน), `QA_MONITORING1`, `QA_COURSE_MANAGEMENT`, `QA_INSTRUCTOR`, `QA_TRAINING_SCHEDULER` → ถ้ามีครบ ลบ fallback ใน `MENU_REF` ได้ · **2026-11-11:** DB มี QA_COURSE_MANAGEMENT, QA_INSTRUCTOR, QA_TRAINING_SCHEDULER, MASTER_DATA_DEPARTMENT_AMO145 แล้ว → ลบ fallback แล้ว · QA_MONITORING1 → เปลี่ยนเป็น QA_TRAINING_MONITORING ตาม DB แล้ว (fallback หมดแล้ว)
- [x] 0.4 `RoutePermission.action`
- [x] 0.5 unit test `lib/permission-utils.test.ts` (11 tests)

### Phase 1 — code ผิด / route ✅
- [x] 1.1 Course Management / Instructor / Training Scheduler ใช้ code ของตัวเอง (มี fallback)
- [x] 1.2 Staff detail `QA_STAFF` → `HR_STAFF`
- [x] 1.3 Monitoring → `MENU.QA_TRAINING_MONITORING` ทั้ง sidebar / route / ปุ่ม
- [x] 1.4 `/hr/staff/new` canCreate, `/flight/thf/create` canCreate|canEdit
- [x] 1.5 ลบ entry ค้าง · service-category-rules ใช้ `PRODUCTION_PLANNER` ไปก่อน (ยังไม่มี code ของตัวเอง)

### Phase 2 — ปุ่มแก้ข้อมูลสำคัญ ✅
- [x] 2.1 HR Document Verification
- [x] 2.2 HR Employee Income
- [x] 2.3 Invoice
- [x] 2.4 Production / Revenue Plan
- [x] 2.5 Department, AMO145, Manager Mapping, Authority
- [x] 2.6 QA Instructor

### Phase 3 — ปุ่มที่เหลือ ✅
- [x] 3.1 HR Staff detail + Staff Import Excel
- [x] 3.2 Training Scheduler `[id]`
- [x] 3.3 Monitoring modal, Training Needs Matrix, Work Experience Print, QA Dashboard (Mech tab = ⚪)
- [x] 3.4 Flight: Revision badge, Send Email, Template, Timeline inline edit
- [x] 3.5 Roster: Flight Roster, Manpower Settings, Scheduling
- [x] 3.6 Report download, PP Dashboard Export (Comment = ⚪)
- [x] 3.7 hardcode `/en/`

### Phase 4 — Verify & กันไม่ให้หลุดอีก (ยังไม่ทำ)
- [ ] 4.1 ยืนยันกับทีม backend ว่าทุก endpoint create/update/delete/export ตรวจสิทธิ์ฝั่ง server
- [ ] 4.2 ทดสอบบนเครื่องด้วย role 3 แบบ: view-only, editor (ไม่มี delete), full — เดินทุกหน้าใน §2
- [ ] 4.3 (optional) script/ESLint rule ตรวจไฟล์ที่มี handler แก้ข้อมูลแต่ไม่มี `useMenuPermission` / `PermissionActionGuard` — หมายเหตุ: `npm run lint` ของโปรเจคพังอยู่แล้ว (ESLint 9 + `.eslintrc.json`) ต้องแก้ config ก่อน
- [ ] 4.4 ถ้า 0.3 ยืนยันแล้ว ลบ fallback ที่ไม่ใช้ใน `MENU_REF`

---

## 6. วิธีเพิ่มรายการใหม่
1. **menuCode ใหม่** → เพิ่มใน `MENU` ใน `lib/permission-codes.ts`
2. **เมนู/หน้าใหม่** → `permCode: MENU.X` ใน `lib/menus.ts` + entry ใน `lib/route-permissions.ts` (ใส่ `action` ถ้าหน้านั้นเป็นการสร้าง/แก้) + แถวใน §2
3. **ปุ่ม action ใหม่** → `const perm = useMenuPermission(MENU.X)` แล้ว `{perm.canEdit && <Button…/>}` หรือ `<PermissionActionGuard menuCode={MENU.X} action="canEdit">` + แถวใน §3
   - ระวัง: อย่าใส่ `PermissionActionGuard` ไว้ **ข้างใน** `<TooltipTrigger asChild>` / `<DropdownMenuTrigger asChild>` — ให้ครอบ Trigger ทั้งก้อนแทน
   - ถ้า handler ถูกเรียกได้จากหลายทาง (Enter key, cell click) ให้ `if (!perm.canEdit) return` ใน handler ด้วย
4. **แถวใหม่ในตาราง `menus` (DB)** → เพิ่มใน [MENUS_DB.json](MENUS_DB.json) ด้วย ตามกฎ:
   - **sortOrder:** หลักร้อย = กลุ่มเมนูหลักตามลำดับ sidebar (100 Flight · 200 Contract · 300 Invoice · 400 Report · 500 Production Planner · 600 QA · 700 HR · 800 Roster · 900 Master Data · กลุ่มใหม่ 1000, 1100…) · เลขที่เหลือ = ลำดับในกลุ่มตาม sidebar (901, 902…) · กลุ่มที่มีกลุ่มย่อยใช้หลักสิบ (QA: 610 Training → 611–614) · เมนูใหม่ใช้เลขว่างถัดไปในกลุ่ม ไม่ต้องเลื่อนเลขแถวอื่น · ห้ามซ้ำ
   - **parentId:** หน้า Role คำนวณสิทธิ์เมนูแม่จากเมนูลูก (ลูกตัวไหนได้ = แม่ได้) และแก้เมนูแม่ตรงๆ ไม่ได้ → ถ้า code ไหนต้องตั้งสิทธิ์แยก **ห้ามให้เป็นแม่-ลูกกัน** · แถวแม่เป็นแค่กลุ่ม ห้ามใช้ code ของแม่เช็คสิทธิ์ตรงๆ (เช่น `FLIGHT` เป็นแม่ของ `Flight_List` / `FLIGHT_TIMELINE` / `THF` → หน้า Flight List เช็ค `FLIGHT_LIST`) · `route` ของแถวกลุ่มไม่ถูกใช้เป็นหน้า landing
   - **menuCode:** ตัวพิมพ์ใหญ่ คั่นด้วย `_` (ไม่ใช้ช่องว่าง) ต้องตรงกับ `MENU`
5. บันทึก Audit Log ด้านล่าง

---

## Audit Log
| วันที่ | ผู้ตรวจ | ขอบเขต | ผลลัพธ์ |
|---|---|---|---|
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ตรวจทั้งโปรเจค: sidebar, route guard, ปุ่ม action ทุกหน้า | เช็คลิสต์ฉบับแรก: ✅ 12 · 🟡 11 · ❌ 17 · ⚪ 3 · ยังไม่ได้แก้โค้ด |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ทำ Phase 0–3 + สแกนซ้ำรวม `DropdownMenuItem` / `Switch` (รอบแรกตกหล่น เช่น Approve/Reject ในเมนูแถว, Edit/Delete ของ Employee Income, Instructor switch) | ✅ 36 · ⚪ 4 · `tsc` ผ่าน · test ใหม่ 11/11 ผ่าน · test เดิมที่ fail 10 ตัว (Aircraft-Engine, Authorization) fail เหมือนก่อนแก้ ไม่เกี่ยวกับงานนี้ · ยังไม่ได้ทดสอบบน browser ด้วย role จริง |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ตัด fallback `THF → FLIGHT` (ผู้ใช้ยืนยัน: THF แยกสิทธิ์จาก Flight) | ปุ่ม THF + route `/flight/thf/create` ใช้ `MENU.THF` อย่างเดียว · สิทธิ์ `FLIGHT` ไม่ให้สิทธิ์ THF แล้ว · role ไหนต้องใช้ THF ต้องตั้งสิทธิ์ `THF` ในหน้า Role · เพิ่ม test 1 ตัว |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | เทียบตาราง `menus` ใน DB (47 แถว) กับ frontend · ลบหน้า Document Generation (stub, ไม่ใช้งาน, ไม่มี code ใน DB) | DB มี code ที่ frontend ใช้ครบ · ลบ `/qa/document-generation`, เมนู sidebar, route map, `MENU.QA_DOCUMENT_GENERATION`, i18n key · code ใน DB ที่ frontend ไม่ใช้: `QA_STAFF`, `MASTER_DATA_STAFF`, `MONTHLY_FREQUENCY`, `QA_DOC_CERTIFYING_STAFF` |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | เพิ่ม code ให้หน้าที่ยังไม่มี code ของตัวเอง | `SERVICE_CATEGORY_RULES`, `QA_DASHBOARD` + route map + fallback ไป `PRODUCTION_PLANNER` / `QA` จนกว่า DB จะมี code · ต้อง INSERT ลงตาราง `menus` · เพิ่ม test 1 ตัว |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ทำ JSON ตาราง `menus` ที่ควรมีใน DB ([MENUS_DB.json](MENUS_DB.json)) | 45 แถว ตรงกับ `MENU` ทุกตัว · sortOrder แบ่งเป็นช่วงร้อยตามกลุ่ม · **THF ต้องอยู่ระดับบนสุด (parentId null)** เพราะหน้า Role คำนวณสิทธิ์เมนูแม่จากเมนูลูก (มีลูกตัวไหนได้ = แม่ได้) และแก้เมนูแม่โดยตรงไม่ได้ ถ้าย้าย THF ไปไว้ใต้ FLIGHT สิทธิ์ Flight จะถูกคำนวณจาก THF แทน · ย้าย Monitoring/Course/Scheduler/Instructor ไปไว้ใต้ `QA_MONITORING` ให้ตรงกับ sidebar |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ลบหน้า Config Version Plan (stub, ไม่ใช้งาน) | ลบ `/production-planner/config-version-plan`, เมนู sidebar, route map, `MENU.CONFIG_VERSION_PLAN`, แถวใน MENUS_DB.json (เหลือ 44 แถว, ไม่เลื่อน sortOrder ตามกฎ) · ต้องลบแถว id 46 ใน DB |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ลบหน้า Import Flight Data (stub, ไม่ใช้งาน, ไม่อยู่ใน sidebar) | ลบ `/production-planner/import-flight-data`, route map, `MENU.IMPORT_FLIGHT_DATA`, แถวใน MENUS_DB.json (เหลือ 43 แถว, ไม่เลื่อน sortOrder) · ต้องลบแถว id 23 ใน DB |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ลบหน้า Service Category Rules (stub, ไม่ใช้งาน) | ลบ `/production-planner/service-category-rules`, route map, `MENU.SERVICE_CATEGORY_RULES` + `MENU_REF`, แถวใน MENUS_DB.json (เหลือ 42 แถว) · ไม่ต้อง INSERT ใน DB แล้ว · ไม่มีหน้า stub เหลือ |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ลบหน้า QA Dashboard (ไม่ใช้งาน, ไม่อยู่ใน sidebar, ข้อมูล mock) | ลบ `/qa/dashboard` (page + css), route map, `MENU.QA_DASHBOARD` + `MENU_REF`, test, แถวใน MENUS_DB.json (เหลือ 41 แถว) · ไม่ต้อง INSERT ใน DB · `MENU_REF` เหลือ 5 ตัว ซึ่ง DB มี code หลักครบแล้ว |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | หน้า Flight List ใช้ code `FLIGHT_LIST` (DB เพิ่ม `Flight_List` ใต้ `FLIGHT`) | sidebar, route `/flight` และปุ่มใน list-table.tsx / columns.tsx เปลี่ยนจาก `MENU.FLIGHT` เป็น `MENU.FLIGHT_LIST` · `FLIGHT` เป็นเมนูแม่ (คำนวณจากลูก) ห้ามใช้เช็คสิทธิ์ตรงๆ · เพิ่ม test 1 ตัว |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ลบ fallback ใน `MENU_REF` ของ QA_COURSE_MANAGEMENT, QA_TRAINING_SCHEDULER, QA_INSTRUCTOR, MASTER_DATA_DEPARTMENT_AMO145 (DB มี code ครบแล้ว) | ทุกจุดใช้ `MENU.*` ตรงๆ · สิทธิ์ `QA_MONITORING` / `MASTER_DATA_DEPARTMENT` ไม่ให้สิทธิ์หน้าเหล่านี้แล้ว · ถ้าลบ row เหล่านี้ออกจาก DB หน้าจะเข้าไม่ได้ทันที · เหลือ `MENU_REF.QA_MONITORING_PAGE` (รอแก้ชื่อ QA Training) |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | เปลี่ยนชื่อ code QA Training ให้ตรง DB และลบ fallback ตัวสุดท้าย | `MENU.QA_MONITORING` ("QA_MONITORING") → `MENU.QA_TRAINING` ("QA_TRAINING", กลุ่ม Training ใน sidebar) · `QA_MONITORING_PAGE` ("QA_MONITORING1") → `MENU.QA_TRAINING_MONITORING` (sidebar, route `/qa/monitoring`, TrainingDetailModal) · `MENU_REF` ว่างแล้ว · row `QA_TRAINING_TRAINING` (id 16) ใน DB ไม่ได้ใช้ ควรลบ |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ตรวจซ้ำทั้งโปรเจค: `MENU` ↔ MENUS_DB.json (48 แถว) ↔ sidebar ↔ route map ↔ หน้า 45 หน้า · mutation hook 91 ตัว + ฟังก์ชัน API ที่แก้ข้อมูล 138 ตัว เทียบกับไฟล์ที่เช็คสิทธิ์ · handler ของปุ่ม action ทุกไฟล์ | ไม่พบปุ่ม/route ที่หลุด · `MENU` ทุกตัวมีใน DB · ไม่มี string literal / `MENU_REF` เหลือ · **แก้ 2 จุด:** (1) หน้า landing หลัง login ข้ามแถวกลุ่มและเช็ค route guard (`getFirstViewableRoute` + test 7 ตัว) (2) `/qa` redirect ไป `/qa/training` ที่ไม่มีอยู่ → `/qa/monitoring` · test สิทธิ์ 34/34 ผ่าน · `tsc` ผ่าน (ยกเว้น error เดิมใน aircraftEngine.completeness.test และ `.next/types` ที่ค้างจากหน้าที่ลบไป) · ยังไม่ได้ทดสอบบน browser ด้วย role จริง · ดู §4 ข้อ 8–9 |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | เมนู Master Data ไม่แสดงใน sidebar | สาเหตุ + วิธีแก้ดู §4 ข้อ 10 · ย้าย `flattenPerms` / `recalcParents` ไป `lib/permission-tree.ts` + test 3 ตัว · เอา `permCode` ออกจากเมนูกลุ่ม 6 ตัวใน `lib/menus.ts` · route map ไม่เปลี่ยน · test สิทธิ์ 37/37 ผ่าน · `tsc` ผ่าน (ยกเว้น error เดิม) · ยังไม่ได้ทดสอบบน browser · **ต้องเปิดหน้า Role แล้วกด Save ทุก role** เพื่อแก้ค่าแถวกลุ่มใน DB |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | เมนู Master Data ยังไม่แสดง — ดึง `/permission/menus/{roleId}` จาก API จริง | **สาเหตุอยู่ที่ DB:** `HR`, `ROSTER`, `MASTER_DATA`, `QA_DOC` ส่ง `children: null` · id ใน DB เลื่อนลง 1 ตั้งแต่ QA_COURSE_MANAGEMENT (ไม่มีแถว QA_TRAINING_TRAINING) แต่ `parentId` ยังใช้ค่าจาก MENUS_DB.json → แถวลูกชี้ไปที่ตัวเอง (เช่น HR_STAFF id 24 parentId 24) backend จึงตัดทิ้ง · frontend ถูกแล้ว (ไม่มี code = ไม่ให้สิทธิ์) · ต้องแก้ `parentId` ใน DB ด้วย SQL ที่อ้างอิงตาม menuCode · หลังแก้แล้วต้องตั้งสิทธิ์เมนูเหล่านี้ในหน้า Role แล้วกด Save |
| 2026-11-11 | Claude (ตามคำขอ sattaya prata) | ตรวจซ้ำทั้งโปรเจค + ดึง `/permission/menus/{roleId}` จาก API จริง | **DB แก้แล้ว:** tree ครบ 47 แถว HR / Roster / Master Data / QA Document มีลูกครบ · **พบว่าโค้ดแก้ของ §4 ข้อ 10 ไม่อยู่ใน repo** (commit 1718cf26 มีแค่ไฟล์นี้) → ใส่กลับ: `lib/permission-tree.ts` (`recalcParents` ล่างขึ้นบน + test 3 ตัว), เอา `permCode` ออกจากเมนูกลุ่ม 6 ตัวใน `lib/menus.ts` · **พบสำเนา `recalcParents` อีกจุด** ใน `user-login/components/UserFormDialog.tsx` (บั๊กเดียวกัน) → ใช้ตัวกลางร่วมกับหน้า Role · MENUS_DB.json ปรับให้ตรง DB จริง (ลบ `QA_TRAINING_TRAINING`, id 1–47) · code / route map / sidebar / ปุ่ม action ไม่พบจุดหลุด · test สิทธิ์ 37/37 ผ่าน · `tsc` ผ่าน (ยกเว้น error เดิม) · role ที่ทดสอบ: `QA_DOC_EMPLOYEE_HISTORY` และ `MASTER_DATA_USER_LOGIN` ยังเป็น false ทุก action |
| 2026-11-12 | Claude (ตามคำขอ sattaya prata) | Course Management: เพิ่มปุ่ม Template (GET `/migration/courses-template`) | อยู่ใน `PermissionActionGuard` QA_COURSE_MANAGEMENT canCreate ร่วมกับ Import / Add Course — ไม่มี canCreate จะไม่เห็นปุ่ม · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-12 | Claude (ตามคำขอ sattaya prata) | HR Staff List: เพิ่มปุ่ม Template (GET `/migration/staffs-template`) | อยู่ใน `PermissionActionGuard` HR_STAFF canCreate เดียวกับ Import Excel — ไม่มี canCreate จะไม่เห็นปุ่ม · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-13 | Claude (ตามคำขอ sattaya prata) | HR Staff Detail: เพิ่ม tab User Account (สร้างบัญชี / ดูบัญชี / เปลี่ยนรหัสผ่าน) | ใช้สิทธิ์ `MASTER_DATA_USER_LOGIN` (ไม่ใช่ HR_STAFF) เพราะเป็นการจัดการบัญชีผู้ใช้ · ผู้ใช้ดูและเปลี่ยนรหัสผ่านบัญชีตัวเองได้แม้ไม่มีสิทธิ์ · tab แสดงทุกคนที่เข้าหน้า Staff Detail ได้ · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-14 | Claude (ตามคำขอ sattaya prata) | HR Staff Detail › User Account: ต่อ API `POST /user/change-password` ตัวจริง (body `currentPassword`, `newPassword`) | API เปลี่ยนรหัสผ่านของผู้ใช้จาก token เท่านั้น → ฟอร์ม Change Password แสดงเฉพาะบัญชีของตัวเอง · **`MASTER_DATA_USER_LOGIN` canEdit ไม่ให้สิทธิ์เปลี่ยนรหัสผ่านคนอื่นใน tab นี้แล้ว** (แสดงข้อความให้ไปรีเซ็ตที่ Master Data › User Login ซึ่งยังใช้ canEdit เหมือนเดิม) · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-14 | Claude (ตามคำขอ sattaya prata) | Course Management › Training Needs Matrix: คลิกช่อง Aircraft Type เพื่อแก้ aircraft type ของ course | ใช้สิทธิ์เดียวกับช่อง role คือ `QA_COURSE_MANAGEMENT` canEdit และเฉพาะแถว Type Course · บันทึกผ่าน `POST /training/course-department-subs/requirements/upsert` โดยส่งทุก role ที่ Required ของ course นั้นพร้อม combination ชุดเดียว · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-14 | Claude (ตามคำขอ sattaya prata) | Training Needs Matrix: ช่อง role แก้ isRequired ได้ทุก course (เดิมเฉพาะ Type Course) | ใช้ `QA_COURSE_MANAGEMENT` canEdit เหมือนเดิม · course ที่ไม่ใช่ Type Course ส่ง `aircraftEngineCombinationIds: []` · ช่อง Aircraft Type ยังแก้ได้เฉพาะ Type Course · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-14 | Claude (ตามคำขอ sattaya prata) | เพิ่มเมนู Account Settings ใน dropdown โปรไฟล์ (header) → หน้าใหม่ `/account-settings` | หน้าเฉพาะบัญชีของตัวเอง (ข้อมูลจาก `GET user/{id}` ของ id ตัวเอง + `POST /user/change-password`) จึงเปิดให้ทุกคนที่ login · ไม่ใช่เมนู sidebar ไม่มี menuCode ไม่ต้องเพิ่มแถว DB / route map · ฟอร์มเปลี่ยนรหัสผ่านแยกเป็น `components/partials/auth/ChangePasswordForm.tsx` ใช้ร่วมกับ HR Staff › User Account tab |
| 2026-11-14 | Claude (ตามคำขอ sattaya prata) | เพิ่มหน้า IT Support `/it-support` + เปลี่ยน `FALLBACK_ROUTE` จาก `/flight/list` เป็น `/it-support` | ผู้ใช้ที่ role ไม่มีเมนูที่ดูได้เลย: หลัง login / เปิด root ไปหน้า IT Support (ไม่ใช่ Access Denied ที่ Flight List) · `RoutePermissionGuard`: ถ้าโดนปฏิเสธและไม่มีเมนูที่ดูได้เลย → redirect ไป IT Support, ถ้ายังมีเมนูอื่น → Access Denied พร้อมปุ่ม Contact IT Support (`?from=<path>`) · ช่องทางติดต่ออ่านจาก env `NEXT_PUBLIC_IT_SUPPORT_*` · ไม่มี menuCode ไม่ต้องเพิ่มแถว DB · test `resolveAuthRedirect` +1 |
| 2026-11-15 | Claude (ตามคำขอ sattaya prata) | HR Staff Detail › User Account: Create User Account เช็ค email ก่อน (`POST /master/users-check`, fallback `Users-list`) | ไม่มีบัญชี → ฟอร์ม Add New User เดิม (canCreate) · มีบัญชีที่ยังไม่ผูก Employee → ปุ่ม Link Account อัปเดตบัญชีเดิม จึงต้องมี `MASTER_DATA_USER_LOGIN` **canEdit** เพิ่ม (ไม่มีจะเห็นข้อความแจ้งและปุ่มกดไม่ได้) · ผูกกับพนักงานอื่นแล้ว → แจ้งเตือนเท่านั้น · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-15 | Claude (ตามคำขอ sattaya prata) | Course Management: เพิ่มปุ่ม Export (POST `/migration/courses-export`) | ใช้ `PermissionActionGuard` QA_COURSE_MANAGEMENT **canExport** แยกจากกลุ่ม canCreate (Template / Import / Add) · role ที่มีแค่ canView + canExport เห็นเฉพาะปุ่ม Export · staging ตอนนี้ตอบ POST เป็น 405 และรองรับแค่ GET → frontend ลอง GET ต่อเมื่อได้ 405 · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-15 | Claude (ตามคำขอ sattaya prata) | HR Staff List: เพิ่มปุ่ม Export (POST `/migration/staffs-export`) | ใช้ `PermissionActionGuard` HR_STAFF **canExport** แยกจาก canCreate (Template / Import Excel / New Staff) · staging ตอนนี้ตอบ POST เป็น 405 และรองรับแค่ GET → frontend ลอง GET ต่อเมื่อได้ 405 · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-15 | Claude (ตามคำขอ sattaya prata) | QA Document › Staff Records: เพิ่มเมนู Work Experience → Preview Maintenance Experiences Logbook Records (A4 แนวนอน, `POST /staffs/maintenance-experiences/logbook-records/list`) | ใช้สิทธิ์เดิมของหน้า `QA_DOC_WORK_EXPERIENCE` · ปุ่ม Print / PDF อยู่ใต้ canExport เหมือน Preview อื่นในหน้า · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-17 | Claude (ตามคำขอ sattaya prata) | Master Data: เพิ่มกลุ่ม Training › Venues (`/master-data/training-venues`, API `/master/trainingVenues/*`) | code ใหม่ `MASTER_DATA_TRAINING_VENUE` ใน `MENU` · sidebar `permCode` · route map (ก่อน prefix `/master-data`) · ปุ่ม Add ใช้ `PermissionActionGuard` canCreate, Edit/Delete ในเมนูแถวใช้ `perm.canEdit` / `perm.canDelete` + เช็คใน handler · **ต้องเพิ่มแถว DB:** `MASTER_TRAINING` (id 48, parent 34, sortOrder 950, กลุ่มเท่านั้น) และ `MASTER_DATA_TRAINING_VENUE` (id 49, parent 48, sortOrder 951) แล้วตั้งสิทธิ์ในหน้า Role · ถ้ายังไม่มีแถวใน DB หน้านี้จะเข้าไม่ได้สำหรับทุกคน · test สิทธิ์ 35/35 ผ่าน · `tsc` ไม่มี error ใหม่ |
| 2026-11-17 | Claude (ตามคำขอ sattaya prata) | Role & Permission: เพิ่มหน้า Permission Menu (`/master-data/permission-menu`, API `/menu/list`, `/menu/byid/{id}`, `/menu/upsert`) จัดการเมนูในตาราง menus + ลากเรียง / แก้ sortOrder อิสระ | ใช้ `MENU.MASTER_DATA_ROLE` ทั้งหน้า (ถ้าใช้ code ใหม่จะต้องเพิ่มแถว DB ก่อนถึงจะเข้าได้) · sidebar `permCode` + route map (ก่อน prefix `/master-data`) · Add ใช้ canCreate, Edit/ลากเรียง/Save Order ใช้ canEdit + เช็คใน handler · ไม่มีปุ่ม Delete (API ไม่มี) ใช้ Active toggle แทน · ไม่ต้องแก้ DB · test สิทธิ์ผ่าน · `tsc` ไม่มี error ใหม่ |
| 2026-11-17 | Claude (ตามคำขอ sattaya prata) | Permission Menu: Sort Order เป็นแบบแสดงอย่างเดียว · ซ่อนคอลัมน์ Code · ลากย้ายเมนูแล้ว sub menu ถูกเลื่อนเลขตาม parent | ไม่มีปุ่มหรือ route ใหม่ สิทธิ์เหมือนเดิม (canEdit สำหรับลาก / Save Order) · ไม่ต้องแก้ DB |
| 2026-11-17 | Claude (ตามคำขอ sattaya prata) | Sidebar เรียงตาม sortOrder ใน DB (`lib/sidebar-order.ts` ใช้ใน `useFilteredMenuList`) + refresh permission หลังบันทึกในหน้า Permission Menu · แก้ bug ฟอร์ม Parent Menu ที่ส่ง `parentId: 0` | bug ทำให้แถว `MASTER_DATA_ROLE` (id 47) ถูกบันทึกเป็น parent 0 / sortOrder 1 → หลุดจาก `/permission/menus` ทำให้เมนู Role หายและหน้า Role / Permission Menu ขึ้น Access Denied · แก้ข้อมูลกลับเป็น parent 44 / sortOrder 953 แล้ว (ผู้ใช้อนุมัติ) · โครงสร้าง sidebar ยังมาจาก `lib/menus.ts` เปลี่ยนแค่ลำดับ |
| 2026-11-19 | Claude (ตามคำขอ sattaya prata) | เพิ่มเมนู My Profile ใน dropdown โปรไฟล์ (header) → หน้าใหม่ `/profile` แสดงเฉพาะบัญชีที่ผูกพนักงาน · คนที่ไม่มีเมนูที่ดูได้เลยแต่ผูกพนักงานแล้ว → หลัง login / root / Access Denied ไปหน้า `/profile` แทน IT Support | แยกเนื้อหาหน้า Staff Detail เป็น `StaffProfileView` ใช้ร่วมกัน (`/hr/staff/[id]` เหมือนเดิม) · `/profile` ไม่อยู่ใน route map (ทุกคนที่ login เข้าได้) ปุ่มแก้ไขยังผูก HR_STAFF · `auth.provider` map `staffId` จาก localStorage ด้วย (เดิมหายหลัง refresh) · ไม่มี menuCode ไม่ต้องเพิ่มแถว DB · test `resolveAuthRedirect` +3 · ⚠️ ถ้า API `staff/byid` ฝั่ง backend เช็คสิทธิ์ HR ผู้ใช้ที่ไม่มีสิทธิ์จะโหลดโปรไฟล์ไม่ได้ |
| 2026-11-19 | Claude (ตามคำขอ sattaya prata) | `/profile`: ให้เจ้าของแก้โปรไฟล์ตัวเองได้ — รูปโปรไฟล์, Documents, AMEL Attachment, Contact (Email แก้ไม่ได้), Logbook Records | `StaffProfileView` รับ `isSelf` → `SelfProfileContext` · ส่วนที่ระบุใช้ `perm.X \|\| isSelf` ส่วนอื่นยังผูก HR_STAFF · Contact: ช่อง Email disabled + ตอนบันทึกส่ง email เดิมจาก API (เฉพาะคนที่ไม่มี HR_STAFF canEdit) · หน้า `/hr/staff/[id]` ไม่เปลี่ยน · ไม่มี menuCode ไม่ต้องเพิ่มแถว DB · ⚠️ API upsert / upload / logbook ฝั่ง backend ต้องยอมให้ผู้ใช้แก้ข้อมูลของ staffId ตัวเองด้วย |
| 2026-11-23 | Claude (ตามคำขอ sattaya prata) | Flight List / Invoice THF Document: ซ่อนปุ่ม "..." ในแถวเมื่อผู้ใช้ไม่มีสิทธิ์รายการไหนในเมนูเลย (เดิมเปิดแล้วเจอเมนูว่าง) | ย้าย dropdown ไปเป็น component `FlightActionsMenu` ใน columns.tsx · เช็คสิทธิ์รายการด้วย `useMenuPermission` (FLIGHT_LIST / THF) แทน `PermissionActionGuard` · เงื่อนไขสิทธิ์แต่ละรายการเหมือนเดิม · ไม่มี menuCode ใหม่ ไม่ต้องเพิ่มแถว DB |
| 2026-11-25 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document: เพิ่มเมนู Lock THF ในแถวสถานะ MAPPED · แถว LOCKED ซ่อน Create Pre-Invoice / Request Revision และเลือกแถวไม่ได้ | Lock THF ใช้ `MENU.INVOICE` canEdit (ไม่ส่ง handler ถ้าไม่มีสิทธิ์) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องเพิ่มแถว DB · ⚠️ รอ backend สร้าง `POST /lineMaintenances/{id}/lock` · `tsc` ไม่มี error ใหม่ · ยังไม่ได้ทดสอบบน browser |
| 2026-11-25 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document: เปลี่ยนชื่อปุ่ม Create Pre-Invoice เป็น Create Invoice (เมนูแถว, ปุ่ม bulk, ข้อความแจ้งผล) | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Lock THF: เปลี่ยนไปเรียก `POST /lineMaintenances/{id}/locked` (ไม่มี request body) | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canEdit) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · ❓ request ไม่มีชื่อผู้ล็อก backend ต้องอ่านจาก token และเช็คสิทธิ์ซ้ำ |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Flight List: แถวสถานะ LOCKED ซ่อน Request Edit, Edit Flight, Cancel Flight | เงื่อนไขสิทธิ์เดิม เพิ่มเงื่อนไขสถานะ `mappingStatus` · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · ⚠️ Edit Flight จาก Flight Roster และ Flight Timeline ยังไม่ได้ซ่อน · ❓ backend ต้องปฏิเสธการแก้ไข / ยกเลิก / ขอปลดล็อกของ THF ที่ LOCKED ด้วย |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Flight Roster / Flight Timeline: แถว LOCKED ซ่อน Edit Flight และปิดการแก้ในช่อง (STA / ETA / STD / CS / MECH / Check / Remarks) · Flight List: แถว LOCKED แสดงปุ่ม Send Email | เงื่อนไขสิทธิ์เดิม เพิ่มเงื่อนไขสถานะ LOCKED · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · ❓ backend ต้องปฏิเสธการแก้ flight ของ THF ที่ LOCKED ด้วย |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Flight List: แถว LOCKED (รวมกรณี API ส่งมาแค่ `state: locked`) ซ่อน Edit THF, กด Delete ไม่ได้ และเลือกลบหลายรายการไม่ได้ | เงื่อนไขสิทธิ์เดิม เพิ่มเงื่อนไขสถานะ LOCKED · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | ฟอร์ม THF ขั้น Attach File: ซ่อนปุ่ม Draft เมื่อ THF อยู่สถานะ Revision Required (ชั่วคราว เพราะการบันทึกไฟล์แนบเปลี่ยนสถานะที่ server) | สิทธิ์เหมือนเดิม (THF canEdit) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · นำปุ่มกลับเมื่อ backend ไม่เปลี่ยนสถานะใน `attachfile-other` |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Lock THF: ดึงสถานะล่าสุดจาก API ก่อนส่งคำสั่ง ถ้าไม่ใช่ MAPPED หรือมีคำขอปลดล็อก / ส่งกลับแก้ไข จะแจ้ง error และไม่ล็อก | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canEdit) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · ❓ server ยังไม่ตรวจสถานะเอง |
| 2026-11-26 | Claude (ตามคำขอ sattaya prata) | Invoice › Pre-Invoice: เพิ่มคอลัมน์ Action มีเมนู Audit และ Lock THF | Audit ไม่ต้องมีสิทธิ์เพิ่ม (ใช้สิทธิ์เข้าหน้า, อ่านอย่างเดียว) · Lock THF ใช้ `MENU.INVOICE` canEdit กดได้เฉพาะแถว MAPPED เหมือน THF Document แถว LOCKED แสดงเมนูแบบกดไม่ได้ · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-11-28 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice: เรียก pre-check ก่อน และเพิ่มหน้าต่างเลือก Engineer / Mechanic (บันทึกด้วย `update-serviceTypeRole` แล้วจึง mapping) · Pre-Invoice และ Export เพิ่มคอลัมน์ Role | ใช้ `MENU.INVOICE` canCreate เดิม · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องเช็คสิทธิ์ของ `pre-check` / `update-serviceTypeRole` และปฏิเสธการเปลี่ยน role ของ THF ที่ LOCKED · ยังไม่ได้ทดสอบกับ API staging |
| 2026-11-28 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice › หน้าต่างเลือก role: ดึงสถานะล่าสุดของทุก THF ก่อนบันทึก ถ้ามีใบที่ LOCKED / รอปลดล็อก / ถูกส่งกลับแก้ไข หรือยืนยันสถานะไม่ได้ จะไม่บันทึก role และไม่ mapping | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ ทดสอบบน staging แล้วพบว่า `update-serviceTypeRole` ยังแก้ THF ที่ LOCKED ได้ backend ต้องปฏิเสธเอง |
| 2026-11-28 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice: ใช้ผล pre-check ใหม่ ถาม role เฉพาะ THF ที่มี Standby / On-Call และต้องเลือก · หน้าต่างแสดง Rate และปิดตัวเลือกที่ไม่มี Rate · เตือนเมื่อพบหลาย Contract | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มีเมนู ปุ่ม action, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-11-28 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice: ถ้า Contract มี Rate role เดียว (ครบทั้ง Standby และ On-Call) ระบบบันทึก role ลง THF ให้อัตโนมัติแล้ว mapping ต่อ โดยเช็กสถานะล่าสุดก่อนบันทึกและแจ้งผู้ใช้ | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) เป็นผลจากปุ่ม Create Invoice เดิม · ไม่มีเมนู ปุ่ม, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องเช็คสิทธิ์ `update-serviceTypeRole` ซ้ำ |
| 2026-11-28 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice › หน้าต่างเลือก role: เตือนเมื่อ role ที่เลือกไม่มี Rate ของบริการที่ THF มี และต้องติ๊กยอมรับก่อนสร้าง Invoice (อ่านบริการจาก `GET /lineMaintenances/flightInfo/{id}`) | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มีเมนู ปุ่ม action, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-11-29 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice › หน้าต่างเลือก role: แสดง Rate เป็นตาราง Standby / On-Call แยกคอลัมน์ Engineer / Mechanic พร้อมสกุลเงินของ Contract (อ่านจาก `GET /contract/byid/{id}`) และเปลี่ยนข้อความช่องติ๊กยืนยัน | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มีเมนู ปุ่ม action, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ ยังไม่ยืนยันว่า `contract/byid` ฝั่ง server อนุญาตผู้ใช้ที่ไม่มีสิทธิ์ Contract ถ้าไม่อนุญาต หน้าต่างแสดง `Currency unavailable` และยังสร้าง Invoice ได้ |
| 2026-11-29 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice หลาย THF: หน้าต่างเลือก role แบ่งกลุ่ม Choose a role / Cannot be invoiced / Ready · เพิ่มปุ่ม Skip this THF (ไม่สร้าง Invoice ใบนั้นในรอบนี้) · THF ที่ไม่มี Contract หรือไม่มี Rate ถูกแยกออกเอง · role ที่มี Rate เฉพาะบริการที่ THF ไม่มีถือว่าใช้ไม่ได้ | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) ปุ่มใหม่อยู่ในหน้าต่างที่เปิดได้จาก Create Invoice เท่านั้น และไม่เขียนข้อมูลเอง · ไม่มีเมนู, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-02 | Claude (ตามคำขอ sattaya prata) | Flight List: กดไอคอนสถานะ THF ในแถวแล้วเปิด Preview THF (หน้าต่างเดียวกับเมนู "..." › Preview THF) | ใช้สิทธิ์เดียวกับเมนู Preview THF (`MENU.THF` canView) · ไม่มีเมนู, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-04 | Claude (ตามคำขอ sattaya prata) | Invoice › Pre-Invoice: เพิ่มปุ่มไอคอน Columns (ข้างปุ่ม Export มี tooltip) เปิด/ปิดคอลัมน์ที่แสดง (Total และ Action แสดงเสมอ) จำค่าไว้ใน localStorage ของเบราว์เซอร์ · เพิ่มคอลัมน์ THF Number, STA(Local), STD(Local) | ไม่ต้องมีสิทธิ์เพิ่ม (ใช้สิทธิ์เข้าหน้า `MENU.INVOICE` canView) เพราะเปลี่ยนแค่การแสดงผล ไม่เรียก API · ไม่มีเมนู, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-04 | Claude (ตามคำขอ sattaya prata) | Invoice › Pre-Invoice: เพิ่มเมนูแถว Preview THF (ใช้ `PreviewThfModal` เดิม เปิดจาก `lineMaintenanceObj.flightInfosId`) | ใช้ `MENU.THF` canView เหมือน Preview THF ใน Flight List · ซ่อนเมนูถ้าไม่มีสิทธิ์หรือแถวไม่มี flightInfosId · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-06 | Claude (ตามคำขอ sattaya prata) | Contract: เพิ่มเมนูแถว View Log และหน้า Contract Log (`/contract/log`) แสดงประวัติการแก้ไขจาก `POST /contract/contractLogList` จับคู่ log `old` / `new` เป็นการบันทึก 1 ครั้ง แสดงค่าก่อน / หลังของสัญญาและ rate | ใช้สิทธิ์เข้าหน้า `MENU.CONTRACT` canView (route `/contract` เป็น prefix ครอบหน้าใหม่) · อ่านอย่างเดียว ไม่มี menuCode หรือ sidebar ใหม่ ไม่ต้องแก้ DB · ❓ backend ต้องเช็คสิทธิ์ของ `contractLogList` เอง |
| 2026-12-07 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 0 (branch `feat/roster-platform`): โครงเมนู Roster ใหม่ 7 กลุ่ม, route และหน้า placeholder ของทุกหน้าใหม่ | menuCode ใหม่ 11 ตัว (`ROSTER_TODAY`, `ROSTER_MY_WORK`, `ROSTER_SCHEDULE`, `ROSTER_AUTO_ROSTER`, `ROSTER_PUBLISH`, `ROSTER_REQUESTS`, `ROSTER_QUALIFICATIONS`, `ROSTER_REPORTS`, `ROSTER_AUDIT_LOG`, `ROSTER_SETTINGS`, `ROSTER_ROLES`) + กลุ่ม 5 ตัว (`ROSTER_OVERVIEW`, `ROSTER_OPERATIONS`, `ROSTER_STAFF`, `ROSTER_REPORTING`, `ROSTER_SETUP` · ห้ามเช็คตรง) · route map ครบทุก route ใหม่ · route เพิ่มตัวเลือก `anyOf` (หน้าโปรไฟล์เปิดได้จาก 3 เมนู) + test · `FLIGHT_ROSTER`, `CERTIFYING_STAFF`, `MECH_STAFF`, `AIRCRAFT_TYPE_SUMMARY` ย้าย `parentId` ไปกลุ่มใหม่ เลข sortOrder เดิม · **ต้อง INSERT / UPDATE DB** ตาม `documents/roster-platform/sql/01-roster-platform-menus.sql` (อ้างอิง menuCode) แล้ว Save หน้า Role · ⚠️ เพราะเลขเดิม 801–805 ไม่เปลี่ยน sidebar จะเรียงกลุ่ม Roster → Staff → Manpower ก่อน Overview |
| 2026-12-07 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 1: หน้า Flight Roster (New) และ Today | ปุ่มเขียนข้อมูลเช็คสิทธิ์เมนู **และ** บทบาท × สถานี (§3.8) · ไม่มี menuCode หรือ route ใหม่ · Today ยังต้องรัน SQL ของขั้น 0 ก่อนจึงเข้าได้ |
| 2026-12-07 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 2: หน้า Work Schedule (`/roster/schedule`) และ Draft & Publish (`/roster/publish`) | ปุ่มเขียนข้อมูลเช็คสิทธิ์เมนู **และ** สิทธิ์จาก server / บทบาท × สถานี (§3.8) · ไม่มี menuCode หรือ route ใหม่ · ต้องรัน SQL ของขั้น 0 ก่อนจึงเข้าได้ |
| 2026-12-07 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 3: หน้า Requests & Events (`/roster/requests`) และ My Work (`/roster/my-work`) · เพิ่มเมนูใหม่ 16 ตัวใน **staging** ผ่านหน้า Permission Menu (49 → 65) | ปุ่มเขียนข้อมูลตาม §3.8 · ไม่มี menuCode หรือ route ใหม่ในโค้ด · staging: เมนูเดิมไม่ย้าย, sortOrder ที่หน้าเว็บตั้งให้คือ 806–813 ไม่ตรงกับ 810–872 ใน MENUS_DB.json, role `admin` ได้สิทธิ์ครบทุกปุ่มทุกเมนู (View, Create, Edit, Delete, Export) · role อื่นยังไม่ได้สิทธิ์ · production: รัน `documents/roster-platform/sql/01-roster-platform-menus.sql` (รันซ้ำได้) แล้วตั้งสิทธิ์ในหน้า Role |
| 2026-12-08 | Claude (ตามคำขอ sattaya prata) | Invoice › Draft-Invoice: กดแท็บแล้วเปิดหน้าต่าง Draft Invoice Preview แทนตาราง · ย้ายปุ่ม Print เข้าไปในหน้าต่าง · เอาคอลัมน์ Retention Fee ออก | สิทธิ์เหมือนเดิม (ดู = สิทธิ์เข้าหน้า, Print = `MENU.INVOICE` canExport) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-08 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 4: หน้า Settings 9 หน้า (`/roster/settings/*`) และ Roles & Access (`/roster/settings/roles`) | ปุ่มเขียนข้อมูลเช็คสิทธิ์เมนู **และ** บทบาท × สถานี / สิทธิ์จาก server (§3.8) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-12-08 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 5: หน้า Certifying Staff และ Mech Staff แบบใหม่, Qualification Tracking (`/roster/qualifications`), Staff Profile (`/roster/staff/[staffId]`) | ปุ่มตาม §3.8 · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB · Certifying / Mech Staff ที่ใช้งานจริงยังเป็นหน้าเดิม จนกว่าจะตั้ง `NEXT_PUBLIC_ROSTER_STAFF=1` (หรือ `NEXT_PUBLIC_ROSTER_MOCK=1`) · เติม `?live=1` เพื่อดูหน้าเดิม |
| 2026-12-08 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 6: รายงาน 5 หน้า, OT รายคนรายเดือน และ Audit Log (`/roster/reports/*`) | ปุ่มตาม §3.8 · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB |
| 2026-12-08 | Claude (ตามคำขอ sattaya prata) | Roster Platform ขั้น 7: Auto-roster, Settings › Countries, Manpower Planning แบบใหม่ และหน้า Import Production Plan (`/roster/manpower/planning/production-plan`) | ปุ่มตาม §3.8 · ไม่มี menuCode ใหม่ ไม่ต้องแก้ DB · หน้า Import ใช้ `MENU.MANPOWER_ANALYSIS` ผ่าน route prefix เดิม · Manpower Planning ที่ใช้งานจริงยังเป็นหน้าเดิม จนกว่าจะตั้ง `NEXT_PUBLIC_ROSTER_MANPOWER=1` (หรือ `NEXT_PUBLIC_ROSTER_MOCK=1`) · เติม `?live=1` เพื่อดูหน้าเดิม |
| 2026-12-10 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document: เมื่อติ๊ก Select all เพิ่มปุ่ม Create Invoice All (จำนวนทั้งหมดของผลค้นหา) เรียก `mapping-contracts-create-all` · ปุ่มเดิมแสดงจำนวนที่เลือก Create Invoice (n) | ใช้ `MENU.INVOICE` canCreate เดิม · ไม่มีเมนู, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องเช็คสิทธิ์และข้าม THF ที่ LOCKED / ถูกส่งกลับแก้ไขเอง |
| 2026-12-11 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document: เพิ่ม filter Mapping Status (เลือกได้หลายค่า จาก `GET /master/MappingStatuses`) ใช้กับรายการและ Create Invoice All | สิทธิ์เหมือนเดิม (ดู = สิทธิ์เข้าหน้า, Create Invoice All = `MENU.INVOICE` canCreate) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-11 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice All: ตรวจทุกหน้าของผลค้นหาก่อน ถ้ามี THF ที่ LOCKED จะไม่สร้าง Invoice และแจ้งให้ filter Status ใหม่ | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มีเมนู ปุ่ม, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องปฏิเสธ THF ที่ LOCKED เองด้วย |
| 2026-12-11 | Claude (ตามคำขอ sattaya prata) | Invoice › THF Document › Create Invoice All: ซ่อนปุ่มและแสดงแถบแจ้งให้ filter Status ใหม่ เมื่อผลค้นหามี THF ที่ LOCKED | สิทธิ์เหมือนเดิม (`MENU.INVOICE` canCreate) · ไม่มีเมนู ปุ่ม, menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar |
| 2026-12-11 | Claude (ตามคำขอ sattaya prata) | Invoice › Pre-Invoice: เพิ่มเมนูแถว Edit Price แก้ได้เฉพาะราคา อ่านจาก `GET /contract/pre-invoice/byid/{id}` บันทึกด้วย `POST /contract/pre-invoice/update` | ใช้ `MENU.INVOICE` canEdit · THF ที่ LOCKED แก้ไม่ได้ (เช็กสถานะล่าสุดก่อนบันทึก) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องเช็คสิทธิ์และปฏิเสธ THF ที่ LOCKED เอง |
| 2026-12-11 | Claude (ตามคำขอ sattaya prata) | Invoice › Pre-Invoice › Audit: เพิ่มแท็บ Overwrite Log แสดงค่าก่อน / หลังการแก้ไขแต่ละครั้งจาก `GET /contract/pre-invoice/log/byid/{preInvoiceId}` | สิทธิ์เหมือนเดิม (สิทธิ์เข้าหน้า, อ่านอย่างเดียว) · ไม่มี menuCode หรือ route ใหม่ ไม่ต้องแก้ DB หรือ sidebar · ❓ backend ต้องเช็คสิทธิ์ของ log เอง |
| 2026-12-12 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization: เพิ่มเมนู Staff Unit, Position Level, Position Level (AMO145) ใช้ API `/master/staffUnits`, `/master/staffDepartmentPositionLevels`, `/master/staffDepartmentPositionLevelAmo145s` (listdata / byid / upsert / delete) | menuCode ใหม่ 3 ตัวใน `MENU` + sidebar `permCode` + route map (`position-level-amo145` อยู่ก่อน `position-level`) + ปุ่มทุกปุ่มใช้ code ของเมนูตัวเอง · ต้อง INSERT ลงตาราง `menus` 3 แถว (MENUS_DB.json id 50–52, parentId 35, sortOrder 914–916) และตั้งสิทธิ์ใน Role ก่อน ผู้ใช้จึงจะเห็นเมนู · test permission 41/41 ผ่าน · ยังไม่ได้ทดสอบบน browser · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | เพิ่มแถว `menus` ของ Staff Unit, Position Level, Position Level (AMO145) ใน DB staging ผ่านหน้า Permission Menu และให้สิทธิ์ครบ 5 ช่องกับ role admin | ใต้ Organization, sortOrder 914–916 · สิทธิ์เมนูอื่นของ admin ไม่เปลี่ยน · เปิดทั้ง 3 หน้าบน browser โหลดข้อมูลได้ · role อื่นและ production ยังไม่ได้ทำ |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | Master Data: เพิ่มกลุ่ม HR (Career Track, Job Grade, National Type ใช้ API `/master/staffCareerTracks`, `/master/staffJobGrades`, `/master/staffNationalTypes`) และ Organization › Department Mapping (`/staffs/department-mappings`) | menuCode ใหม่ 4 ตัวใน `MENU` + sidebar `permCode` + route map + ปุ่มทุกปุ่มใช้ code ของเมนูตัวเอง · ต้องเพิ่มแถว `menus` 5 แถว (MENUS_DB.json id 53–57, รวมแถวกลุ่ม `MASTER_HR`) และตั้งสิทธิ์ใน Role ก่อน ผู้ใช้จึงจะเห็นเมนู · ยังไม่ได้ทดสอบบน browser · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | เพิ่มแถว `menus` ของ Department Mapping, กลุ่ม HR, Career Track, Job Grade, National Type ใน DB staging ผ่านหน้า Permission Menu และให้สิทธิ์ครบ 5 ช่องกับ role admin | Department Mapping sortOrder 917 · กลุ่ม HR ใน staging ได้ 951–954 ที่ระบบกำหนดให้เอง (MENUS_DB.json วางไว้ 960–963) · สิทธิ์เมนูอื่นของ admin ไม่เปลี่ยน · ทดสอบ Add / Edit / Delete ทั้ง 4 หน้าบน browser ผ่าน และลบแถวทดสอบออกหมดแล้ว · role อื่นและ production ยังไม่ได้ทำ |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | ให้สิทธิ์ Staff Unit, Position Level, Position Level (AMO145), Department Mapping, Career Track, Job Grade, National Type กับ role อื่นใน staging ตามสิทธิ์เดิมของกลุ่ม Organization | Human Resource ครบ 5 ช่อง · Artificial Intelligence เฉพาะ canView · อีก 8 role ไม่เปลี่ยน · reload แล้วค่าถูกบันทึก · ยังไม่ได้ทดสอบด้วยบัญชีของ role เหล่านี้ · production ยังไม่ได้ทำ |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | Department Mapping: เพิ่มปุ่ม Organization Chart เปิดดูผังองค์กร (แท็บ Company และ AMO145) | ดูอย่างเดียว ใช้ข้อมูลที่หน้าโหลดอยู่แล้ว ไม่เรียก API ใหม่ · ใช้ canView ของ Department Mapping เดิม ไม่มี menuCode, แถว `menus` หรือ route ใหม่ · กดตำแหน่งในผังเปิด dialog View เดิม |
| 2026-12-14 | Claude (ตามคำขอ sattaya prata) | Department Mapping › Organization Chart: เพิ่มปุ่ม Export PDF | ใช้ canExport ของ Department Mapping เดิม ไม่มี menuCode, แถว `menus` หรือ route ใหม่ · สร้างไฟล์ใน browser ไม่เรียก API ใหม่ · staging: admin และ Human Resource มี canExport แล้ว · Artificial Intelligence มีเฉพาะ canView จึงไม่เห็นปุ่ม |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Master Data › HR: เพิ่ม Employment Status (`/master-data/employment-status`, API `/master/staffEmploymentStatuses`) และช่อง Employment Status ในหน้า Staff (New Staff, Edit Employment, Profile, Import Excel) | menuCode ใหม่ `MASTER_DATA_EMPLOYMENT_STATUS` · sidebar มี permCode · route map มีแล้ว · ปุ่ม Add / Edit / Delete ใช้ `CodeNameMasterPage` ร่วมกับ HR master อื่น · เพิ่มใน DB staging ผ่าน `POST /menu/upsert` แล้ว: id 74, parentId 70 (MASTER_HR บน staging), sortOrder 955 · ให้สิทธิ์ role admin (id 1) และ Human Resource (id 11, เหมือน HR master อื่น) ครบทุกปุ่ม ส่วน role อื่นยังไม่ได้ให้ · หมายเหตุ: id ใน MENUS_DB.json ไม่ตรงกับ staging (staging ใช้ id 54–58 กับเมนู Roster และ HR อยู่ที่ id 70–74) · ช่องในหน้า Staff ใช้สิทธิ์ของหน้า Staff เดิม · permission tests ผ่าน |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization: เอาเมนู Department Manager Mapping (`/master-data/manager-mapping`) ออก เพราะไม่ได้ใช้งานแล้ว | ลบหน้า, `MENU.MASTER_DATA_MANAGER_MAPPING`, sidebar, route map, คำแปล และ API/hook ของ department chiefs (`/master/staff-department-chiefs`) ที่ใช้แค่หน้านี้ · ไม่มีหน้าอื่นอ้างถึง · ลบแถว `menus` id 38 บน DB staging แล้วด้วย `POST /menu/delete` (หายจาก menu list และ permission tree ของ role แล้ว) และเอาออกจาก MENUS_DB.json · production ยังต้องลบแถวนี้แยก · permission tests ผ่าน |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization: เปลี่ยนชื่อเมนู Department → **Company** และ Department (AMO145) → **AMO145** · หัวข้อหน้าเป็น "Company · Department & Position" และ "AMO145 · Department & Position" | เปลี่ยนชื่ออย่างเดียว menuCode, route และปุ่มเหมือนเดิม · ชื่อในตาราง `menus` (id 36, 37) ที่หน้า Role แสดงต้องแก้แยก |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization: เปลี่ยนชื่อ Department Mapping → **Organization Chart** และย้ายขึ้นเป็นเมนูแรกของกลุ่ม · ปุ่มเปิดผังในหน้าเปลี่ยนเป็น "View Chart" | เปลี่ยนชื่อและลำดับใน sidebar อย่างเดียว menuCode, route และปุ่มเหมือนเดิม · sortOrder ในตาราง `menus` ยังไม่ได้ขยับ (ลำดับในหน้า Role จะยังเป็นแบบเดิม) และชื่อในตาราง `menus` ต้องแก้แยก |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization: ออกแบบใหม่ให้ไม่ซ้ำซ้อน · sidebar เหลือ 3 เมนู: Organization Chart (แรก), Company, AMO145 · หน้า Company / AMO145 ใหม่เป็นแท็บ Departments / Positions / Levels (/ Units) ใช้ API by-id ใหม่ `/master/staff-departments/{id}` และ `/master/staffDepartmentAmo145s/{id}` (`staffDepartmentMappings`) แสดงตำแหน่งในแผนก ดูอย่างเดียว · การผูก position เข้าแผนกทำที่ Organization Chart ที่เดียว · คอลัมน์ Used In และปุ่มเปิด Organization Chart แบบกรอง (`?field=&id=&label=`) · Organization Chart: เลือก Department แล้วไม่ล้าง Position อีก (backend เอา department ออกจาก position แล้ว) | menuCode และ route map เหมือนเดิม · แท็บ Levels / Units ใช้ code เดิม (STAFF_UNIT, POSITION_LEVEL, POSITION_LEVEL_AMO145) และซ่อนถ้าไม่มี canView · route เก่า 3 ตัว redirect ไปแท็บ · DB staging (`POST /menu/upsert`): id 69 ชื่อ "Organization Chart" sortOrder 910, id 36 "Company", id 37 "AMO145" (ตรวจด้วย `/menu/list` แล้ว) · แถว id 66–68 ยังอยู่ (ใช้เก็บสิทธิ์ของแท็บ) ชื่อยังเดิม · production ยังไม่ได้แก้ · tsc ไม่มี error ใหม่ · permission tests 38/38 ผ่าน · ทดสอบบน browser แล้ว |
| 2026-12-15 | Claude (ตามคำขอ sattaya prata) | Company › Departments: เพิ่มส่วน Department Chiefs (หัวหน้าแผนก หลายคนต่อแผนกได้) ใช้ API `/master/staff-department-chiefs` (list / upsert / delete) · ชื่อ chief แสดงใต้ชื่อแผนกในรายการซ้าย · เลือก staff จากรายชื่อ staff ที่ active · แผนกที่มี chief ลบไม่ได้จนกว่าจะเอา chief ออก | ไม่มี menuCode, แถว `menus` หรือ route ใหม่ ใช้ MASTER_DATA_DEPARTMENT (Add = canCreate, Remove = canDelete) · AMO145 ไม่มี chief (API ผูกแค่ `staffDepartmentId`) · ทดสอบบน staging: เพิ่มแล้วเอาออก ข้อมูล chief กลับเป็น 0 แถว · tsc ไม่มี error ใหม่ |
| 2026-12-16 | Claude (ตามคำขอ sattaya prata) | `MENUS_DB.json` บน `test/roster-platform`: ย้าย id ของแถว Roster ใหม่ 16 แถว จาก 50–65 เป็น **75–90** เพราะซ้ำกับแถว Organization / HR (50–58) หลัง merge main | เปลี่ยนแค่ id และ `parentId` ที่ชี้ไปหาแถวเหล่านี้ (`FLIGHT_ROSTER` → 78, `CERTIFYING_STAFF` / `MECH_STAFF` / `AIRCRAFT_TYPE_SUMMARY` → 83) · menuCode, ชื่อ, route, sortOrder เหมือนเดิม · ไม่มี id ซ้ำ ไม่มี parentId ที่ชี้ไปหาแถวที่ไม่มีอยู่ · `documents/roster-platform/sql/01-roster-platform-menus.sql` หา parent ด้วย menuCode จึงไม่ต้องแก้ · id ในไฟล์นี้ยังไม่ตรงกับ DB staging / production เหมือนเดิม |
| 2026-12-16 | Claude (ตามคำขอ sattaya prata) | HR › Staff List: เพิ่ม Delete ในเมนู Action ของแต่ละแถว · มี dialog ยืนยัน · เรียก `POST /master/staff-management/delete` (`{ id, userName }`) แล้วโหลดรายการใหม่ | ไม่มี menuCode, แถว `menus` หรือ route ใหม่ ใช้ HR_STAFF canDelete · tsc ไม่มี error ใหม่ · unit test `deleteStaff` + permission tests ผ่าน (51/51) · ยังไม่ได้ทดสอบบน browser |
| 2026-12-16 | Claude (ตามคำขอ sattaya prata) | HR › Staff Detail: เพิ่มปุ่ม Delete มุมขวาบน ลบแล้วกลับไป Staff List · ย้าย dialog ยืนยันการลบไปเป็น `DeleteStaffDialog` ใช้ร่วมกับ Staff List | ไม่มี menuCode, แถว `menus` หรือ route ใหม่ ใช้ HR_STAFF canDelete · หน้า `/profile` ไม่มีปุ่ม (`isSelf`) · tsc ไม่มี error ใหม่ · permission tests ผ่าน · ทดสอบบน staging: สร้าง DELTEST02 แล้วลบจากหน้า Detail สำเร็จ และ dialog ใน Staff List ยังทำงาน |
| 2026-12-18 | Claude (ตามคำขอ sattaya prata) | Master Data › Organization › Company: เพิ่มแท็บ Divisions (`/master/staffDivisions`) และ Job Titles (`/master/staffJobTitles`) · Organization Chart form เพิ่ม Division (ใต้ Unit) และ Job Title (ใต้ Position) | menuCode ใหม่ `MASTER_DATA_STAFF_DIVISION`, `MASTER_DATA_STAFF_JOB_TITLE` ใน `MENU` + `MENU_REF` fallback ไป `MASTER_DATA_DEPARTMENT` (DB ยังไม่มีแถว) · route map + redirect page 2 ตัว · ไม่มีใน sidebar (เป็นแท็บ) · แท็บทุกแท็บของหน้า Company เช็ค canView ด้วย code ของตัวเอง (เดิม hard-code 3 แท็บ) · ต้อง INSERT `menus` 2 แถว (MENUS_DB.json id 59–60, parentId 35, sortOrder 917–918) แล้วตั้งสิทธิ์ใน Role จากนั้นลบ fallback ออกจาก `MENU_REF` · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-18 | Claude (ตามคำขอ sattaya prata) | Organization Chart form: เพิ่มช่อง Position Display (`displayPosition`, ค่าเริ่มต้น Job Title + Position Level) และเอาช่อง Position ออก (mapping เดิมเก็บค่า Position ไว้) · Company Organization: ซ่อนแท็บ Positions ไว้ก่อน (`hidden: true` ใน config, AMO145 › Positions ยังอยู่) | ไม่มี menuCode ใหม่ · ไม่เปลี่ยน route map / sidebar / DB · `?tab=positions` บนหน้า Company เปิดแท็บแรกแทน · ปุ่มใน form ใช้สิทธิ์เดิม (MASTER_DATA_STAFF_DEPARTMENT_MAPPING) |
| 2026-12-19 | Claude (ตามคำขอ sattaya prata) | HR: เพิ่ม Shift Schedule (`/hr/shift-schedule`, API `/staffs/timeTableAssignments`) และ Leave (`/hr/leave`, API `/staffs/leaves`) · Master Data › HR: เพิ่ม Time Tables (`/master-data/time-table`, API `/master/staffTimeTables`) และ Leave Types (`/master-data/leave-type`, API `/master/staffLeaveTypes`) | menuCode ใหม่ 4 ตัว `HR_SHIFT_SCHEDULE`, `HR_LEAVE`, `MASTER_DATA_TIME_TABLE`, `MASTER_DATA_LEAVE_TYPE` ใน `MENU` + `MENU_REF` fallback (HR → `HR_STAFF`, master → `MASTER_DATA_EMPLOYMENT_STATUS`) · sidebar มี permCode · route map 4 path · ปุ่มทุกปุ่มมี guard + handler เช็คซ้ำ · ต้อง INSERT `menus` 4 แถว (MENUS_DB.json id 61–64: HR parentId 23 sortOrder 705–706, MASTER_HR parentId 54 sortOrder 965–966; ⚠️ id / parentId / sortOrder บน staging ไม่ตรงกับไฟล์ ต้องเช็คก่อน) แล้วตั้งสิทธิ์ใน Role จากนั้นลบ fallback · สถานะใบลา (Pending/Approved/Rejected/Cancelled = 1–4) เป็นค่าชั่วคราวใน frontend รอ backend ยืนยัน · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-20 | Claude (ตามคำขอ sattaya prata) | HR › Staff List › Import Excel: เพิ่มปุ่ม Export ไฟล์ตรวจทานใน dialog | ใช้ canCreate ของปุ่ม Import Excel เดิม ไม่มี menuCode, แถว `menus` หรือ route ใหม่ |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | เพิ่มปุ่ม Tutorials ใน header (Product Tour / NextStep.js) | ไม่มี menuCode — ทุกคนที่ login เห็นปุ่ม · tutorial และ step กรองตาม `MENU` + `ROUTE_PERMISSION_MAP` ที่มีอยู่ · ไม่ต้องเพิ่มแถวใน `menus` |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Create a THF" (`thf-create-walkthrough`): เพิ่ม `data-tour` ที่ปุ่มเมนูแถวของ Flight List, เมนู Create/Edit THF และใน THF form (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี FLIGHT_LIST canView และ THF canCreate หรือ canEdit ตรงกับเงื่อนไข `showThf` ใน columns.tsx · ระหว่าง tutorial กดปุ่มบันทึกใน form ไม่ได้ |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Flight Roster tour" (`flight-roster-introduction`): เพิ่ม `data-tour` ในหน้า Roster › Flight Roster (Station, Week, View, Add Flight, stats, filters, legend) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี FLIGHT_ROSTER canView · ขั้น Add Flight แสดงเฉพาะผู้ที่มี FLIGHT_ROSTER canCreate ตรงกับเงื่อนไขของปุ่ม · ระหว่าง tutorial กด Add Flight ไม่ได้ |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Invoice tour" (`invoice-introduction`): เพิ่ม `data-tour` ในหน้า Invoice (filters, tabs, status summary, หัวตาราง THF DOCUMENT) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี INVOICE canView · Create Invoice / Request Revision / Lock THF / Review Edit Request ถูกอธิบายเท่านั้น ระหว่าง tutorial กดไม่ได้ (สิทธิ์ของแต่ละปุ่มเหมือนเดิม: Create = canCreate, อื่นๆ = canEdit) |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial หน้า HR 5 หน้า (Staff List, Staff Income, Document Verification, Shift Schedule, Leave): เพิ่ม `data-tour` ที่ปุ่มหัวหน้า, filters, tabs และหัวตาราง (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · แต่ละ tutorial แสดงเฉพาะผู้ที่มี canView ของหน้านั้น (HR_STAFF, HR_STAFF_INCOME, HR_DOCUMENT_VERIFICATION, HR_SHIFT_SCHEDULE, HR_LEAVE) · ขั้นปุ่มหัวหน้าของ Staff List แสดงเฉพาะผู้ที่มี HR_STAFF canExport หรือ canCreate · ปุ่ม New/Add/Assign ถูกอธิบายเท่านั้น ระหว่าง tutorial กดไม่ได้ · Workload ไม่มี tutorial (mock data) |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial หน้า QA 7 หน้า (Training Monitoring, Course Management, Training Scheduler, Instructor, Authorization, Staff Records, Logbook Records): เพิ่ม `data-tour` ที่ปุ่มหัวหน้า, tabs, filters, สรุปตัวเลข และหัวตาราง (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · แต่ละ tutorial แสดงเฉพาะผู้ที่มี canView ของหน้านั้น (QA_TRAINING_MONITORING, QA_COURSE_MANAGEMENT, QA_TRAINING_SCHEDULER, QA_INSTRUCTOR, QA_AUTHORIZATION, QA_DOC_WORK_EXPERIENCE, QA_DOC_EMPLOYEE_HISTORY) ตรงกับ `ROUTE_PERMISSION_MAP` · ขั้นปุ่มหัวหน้าของ Course Management แสดงเฉพาะผู้ที่มี canExport หรือ canCreate · ขั้น Add Instructor แสดงเฉพาะผู้ที่มี canCreate (ตรงกับ `perm.canCreate` ของปุ่ม) · ปุ่ม Add/Import/New Session ถูกอธิบายเท่านั้น ระหว่าง tutorial กดไม่ได้ |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Report tour" (`report-introduction`): เพิ่ม `data-tour` ในหน้า Report (ช่องวันที่/airline, ปุ่มช่วงวันที่ด่วน, รายการ report) (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี REPORT canView · ปุ่ม Download (REPORT canExport เหมือนเดิม) ถูกอธิบายเท่านั้น ระหว่าง tutorial กดไม่ได้ |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Contract tour" (`contract-list-introduction`) และ "Contract Log tour" (`contract-log-introduction`): เพิ่ม `data-tour` ในหน้า Contract (ปุ่ม New Contract, filters, หัวตาราง, ปุ่ม ⋯ แถวแรก) และ Contract Log (Back, แถบจำนวน save, save ล่าสุด) (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · ทั้งสอง tutorial แสดงเฉพาะผู้ที่มี CONTRACT canView (`/contract/log` ใช้สิทธิ์เดียวกับ `/contract` ตาม prefix ใน `ROUTE_PERMISSION_MAP`) · ขั้น New Contract แสดงเฉพาะผู้ที่มี CONTRACT canCreate · Edit / Delete (canEdit / canDelete เหมือนเดิม) ถูกอธิบายเท่านั้น ระหว่าง tutorial กดไม่ได้ และ tutorial ไม่เปิด dialog สัญญา |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial หน้า Roster 3 หน้า (Certifying Staff, Mech Staff, Engine Summary): เพิ่ม `data-tour` ใน `CertifyingStaffView` (KPI, tabs, filters, หัว matrix, legend) และหน้า Engine Summary (filters, KPI, หัวตาราง) (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · แต่ละ tutorial แสดงเฉพาะผู้ที่มี canView ของหน้านั้น (CERTIFYING_STAFF, MECH_STAFF, AIRCRAFT_TYPE_SUMMARY) ตรงกับ `ROUTE_PERMISSION_MAP` · ทั้ง 3 หน้าเป็นหน้าดูข้อมูลอย่างเดียว · Manpower Planning / Scheduling ไม่มี tutorial (mock / ไม่บันทึกจริง) |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial หน้า Master Data 17 หน้า (Career Track, Employment Status, Job Grade, National Type, Leave Type, Company/AMO145 Organization, Aircraft-Engine, Customer Airline, Authority, Station, Time Table, Training Venues, Organization Chart, Role & Permission, Permission Menus, User Login): เพิ่ม `data-tour` ที่หัวหน้า, ช่องค้นหา/filter และหัวตาราง (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · แต่ละ tutorial แสดงเฉพาะผู้ที่มี canView ของหน้านั้น ตรงกับ `ROUTE_PERMISSION_MAP` (Permission Menus ใช้ MASTER_DATA_ROLE เหมือนหน้า) · ขั้น Add ของ Authority และ Permission Menus แสดงเฉพาะผู้ที่มี canCreate ตรงกับเงื่อนไขของปุ่ม · Save Permissions, Save Order, Add/Edit/Delete อธิบายอย่างเดียว ไม่ถูกกดระหว่าง tutorial |
| 2026-12-21 | Claude (ตามคำขอ sattaya prata) | Tutorial "Flight row actions tour" (`flight-list-row-actions`): เพิ่ม `data-tour` ที่ปุ่ม ⋯ (span ครอบ, เฉพาะแถวที่เปิดเมนูได้) และที่เนื้อหาเมนูของแถวในหน้า Flight List (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี FLIGHT_LIST canView ตรงกับ `ROUTE_PERMISSION_MAP` · รายการในเมนูยังใช้เงื่อนไขเดิม (FLIGHT_LIST canEdit/canDelete, THF canCreate/canEdit/canView, สถานะ THF) · ระหว่าง tutorial กดรายการในเมนูไม่ได้ |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | Tutorial "Pre-Invoice tour" (`invoice-pre-invoice-tour`): เพิ่ม `data-tour` ในหน้า Invoice ที่แท็บ PRE-INVOICE / DRAFT-INVOICE, ปุ่มหัวหน้า (Export + Columns, เฉพาะแท็บ PRE-INVOICE), คอลัมน์แรก, คอลัมน์ Action และกล่องยอดรวมของตาราง Pre-Invoice (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี INVOICE canView ตรงกับ `ROUTE_PERMISSION_MAP` · ผู้ใช้กดได้แค่แท็บ PRE-INVOICE และ Search (อ่านอย่างเดียว) · Export (INVOICE canExport), Edit Price / Lock THF (INVOICE canEdit) และ Print อธิบายอย่างเดียว ไม่ถูกกดระหว่าง tutorial |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | Tutorial "Training Session tour" (`qa-training-session-introduction`) บนหน้า `/qa/training-scheduler/[id]` + engine รองรับ `entryRoute` แบบ `[param]`: เพิ่ม `data-tour` ที่ช่องสถานะ, แถบจำนวนที่นั่ง, แผง Add Staff, แถบเครื่องมือและหัวตารางผู้ลงทะเบียน (ไม่เปลี่ยนปุ่มหรือเงื่อนไขการแสดง) | ไม่มีปุ่ม, menuCode, route หรือแถว `menus` ใหม่ · tutorial แสดงเฉพาะผู้ที่มี QA_TRAINING_SCHEDULER canView ตรงกับ `ROUTE_PERMISSION_MAP` (prefix `/qa/training-scheduler`) และเฉพาะตอนอยู่บนหน้า session · ช่องสถานะ, Add/Remove staff, ส่ง e-mail (canEdit), พิมพ์ใบลงชื่อและใบประกาศ (canExport) อธิบายอย่างเดียว ไม่ถูกกดระหว่าง tutorial |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | HR Shift Schedule + Leave: เพิ่มปุ่ม Export (POST `/migration/timetable-assignments-export`, `/migration/leaves-export`) และ Template (GET `/migration/timetable-assignments-template`, `/migration/leaves-template`) | Export ใช้ `PermissionActionGuard` **canExport**, Template ใช้ **canCreate** (เหมือน Staff List) ของ HR_SHIFT_SCHEDULE / HR_LEAVE (fallback HR_STAFF จนกว่าจะมีแถว `menus`) · Export ลอง GET ต่อเมื่อ POST ได้ 405 · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | HR Shift Schedule + Leave: เพิ่มปุ่ม Import Excel ที่เปิด preview ก่อน import (POST `/migration/import-list-staff-timetable-assignments`, `/migration/import-list-staff-leaves`) | ใช้ `PermissionActionGuard` **canCreate** ของ HR_SHIFT_SCHEDULE / HR_LEAVE (เหมือน Import Excel ของ Staff List; fallback HR_STAFF จนกว่าจะมีแถว `menus`) · ส่งเฉพาะแถวที่ไม่มีปัญหา · ไม่มีเมนูหรือ route ใหม่ ไม่ต้องแก้ DB · ❓ backend ต้องเช็คสิทธิ์เอง |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | HR Leave: แก้ id สถานะใบลาให้ตรง backend (Pending 2, Approved 3, Rejected 4 ตาม sheet `_staffLeaveStatus` ใน `/migration/leaves-template`) และเอา action Cancel Leave ออก เพราะ backend ไม่มีสถานะ Cancelled | ไม่มีปุ่มหรือสิทธิ์ใหม่ · ลบ action ที่ใช้ HR_LEAVE canEdit ออก 1 ตัว (Edit / Approve / Reject ยังใช้ canEdit เหมือนเดิม) · ไม่ต้องแก้ DB |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | HR Import Excel (Shift Schedule + Leave): แก้ตามผลรีวิว 6 ข้อ: วันที่ไม่เลื่อนตาม time zone, ใบลาที่ไม่ใช่ Pending ต้องมีสิทธิ์อนุมัติ, เช็คใบลาซ้ำ/ทับกับที่บันทึกไว้, การทับกะเดิมต้องมีสิทธิ์แก้ไข, เช็คผลตอบกลับของ import เข้มขึ้น, สถานะที่ไม่รู้จักแสดงเป็น Unknown status | Import ยังใช้ canCreate · ส่วนที่เทียบเท่าการแก้ไข (ทับกะเดิม, import ใบลาที่อนุมัติ/ปฏิเสธแล้ว) ต้องมี **canEdit** ของ HR_SHIFT_SCHEDULE / HR_LEAVE เหมือนการทำผ่านหน้าเว็บ · ไม่ต้องแก้ DB |
| 2026-12-22 | Claude (ตามคำขอ sattaya prata) | HR Shift Schedule Import Excel: แถวที่วันนั้นมีกะอยู่แล้วถูกข้ามเสมอ (เดิมให้แทนที่ได้ถ้ามี canEdit) เพราะทดสอบบน staging แล้ว endpoint ปฏิเสธ timeAttendanceId ที่ไม่ใช่ 0 และถ้าส่ง 0 จะได้กะซ้ำในวันเดียวกัน | Import ยังใช้ canCreate · ไม่มีส่วนที่ใช้ canEdit แล้ว (แก้กะเดิมทำที่ตาราง ซึ่งเช็ค canEdit เหมือนเดิม) · ไม่ต้องแก้ DB |
