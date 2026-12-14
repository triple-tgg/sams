# Roster Platform API · 06 รายงานและการตั้งค่า

**ระบบ:** SAMS · Roster Platform (Line Maintenance)
**ฉบับ:** v0.1 (ร่างเพื่อทบทวนกับ backend) · 6 Dec 2026
**ใช้ข้อตกลงจาก:** `00-conventions-and-data-model.md` (envelope, เวลา UTC, CheckResult, rowVersion, error code, entity หลัก) · ส่วนที่ต่างหรือเพิ่มเติมจากข้อตกลงเขียนไว้ใน §0.3 และ §16

## 0. ขอบเขต

### 0.1 หน้าจอที่ครอบคลุม
| กลุ่ม | หน้าจอต้นแบบ |
|---|---|
| รายงาน | 33 Coverage & SLA · 33a OT & ชั่วโมงทำงาน · 33a-2 OT รายบุคคล × รายเดือน + รายละเอียดรายคน · 33b ความเป็นธรรม · 33c ความล้าและการปฏิบัติตามกฎ · 33d คุณสมบัติและ recency · 33e Audit log · ส่งออกสำหรับ HR (รอบเงินเดือน) · รายงานที่บันทึกไว้ / ส่งอัตโนมัติ |
| ตั้งค่า | 30 กฎ & น้ำหนัก · 24 กะ & shift pattern · 24b จัดทีม · 29 Manning standard · 31 วันหยุด & ช่วงห้ามลา · 32 ค่าตั้ง roster ต่อสถานี · 32b ประเทศ & ชุดกฎ · 32c เพิ่มสถานีใหม่ (7 ขั้น) · 32d บทบาท & สิทธิ์ · 16 สถานะเชื่อมต่อข้อมูล · 36 การแจ้งเตือน · 37 คำศัพท์และวิธีนับ |
| ร่วม | `GET /roster/me` (บทบาท × สถานี × สิทธิ์ของผู้ใช้ปัจจุบัน) |

### 0.2 หลักการที่ใช้ในไฟล์นี้
1. **รายงานไม่มีจำนวนเงิน** · ไม่มี field ค่าจ้าง อัตรา OT หรือค่าใช้จ่ายใน response ใด ๆ (ข้อกำหนด §9, §12, §14)
2. **รายงานคืนตัวเลขและรหัส ไม่คืนประโยค** · "ข้อสังเกตของช่วงนี้" คืนเป็น `Insight { code, params }` ให้ frontend สร้างข้อความตามภาษา (ข้อตกลง §2)
3. **ทุกรายงานบอกความสดของข้อมูล** (`meta.dataFreshness`) และเดือนที่ยังไม่จบ (`meta.partialPeriod` → ป้าย "ธ.ค.*")
4. **นิยามการนับอ้างอิงหน้า 37** · KPI ทุกตัวมี `glossaryKey` ให้ปุ่ม ⓘ ลิงก์ไปที่ข้อนั้น
5. **กฎเป็นข้อมูลที่มีเวอร์ชัน** · แก้กฎ = สร้างเวอร์ชันร่าง → เสนอ → เจ้าของกฎอนุมัติ → มีผลตามวันที่มีผล (ไม่ย้อนแก้ตารางที่ publish แล้ว)
6. **ข้อมูลที่ระบบอื่นเป็นเจ้าของอ่านอย่างเดียว** (รหัสกะจาก Human OS, ปฏิทินวันหยุดจาก HR, สัญญาจาก Commercial, ข้อมูลหลักสถานีจาก Compliance) · แก้ → `409 READ_ONLY_SOURCE`
7. **ค่าตั้งที่เป็นกฎมีที่เก็บที่เดียว** · ค่าในหน้าค่าตั้งสถานี (32) ที่เป็นกฎ เช่น ทับงาน ≤ 15 นาที อ่านจาก Rule ชั้นสถานี ไม่เก็บซ้ำ
8. **Wizard สถานีใหม่ (32c) เป็นตัวติดตามขั้นตอน** · ข้อมูลจริงของแต่ละขั้นบันทึกผ่าน endpoint ของ resource นั้น (ประเทศ ชุดกฎ วันหยุด กะ ทีม manning) wizard เก็บสถานะ เจ้าของ และผลตรวจความครบ

### 0.3 ส่วนขยายจาก `00` (ต้องเพิ่มใน conventions ถ้าเห็นด้วย)
| เรื่อง | ส่วนขยาย | เหตุผล |
|---|---|---|
| บทบาท | เพิ่ม `COMPLIANCE`, `IT_ADMIN`, `LM_MANAGER`, `SENIOR_MANAGER` นอกจาก 9 บทบาท · ใช้ `EXECUTIVE` แทน "ผู้ดู / ผู้บริหาร" | 32d ระบุ "แก้: IT · Compliance", 29 ระบุ "LM Manager อนุมัติ", กฎขยายกะ "Senior Manager อนุมัติ" ★ (Q1) |
| `Rule` | เพิ่ม `ruleSetId`, `name` (รหัสข้อความ), `references[]`, `isEnabled`, `proposedBy`, `approvedBy`, `approvedAt`, `changeReason`, `rowVersion` · status เพิ่ม `REJECTED` | หน้า 30 แสดงทุกแหล่งอ้างอิง, กฎ "ยังไม่ใช้", ผู้เสนอ/ผู้อนุมัติ |
| `ShiftCode` | เพิ่ม `shiftCodeId`, `handoverOverlapMin`, `countsAsPosition`, `effectiveFrom`, `status`, `crossesMidnight` · `source` เป็น `PLATFORM` ได้ (กะเพิ่มของสถานี) | หน้า 24 |
| `Team` | เพิ่ม `shiftLeadStaffId`, `patternStartDay`, `effectiveFrom`, `source`, `rowVersion` | หน้า 24, 24b |
| `ManningStandard` | เพิ่ม `extraQualifications[]`, `arriveBeforeStaMin`, `effectiveFrom`, `rowVersion`, `changeReason` · status เพิ่ม `REJECTED` | หน้า 29 |
| `Notification` | เพิ่ม `dispatchId` (รวมหลายช่องทางของข้อความเดียว), `deliveryMode: "AUTO"\|"MANUAL"`, `recordedBy` · channel เพิ่ม `PHONE` | duty engineer "บันทึกว่าแจ้งแล้ว" และโทรตาม (หน้า 36) |
| `DataIssue` | เพิ่ม `ownerTeam`, `impact`, `affectsCurrentWeek`, `notifiedAt`, `notifyCount`, `fixedAtSourceAt` | หน้า 16 "แก้แล้ว · รอซิงก์" ใช้ `status: NOTIFIED` + `fixedAtSourceAt` แทนการเพิ่มสถานะใหม่ |
| Glossary | คืน**ข้อความ**ทุกภาษา (ไม่ใช่รหัส) | นิยามเป็นเนื้อหาที่ Planning เป็นเจ้าของ และต้องเพิ่มภาษาที่ 3 ได้โดยไม่แก้โค้ด (ข้อยกเว้นของข้อตกลง §2) |
| error code | เพิ่ม 9 รหัส (§16) | |

---

## 1. สรุป endpoint

รหัส endpoint (R-xx รายงาน, S-xx ตั้งค่า) ใช้อ้างอิงในไฟล์วิเคราะห์หน้าจอ `../screens/06-reports-and-settings.md`

บทบาทย่อ: PL = Planner · SM = หัวหน้าสถานี · SL = หัวหน้ากะ / Duty engineer · QA · HR · TR = Training · CM = Commercial · EX = ผู้บริหาร / ผู้ดู · TE = ช่าง · CO = Compliance · IT = IT admin · LM = LM Manager · ◐ = เฉพาะสถานีของตัวเอง

### 1.1 รายงาน
| # | Method | Path | Purpose | Screens | Roles |
|---|---|---|---|---|---|
| R-01 | POST | `/roster/reports/coverage-sla` | Coverage & SLA: KPI แนวโน้ม ตามลูกค้า CS ทำแทน Mech | 33 | PL SM◐ SL◐ QA HR TR CM EX |
| R-02 | POST | `/roster/reports/ot-hours` | OT & ชั่วโมง: แผนเทียบจริง สาเหตุ คนที่ OT สูงสุด | 33a | PL SM◐ SL◐ QA HR TR CM EX |
| R-03 | POST | `/roster/reports/ot-by-person` | คน × เดือน + สถิติ HR (เฉลี่ย / ค่ากลาง แยก CS / Mech) | 33a-2 | PL SM◐ HR |
| R-04 | GET | `/roster/reports/ot-by-person/{staffId}` | รายละเอียดรายคน: OT รายสัปดาห์ vs 36 · duty vs 72 · รายการ OT | 33a-2, 5b | PL SM◐ HR · TE (ของตัวเอง) |
| R-05 | GET | `/roster/pay-cycles` | รอบเงินเดือนตามประเทศ / กลุ่มการจ้าง | 33a-2 | PL SM◐ HR |
| R-06 | POST | `/roster/reports/hr-payroll/preview` | ตัวอย่างไฟล์ส่ง HR ตามรอบ: รายคน ข้อยกเว้น สรุป | 33a-2 | HR PL SM◐ |
| R-07 | POST | `/roster/reports/fairness` | ความเป็นธรรม: กะดึก วันหยุด เสาร์-อาทิตย์ กะสองช่วง preference | 33b | PL SM◐ SL◐ QA HR TR CM EX |
| R-08 | POST | `/roster/reports/fatigue` | ความล้า near-miss เรียกนอกกะ แก้หลัง publish กฎ hard | 33c | PL SM◐ SL◐ QA HR TR CM EX |
| R-09 | POST | `/roster/reports/fatigue/events/search` | รายการเหตุการณ์ near-miss (drill-down) | 33c | PL SM◐ QA HR |
| R-10 | POST | `/roster/reports/qualifications` | สิทธิ์หมดอายุ ต่ออายุทัน ผลต่อการจัดคน recency | 33d | PL SM◐ SL◐ QA HR TR CM EX |
| R-11 | POST | `/roster/audit-logs/search` | ค้นหา Audit log (ทุกหมวด รวมการเปิดดูข้อมูลส่วนบุคคล) | 33e | PL SM◐ QA HR CO |
| R-12 | GET | `/roster/audit-logs/{auditId}` | รายละเอียด audit 1 รายการ (ก่อน/หลัง ผลตรวจกฎ) | 33e | PL SM◐ QA HR CO |
| R-13 | POST | `/roster/audit-logs/point-in-time` | ณ วันเวลาใด ใครดูแลเครื่องลำไหน ด้วยสิทธิ์อะไร | 33e | PL SM◐ QA CO |
| R-14 | POST | `/roster/exports` | สร้างงานส่งออก (Excel / PDF / CSV · เลือกภาษา) | ทุกหน้ารายงาน | ตาม canExport + สิทธิ์ดูรายงานนั้น |
| R-15 | GET | `/roster/exports/{jobId}` | สถานะงานส่งออก + ลิงก์ดาวน์โหลด | ทุกหน้ารายงาน | เจ้าของงาน |
| R-16 | POST | `/roster/report-subscriptions/search` | รายงานที่บันทึกไว้ / ส่งอัตโนมัติ | 33–33e | ผู้ดูรายงาน |
| R-17 | POST | `/roster/report-subscriptions` | ตั้งส่งอัตโนมัติ | 33–33e | ผู้ดูรายงาน + canExport |
| R-18 | PUT | `/roster/report-subscriptions/{id}` | แก้ | 33–33e | เจ้าของ |
| R-19 | DELETE | `/roster/report-subscriptions/{id}` | ลบ | 33–33e | เจ้าของ |

### 1.2 ตั้งค่า
| # | Method | Path | Purpose | Screens | Roles |
|---|---|---|---|---|---|
| S-01 | GET | `/roster/me` | ผู้ใช้ปัจจุบัน: บทบาท × สถานี สิทธิ์ ค่าตั้งส่วนตัว | ทุกหน้า | ทุกคน |
| S-02 | PUT | `/roster/me/preferences` | จำภาษา LT/UTC สถานีเริ่มต้น | sidebar, 5b | ทุกคน |
| S-03 | GET | `/roster/rule-templates` | แม่แบบกฎ (schema ของ params) | 30, 32b, 32c | PL SM QA HR CO |
| S-04 | POST | `/roster/rule-template-requests` | ขอแม่แบบกฎใหม่ (ส่งให้ทีมพัฒนา) | 32c, 30 | HR QA PL |
| S-05 | GET | `/roster/rule-sets` | ชุดกฎทุกชั้น (องค์กร / ประเทศ / กลุ่มการจ้าง / สถานี) | 30, 32b | PL SM QA HR CO |
| S-06 | POST | `/roster/rule-sets` | สร้างชุดกฎ (เช่น ญี่ปุ่น · ร่าง) | 32b, 32c | HR QA (CO) |
| S-07 | POST | `/roster/rules/search` | รายการกฎตามชุด / ชนิด / เจ้าของ / สถานะ | 30, 32c | PL SM QA HR CO |
| S-08 | GET | `/roster/rules/{ruleId}` | กฎ 1 ข้อ + ทุกเวอร์ชัน | 30 | PL SM QA HR CO |
| S-09 | POST | `/roster/rules` | สร้างกฎใหม่ (ร่าง) จากแม่แบบ | 30, 32c | PL QA HR (ตามเจ้าของ) |
| S-10 | PUT | `/roster/rules/{ruleId}` | แก้กฎ → สร้าง/แก้เวอร์ชันร่าง (รองรับ `dryRun`) | 30, 32c | PL QA HR |
| S-11 | DELETE | `/roster/rules/{ruleId}/draft` | ทิ้งเวอร์ชันร่าง | 30 | ผู้เสนอ |
| S-12 | POST | `/roster/rules/{ruleId}/impact` | ทดสอบร่างกับตารางที่ publish แล้ว ร่างทุกสถานี และแผนกำลังคน | 30 | PL QA HR SM |
| S-13 | POST | `/roster/rules/{ruleId}/submit` | เสนอให้เจ้าของกฎอนุมัติ | 30, 32c | ผู้เสนอ |
| S-14 | POST | `/roster/rules/{ruleId}/approve` | อนุมัติ (เฉพาะบทบาทเจ้าของกฎ) | 30, 32c | QA / HR / LM ตาม `ownerRole` |
| S-15 | POST | `/roster/rules/{ruleId}/reject` | ไม่อนุมัติพร้อมเหตุผล | 30, 32c | เหมือน S-14 |
| S-16 | POST | `/roster/rules/{ruleId}/retire` | เลิกใช้กฎ (เวอร์ชันใหม่สถานะ RETIRED) | 30 | เหมือน S-14 |
| S-17 | POST | `/roster/rules/effective` | ดูกฎที่มีผลจริงกับสถานี / กลุ่มการจ้าง / คน ณ วันที่ (เข้มสุดชนะ) | 30, 32b | PL SM QA HR CO |
| S-18 | GET | `/roster/soft-weights` | น้ำหนัก soft ค่าองค์กร + ค่าของสถานี | 30, 25b | PL SM QA HR |
| S-19 | PUT | `/roster/soft-weights` | แก้น้ำหนักองค์กร (Planning) หรือของสถานี (SM◐) | 30 | PL · SM◐ |
| S-20 | POST | `/roster/shift-codes/search` | กะของสถานี (Human OS + กะเพิ่มของสถานี) | 24 | PL SM◐ SL◐ HR |
| S-21 | POST | `/roster/shift-codes` | เสนอกะใหม่ของสถานี (เช่นกะสองช่วง) → รอ HR ยืนยัน | 24 | PL |
| S-22 | PUT | `/roster/shift-codes/{shiftCodeId}` | แก้คุณสมบัติกะ (`dryRun` = ตรวจก่อนบันทึก) | 24 | PL |
| S-23 | POST | `/roster/shift-codes/{shiftCodeId}/approve` · `/reject` | HR ยืนยันกะใหม่ / การแก้กะ | 24 | HR |
| S-24 | POST | `/roster/stations/{stationCode}/shift-setup/copy` | คัดลอกกะและรูปแบบจากสถานีอื่น / แม่แบบ | 24 | PL |
| S-25 | POST | `/roster/rotation-patterns/search` | รูปแบบหมุนเวียนของสถานี + สถิติ | 24 | PL SM◐ SL◐ HR |
| S-26 | POST | `/roster/rotation-patterns` | สร้างรูปแบบหมุนเวียน | 24 | PL |
| S-27 | PUT | `/roster/rotation-patterns/{patternId}` | แก้ (`dryRun` คืนสถิติและผลตรวจ) | 24 | PL |
| S-28 | DELETE | `/roster/rotation-patterns/{patternId}` | ลบ (เฉพาะที่ไม่มีทีมใช้) | 24 | PL |
| S-29 | GET | `/roster/stations/{stationCode}/rotation-calendar` | ปฏิทินทีม × วัน ต่อเนื่องข้ามเดือน + ทีมในกะ D / N | 24 | PL SM◐ SL◐ |
| S-30 | POST | `/roster/shift-exceptions/search` | ข้อยกเว้นรายคน | 24 | PL SM◐ HR |
| S-31 | POST | `/roster/shift-exceptions` | เพิ่มข้อยกเว้นรายคน (`dryRun` คืนผลต่อเกณฑ์ 20%) | 24 | PL SM◐ |
| S-32 | PUT | `/roster/shift-exceptions/{id}` | แก้ / ทบทวน | 24 | PL SM◐ |
| S-33 | POST | `/roster/shift-exceptions/{id}/approve` · `/reject` | อนุมัติตาม `approverRole` | 24 | HR · SM◐ · PL |
| S-34 | POST | `/roster/teams/search` | ทีมของสถานี + สรุปความครอบคลุม | 24b, 32 | PL SM◐ SL◐ HR |
| S-35 | PUT | `/roster/stations/{stationCode}/teams` | บันทึกชุดทีมทั้งสถานี มีผลตามวันที่ | 24b | PL |
| S-36 | POST | `/roster/stations/{stationCode}/teams/coverage-check` | ตรวจความครอบคลุมตามเที่ยวบินตลอดรอบหมุนเวียน | 24b | PL SM◐ |
| S-37 | POST | `/roster/stations/{stationCode}/teams/suggest-moves` | ข้อเสนอย้ายคน (คู่ mentor–OJT, หัวหน้ากะ) | 24b | PL |
| S-38 | POST | `/roster/stations/{stationCode}/teams/auto-draft` | ร่างทีมอัตโนมัติ (สถานีใหม่ / ฤดูใหม่) | 24b, 32c | PL |
| S-39 | POST | `/roster/manning-standards/search` | กฎ manning ของสถานี (รวมค่าเริ่มต้น) | 29 | PL SM QA CM |
| S-40 | GET | `/roster/manning-standards/{id}` | กฎ 1 ข้อ + ประวัติ + ข้อมูลสัญญา | 29 | PL SM QA CM |
| S-41 | POST | `/roster/manning-standards` | สร้างกฎ (ว่าง / จากแม่แบบ / คัดลอก) | 29 | PL |
| S-42 | PUT | `/roster/manning-standards/{id}` | แก้ (`dryRun` คืนผลกระทบ) | 29 | PL |
| S-43 | POST | `/roster/manning-standards/{id}/submit` · `/approve` · `/reject` | ส่ง LM Manager / อนุมัติ / ไม่อนุมัติ | 29 | PL · LM |
| S-44 | POST | `/roster/manning-standards/resolve` | หาว่าเที่ยวหนึ่งใช้กฎระดับไหน (ลำดับความเจาะจง) | 29, 6 | ทุกคนที่ดู roster |
| S-45 | POST | `/roster/commercial-contracts/search` | ข้อมูลสัญญาจาก Commercial (อ่านอย่างเดียว) | 29 | PL SM QA CM |
| S-46 | POST | `/roster/manning-standards/default-customers` | ลูกค้าตามสัญญาที่ยังใช้ค่าเริ่มต้น + สถานะตรวจ | 29 | PL SM CM |
| S-47 | PUT | `/roster/manning-standards/default-customers/{stationCode}/{airlineCode}` | บันทึกสถานะตรวจ | 29 | PL |
| S-48 | GET | `/roster/holiday-calendars` | ปฏิทินวันหยุดตามประเทศ / ปี (จาก HR) | 31 | ทุกคนที่ดูตั้งค่า |
| S-49 | POST | `/roster/leave-blackouts/search` | ช่วงห้ามลา / จำกัดการลา | 31, 25 | PL SM◐ SL◐ HR TE(ของสถานีตัวเอง) |
| S-50 | POST | `/roster/leave-blackouts` | เพิ่ม | 31 | PL |
| S-51 | PUT | `/roster/leave-blackouts/{id}` | แก้ | 31 | PL |
| S-52 | DELETE | `/roster/leave-blackouts/{id}` | ลบ | 31 | PL |
| S-53 | GET | `/roster/holiday-fairness` | กติกาความเป็นธรรมวันหยุด + คนที่ทำงานวันหยุดมากสุด | 31 | PL SM◐ HR |
| S-54 | PUT | `/roster/holiday-fairness` | แก้กติกา | 31 | PL |
| S-55 | GET | `/roster/stations/{stationCode}/profile` | ค่าตั้ง roster ต่อสถานี | 32 | PL SM◐ SL◐ HR QA |
| S-56 | PUT | `/roster/stations/{stationCode}/profile` | แก้ค่าตั้ง | 32 | PL |
| S-57 | POST | `/roster/stations/{stationCode}/profile/copy-from` | คัดลอกค่าจากสถานีอื่น (คืนร่าง ไม่บันทึก) | 32 | PL |
| S-58 | GET | `/roster/stations/setup-status` | ความครบของการตั้งค่าทุกสถานี (แท็บ + ป้าย) | 32 | PL SM QA HR CO |
| S-59 | POST | `/roster/countries/search` | ประเทศ + ชุดกฎแรงงาน + ปฏิทิน + สถานี | 32b | PL SM QA HR CO |
| S-60 | POST | `/roster/countries` · PUT `/roster/countries/{code}` | เพิ่ม / แก้ประเทศ | 32b, 32c | CO · HR |
| S-61 | POST | `/roster/employment-groups/search` | กลุ่มการจ้าง | 32b | PL QA HR CO |
| S-62 | POST | `/roster/employment-groups` · PUT `/roster/employment-groups/{id}` | เพิ่ม / แก้กลุ่มการจ้าง | 32b, 32c | HR |
| S-63 | POST | `/roster/station-setups` | เริ่มเพิ่มสถานีใหม่ (สร้าง Station สถานะ SETUP) | 32b, 32c | CO |
| S-64 | GET | `/roster/station-setups/{stationCode}` | 7 ขั้น: เจ้าของ สถานะ ความครบ | 32c | ผู้เกี่ยวข้องทุกขั้น |
| S-65 | PUT | `/roster/station-setups/{stationCode}/steps/{stepNo}` | บันทึกร่างของขั้น (หมายเหตุ ค่าที่เป็นของ wizard) | 32c | เจ้าของขั้น |
| S-66 | POST | `/roster/station-setups/{stationCode}/steps/{stepNo}/submit` · `/approve` · `/reopen` | ส่ง / อนุมัติ / เปิดแก้ขั้น | 32c | เจ้าของขั้น · ผู้อนุมัติขั้น |
| S-67 | POST | `/roster/station-setups/{stationCode}/activate` | ตรวจความครบ (`dryRun`) และเปิดใช้สถานี | 32c | SM ของสถานีนั้น (CO ร่วม ★) |
| S-68 | GET | `/roster/roles/permission-matrix` | ตารางบทบาท × การทำงาน + จำนวนคน | 32d | ทุกคนที่เข้าหน้า 32d |
| S-69 | POST | `/roster/role-assignments/search` | ผู้ใช้ × บทบาท × สถานี (รวมรักษาการ) | 32d | PL SM QA HR CO IT |
| S-70 | POST | `/roster/role-assignments` | เพิ่มบทบาท × สถานี / รักษาการ (รออนุมัติ) | 32d | IT CO |
| S-71 | PUT | `/roster/role-assignments/{id}` | แก้สถานี / วันสิ้นสุด | 32d | IT CO |
| S-72 | POST | `/roster/role-assignments/{id}/approve` · `/reject` · `/revoke` | อนุมัติ / ไม่อนุมัติ / ถอนสิทธิ์ | 32d | ผู้อนุมัติสิทธิ์ ★ · IT CO |
| S-73 | GET | `/roster/data-sources` | ทุกแหล่งข้อมูล: ซิงก์ล่าสุด ทิศทาง สถานะ จำนวนปัญหา | 16 | PL SM QA HR TR CO IT |
| S-74 | POST | `/roster/data-sources/recheck` | ตรวจซ้ำตอนนี้ | 16 | PL IT |
| S-75 | POST | `/roster/data-issues/search` | รายการข้อมูลไม่สอดคล้อง | 16 | PL SM◐ QA HR TR CO IT |
| S-76 | GET | `/roster/data-issues/{id}` | รายละเอียด + ประวัติแจ้ง / หมายเหตุ | 16 | เหมือน S-75 |
| S-77 | POST | `/roster/data-issues/{id}/notify` | แจ้ง / แจ้งซ้ำเจ้าของข้อมูล | 16 | PL QA HR TR IT |
| S-78 | POST | `/roster/data-issues/{id}/notes` | บันทึกหมายเหตุภายใน | 16 | เหมือน S-77 |
| S-79 | GET | `/roster/notification-settings` | ช่องทางตามประเภทข้อความ การรับทราบ การตามต่อ | 36 | PL SM IT |
| S-80 | PUT | `/roster/notification-settings` | แก้ | 36 | PL (IT สำหรับ LINE) ★ |
| S-81 | POST | `/roster/notifications/search` | ประวัติการแจ้ง + การรับทราบ | 36, 34 | PL SM◐ SL◐ |
| S-82 | GET | `/roster/notifications/dispatches/{dispatchId}/manual-message` | ข้อความสำเร็จรูปสำหรับ duty engineer (ตามภาษา) | 36, 9a, 9b | SL◐ SM◐ PL |
| S-83 | POST | `/roster/notifications/dispatches/{dispatchId}/manual-deliveries` | "บันทึกว่าแจ้งแล้ว" / บันทึกการโทรตาม | 36, 9a, 9b, 12 | SL◐ SM◐ PL |
| S-84 | GET | `/roster/glossary` | นิยามและวิธีนับ (ทุกภาษา) | 37, ปุ่ม ⓘ | ทุกคน |

**รวม 103 แถว (รายงาน 19 + ตั้งค่า 84) = 113 operation เมื่อนับ action ที่รวมไว้ในแถวเดียว (approve / reject ฯลฯ)**

---

## 2. โมเดลร่วมของรายงาน

```ts
// body ของทุก POST /roster/reports/*
ReportFilter {
  period: { from: "2026-07"; to: "2026-12" };   // เดือน YYYY-MM ตามวันของสถานี · สูงสุด 24 เดือน
  stationCodes?: string[];                      // ว่าง = ทุกสถานีที่ผู้ใช้มีสิทธิ์ · server ตัดตาม ◐ เสมอ
  airlineCodes?: string[];                      // 33
  teamIds?: number[];                           // 33a, 33b
  positions?: ("CS"|"MECH")[];                  // ว่าง = CS + Mech
  qualificationKinds?: Qualification["kind"][]; // 33d
  compareTo?: "PREVIOUS_PERIOD"|"SAME_PERIOD_LAST_YEAR"|"NONE";   // ค่าเริ่มต้น PREVIOUS_PERIOD
}

ReportMeta {
  reportCode: ReportCode;
  generatedAt: string;                            // UTC
  scopeStationCodes: string[];                    // สถานีที่นับจริงหลังตัดสิทธิ์
  partialPeriod?: { month: "2026-12"; asOfDate: "2026-12-17" };   // แสดง "ธ.ค.*"
  comparison?: { kind; from; to };
  dataFreshness: { source: "HUMAN_OS"|"AOG"|"QA"|"TRAINING"|"MRO"|"COMMERCIAL"; syncedAt: string|null; status: "OK"|"STALE"|"NOT_CONNECTED" }[];
  glossaryKeys: string[];                         // ข้อในหน้า 37 ที่รายงานนี้ใช้
}

Kpi {
  code: string;                                   // เช่น "FULLY_MANNED_PCT"
  value: number; unit: "PCT"|"MIN"|"COUNT"|"FLIGHTS"|"PERSONS"|"NIGHTS"|"DAYS";
  secondary?: Record<string, number>;             // เช่น { plannedPct: 38, unplannedPct: 62 }
  delta?: { value: number; unit: "PCT_POINT"|"MIN"|"COUNT"|"PCT"; isImprovement: boolean };
  status?: "OK"|"WARN"|"BAD";
  glossaryKey?: string;                           // ปุ่ม ⓘ
  drillDown?: { screen: string; filter: object }; // กดตัวเลขเปิดหน้าที่กรองไว้
}

TrendPoint { month: "2026-07"; value: number; target?: number; isPartial?: boolean }

Insight {                                         // "ข้อสังเกตของช่วงนี้" · frontend สร้างข้อความ
  code: "CUSTOMER_BELOW_SLA_CONSECUTIVE";
  severity: "INFO"|"WARN";
  params: { airlineCode: "MAS"; months: 3; mainCause: "B1_SHORT"; aircraftTypeCode: "B737"; shiftCode: "N" };
  link?: { screen: "13B"; filter: object };
}

ReportCode = "COVERAGE_SLA"|"OT_HOURS"|"OT_BY_PERSON"|"OT_PERSON_DETAIL"|"HR_PAYROLL"
           |"FAIRNESS"|"FATIGUE"|"QUALIFICATIONS"|"AUDIT_LOG";
```

**กติการ่วม**
- เดือนที่นับ = วันของสถานี (LT) · รวมหลายสถานีต่างเขตเวลา → แต่ละสถานีตัดเดือนตาม LT ของตัวเอง
- เที่ยวบินนับตามหน้า 37: 1 เที่ยว = 1 การจอด · นับเฉพาะ `airlineStatus = CURRENT` · **ไม่นับ** `serviceStatus = NOT_SERVICED` และ `opsStatus = CANCELLED` ในตัวหาร
- `positions` กรองตามตำแหน่งหลัก (`Staff.position`) ยกเว้นตัวเลข "CS ทำแทน Mech" ที่นับตาม `Assignment.role = CS_AS_MECH`
- ผู้ใช้ ◐ ส่ง `stationCodes` นอกสิทธิ์ → `403 FORBIDDEN` (ไม่ตัดเงียบ) · ไม่ส่ง → server ใช้สถานีที่มีสิทธิ์
- รายงานไม่บันทึก audit ยกเว้นรายงานที่มีข้อมูลรายบุคคล (R-03, R-04, R-06, R-11 ที่เปิดดูหมวด PERSONAL_DATA_VIEW) → audit `action: VIEW_PERSONAL_DATA`
- ทุก KPI ที่เป็นชั่วโมงส่งเป็นนาที (ข้อตกลง §2)

---

## 3. รายงาน

### R-01 `POST /roster/reports/coverage-sla` · Coverage & SLA (33)
**วัตถุประสงค์** คนครบตาม manning ก่อนเครื่องลง และผลต่อ SLA ของลูกค้า · ไม่นับเที่ยวไม่ให้บริการ / Cancel · แสดง CS ทำแทน Mech เป็นสัญญาณ Mech ขาด
**บทบาท** ดูรายงานได้ตาม 32d (ทุกบทบาทยกเว้นช่าง) · SM / SL ◐

Request: `ReportFilter` (+ `airlineCodes`, `positions`)

```jsonc
{
  "message": "success",
  "responseData": {
    "meta": { "reportCode": "COVERAGE_SLA", "partialPeriod": { "month": "2026-12", "asOfDate": "2026-12-17" }, "dataFreshness": [{ "source": "AOG", "syncedAt": "2026-12-17T03:31:00Z", "status": "OK" }], "glossaryKeys": ["FLIGHT_COUNT", "CANCEL_NOT_SERVICED", "CS_AS_MECH", "SHORT_STAFFED"] },
    "kpis": [
      { "code": "FULLY_MANNED_PCT", "value": 97.8, "unit": "PCT", "delta": { "value": 0.6, "unit": "PCT_POINT", "isImprovement": true } },
      { "code": "CRS_SHORT_MIN", "value": 2760, "unit": "MIN", "delta": { "value": -720, "unit": "MIN", "isImprovement": true } },
      { "code": "MANPOWER_DELAYS", "value": 9, "unit": "FLIGHTS" },          // ดีเลย์ที่สาเหตุ = กำลังคน ★ Q9
      { "code": "CUSTOMERS_BELOW_SLA", "value": 1, "unit": "COUNT", "secondary": { "maxConsecutiveMonths": 3 } }
    ],
    "trend": [{ "month": "2026-07", "value": 96.9, "target": 98.0 }, { "month": "2026-12", "value": 97.8, "target": 98.0, "isPartial": true }],
    "byCustomer": [{
      "airlineCode": "MAS", "stationCodes": ["BKK", "HKT"],
      "flights": 1032,                    // ตัวหาร (Current · ให้บริการ · ไม่ Cancel)
      "fullyMannedPct": 96.1,
      "crsShortMin": 1260,                // ผลรวมนาทีที่ช่อง B1/B2 ว่างภายในช่วงงาน
      "manpowerDelays": 5,
      "slaTargetPct": 98.0,               // จากสัญญา (COMMERCIAL) · ไม่มีสัญญา → ค่าเริ่มต้นองค์กร ★
      "slaSource": "COMMERCIAL",
      "result": "BELOW",                  // PASS | BELOW | NO_TARGET
      "consecutiveMonthsBelow": 3
    }],
    "csAsMech": {
      "totalThisMonth": 14, "totalPrevMonth": 9,
      "byStation": [{ "stationCode": "BKK", "count": 6, "minutes": 410 }],
      "byWorkType": [{ "workType": "TOWING", "count": 8 }, { "workType": "FULL_CRS", "count": 6 }]
    },
    "insights": [{ "code": "CUSTOMER_BELOW_SLA_CONSECUTIVE", "severity": "WARN", "params": { "airlineCode": "MAS", "months": 3, "mainCause": "B1_SHORT", "aircraftTypeCode": "B737", "shiftCode": "N" }, "link": { "screen": "13B", "filter": { "aircraftTypeCode": "B737" } } }]
  }
}
```
**กติกา**
- "คนครบ" = ทุก `WorkSegment` ของเที่ยวมี `status = COVERED` ณ เวลา `sta` (ใช้ assignment ระดับ ACTUAL ถ้ามี ไม่งั้น CONFIRMED) · CS_AS_MECH นับว่าครบช่อง Mech
- เที่ยวจอดนอน = 1 เที่ยว ครบเมื่อทั้งช่วงรับและปล่อยครบ
- เป้า SLA ต่อเดือน · "ผ่าน" ต่อแถวคิดจากค่าเฉลี่ยถ่วงจำนวนเที่ยวของช่วงที่เลือก

**Error** `400 VALIDATION_FAILED` (ช่วงเกิน 24 เดือน) · `403 FORBIDDEN`

---

### R-02 `POST /roster/reports/ot-hours` · OT & ชั่วโมงทำงาน (33a)
**วัตถุประสงค์** ชั่วโมงตามแผน (ตารางที่ publish) เทียบจริง (Human OS) · OT รวม วางแผน / ไม่คาดคิด · สาเหตุ · คนใกล้เพดาน · OT ไม่มีเหตุผล · ไม่คำนวณเงิน

Request: `ReportFilter` (+ `teamIds`, `positions`) + `topN?: 10`

```jsonc
{
  "responseData": {
    "meta": { "reportCode": "OT_HOURS", "dataFreshness": [{ "source": "HUMAN_OS", "syncedAt": "2026-12-16T23:00:00Z", "status": "OK" }], "glossaryKeys": ["NET_HOURS", "DUTY_HOURS", "OT"] },
    "kpis": [
      { "code": "ACTUAL_VS_PLAN_PCT", "value": 101.9, "unit": "PCT", "delta": { "value": -0.8, "unit": "PCT_POINT", "isImprovement": true } },
      { "code": "OT_TOTAL_MIN", "value": 77040, "unit": "MIN", "secondary": { "plannedPct": 38, "unplannedPct": 62 } },
      { "code": "NEAR_CAP_PERSONS", "value": 3, "unit": "PERSONS", "secondary": { "otNearCap": 3, "dutyNearCap": 2, "otThresholdMin": 1800, "dutyThresholdMin": 3960 } },
      { "code": "OT_WITHOUT_REASON", "value": 12, "unit": "COUNT", "status": "WARN", "drillDown": { "screen": "28d", "filter": { "missingReason": true } } }
    ],
    "trend": [{ "month": "2026-07", "value": 14880 }],          // OT นาที/เดือน (ชั่วโมงสุทธิ)
    "causes": [{ "causeCode": "DELAY", "pct": 34, "minutes": 26190 }, { "causeCode": "SHORT_NOTICE_LEAVE", "pct": 22 }, { "causeCode": "EMERGENCY", "pct": 16 }, { "causeCode": "ONSITE_CHANGE", "pct": 12 }, { "causeCode": "NIGHTSTOP_CROSS_SHIFT", "pct": 9 }, { "causeCode": "OTHER", "pct": 7 }],
    "topPersons": [{
      "staffId": 2031, "shortName": "Mark L.", "stationCode": "BKK", "position": "CS",
      "otTotalMin": 5760,
      "maxOt7dMin": 1860, "otCap7dMin": 2160,                   // 31 / 36 ชม.
      "maxNetWeekMin": 4740,
      "maxDuty7dMin": 4080, "dutyCap7dMin": 4320,               // 68 / 72 ชม.
      "mainCauses": ["DELAY", "SWAP"], "missingReasonCount": 0,
      "status": "NEAR_CAP"                                       // NORMAL | NEAR_CAP | MISSING_REASON
    }],
    "insights": [{ "code": "PERSON_NEAR_BOTH_CAPS", "severity": "WARN", "params": { "staffId": 2031, "maxOt7dMin": 1860, "maxDuty7dMin": 4080 } }]
  }
}
```
**กติกา**
- นิยามตามข้อกำหนด §7.1 และหน้า 37: duty = เต็มกะรวมพัก · สุทธิ = หักพักวันละ 1 ชม. เมื่อทำงานเกิน 5 ชม. · OT = ชั่วโมงสุทธิใน 7 วันต่อเนื่องที่เกิน 48 · กะสองช่วงนับเฉพาะช่วงทำงาน
- "แผน" = ตารางเวอร์ชันที่ publish ล่าสุด ณ วันนั้น · "จริง" = เวลาเข้า-ออกจาก Human OS · วันที่ยังไม่มีเวลาจริงไม่นับใน `ACTUAL_VS_PLAN_PCT`
- เพดานอ่านจากกฎที่มีผลกับคนนั้น (S-17) ไม่ hard-code 36 / 72 · เกณฑ์ "ใกล้เพดาน" ค่าเริ่มต้น OT ≥ 30 ชม., duty ≥ 66 ชม. ★ Q10
- `causeCode` มาจาก `OtRecord.causeCode` (R-04) · ไม่มี → `UNSPECIFIED`

---

### R-03 `POST /roster/reports/ot-by-person` · OT รายบุคคล × รายเดือน + สถิติ HR (33a-2)
**บทบาท** HR · PL · SM◐ (เห็นทุกคนในขอบเขต) · ช่างใช้ R-04 กับตัวเองเท่านั้น · **audit** `VIEW_PERSONAL_DATA` (entity `OT_REPORT`, filter ที่ใช้)

Request
```jsonc
{ "period": { "from": "2026-07", "to": "2026-12" }, "stationCodes": ["BKK"], "positions": ["CS", "MECH"],
  "teamIds": [], "page": 1, "perPage": 100, "sort": [{ "field": "otTotalMin", "dir": "desc" }] }
```
Response
```jsonc
{
  "responseData": {
    "meta": { "reportCode": "OT_BY_PERSON", "dataFreshness": [{ "source": "HUMAN_OS", "syncedAt": "2026-12-16T23:00:00Z", "status": "OK" }] },
    "stats": {                                   // ค่าเฉลี่ย / ค่ากลาง ต่อคนต่อเดือน (การ์ดด้านบน + แถวท้ายตาราง)
      "countedPersons": 10,
      "excluded": [{ "staffId": 2090, "reason": "LONG_LEAVE" }, { "staffId": 2101, "reason": "NEW_HIRE" }],
      "netMin":  { "mean": { "all": 10860, "CS": 10980, "MECH": 10680 }, "median": { "all": 10800, "CS": 10920, "MECH": 10620 } },
      "dutyMin": { "mean": { "all": 11820, "CS": 11940, "MECH": 11640 }, "median": { "all": 11760, "CS": 11880, "MECH": 11580 } },
      "otMin":   { "mean": { "all": 456, "CS": 504, "MECH": 252 },     "median": { "all": 378, "CS": 420, "MECH": 240 } }
    },
    "months": ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"],
    "rows": [{
      "staffId": 2031, "employeeNo": "C0031", "shortName": "Mark L.", "position": "CS", "stationCode": "BKK", "teamId": 11,
      "perMonth": [{ "month": "2026-07", "otMin": 1320, "netMin": 11400, "dutyMin": 12300, "presenceFactor": 1.0 }],
      "otTotalMin": 5760, "otPlannedMin": 2160, "otUnplannedMin": 3600,
      "net6mMin": 70800, "net6mVsStationAvgPct": 9.5,           // คอลัมน์ "สุทธิ 6 ด. · เทียบเฉลี่ย"
      "maxOt7dMin": 1860,
      "flags": ["ABOVE_STATION_AVG_50PCT"],                     // ตัวเลขสีส้ม
      "status": "NEAR_CAP"
    }]
  },
  "page": 1, "perPage": 100, "total": 12
}
```
**กติกาการคำนวณ (ข้อกำหนด §14)**
- `presenceFactor` ต่อคนต่อเดือน = วันที่อยู่ในสถานีที่เลือก (ไม่ลายาว ไม่ใช่ก่อนวันเริ่มงาน) ÷ วันในเดือน
- **เฉลี่ยต่อคนต่อเดือน** = Σ ชั่วโมง ÷ Σ `presenceFactor` (คิดตามสัดส่วนวันที่อยู่) แยก CS / Mech ตามตำแหน่งหลัก
- **ค่ากลาง** = median ของ (ชั่วโมง ÷ `presenceFactor`) ของ person-month ที่ `presenceFactor ≥ 0.5` ★ Q11 (เกณฑ์ตัดคนลายาว / เข้าใหม่)
- `net6mMin` = ชั่วโมงสุทธิ 6 เดือนล่าสุดสิ้นสุดที่ `period.to` (ไม่ขึ้นกับ `period.from`) · เทียบค่าเฉลี่ยของสถานี
- `ABOVE_STATION_AVG_50PCT` เมื่อ OT ของเดือนสูงกว่าค่าเฉลี่ยสถานีเกิน 50%
- คนที่ rotate นับในสถานีที่อยู่จริงตามวัน (ไม่ใช่สถานีสังกัด) ★ Q12

---

### R-04 `GET /roster/reports/ot-by-person/{staffId}?from=2026-10-27&to=2026-12-15` · รายละเอียดรายคน (33a-2, 5b)
**บทบาท** HR · PL · SM◐ (คนในสถานี) · ช่าง: `staffId` ต้องเป็นของตัวเอง (ไม่งั้น `403`) · **audit** `VIEW_PERSONAL_DATA` เมื่อผู้ดูไม่ใช่เจ้าของข้อมูล

```jsonc
{
  "responseData": {
    "staff": { "staffId": 2031, "employeeNo": "C0031", "nameTh": "…", "nameEn": "Mark L.", "position": "CS", "stationCode": "BKK" },
    "dataFreshness": [{ "source": "HUMAN_OS", "syncedAt": "2026-12-16T23:00:00Z", "status": "OK" }],
    "caps": { "ot7dMin": 2160, "duty7dMin": 4320, "monthlyOtCapMin": null, "yearlyOtCapMin": null },   // จากกฎที่มีผล (FUK มีรายเดือน/รายปี)
    "weekly": [{ "weekStart": "2026-10-27", "otMin": 1320, "netMin": 4200, "dutyMin": 3960 }],         // สัปดาห์ จ.–อา. ★ Q13
    "maxOt7d":   { "valueMin": 1860, "windowFrom": "2026-12-08", "windowTo": "2026-12-14" },              // rolling 7 วัน
    "maxDuty7d": { "valueMin": 4080, "windowFrom": "2026-12-08", "windowTo": "2026-12-14" },
    "otRecords": [{
      "otRecordId": 9012, "date": "2026-12-16",
      "kind": "EXTEND_SHIFT",                 // EXTEND_SHIFT | SWAP | CALLOUT | HOLIDAY_SHIFT | NIGHTSTOP_CROSS_SHIFT | PLANNED_OT
      "shiftCode": "D", "netMinutes": 120,
      "planned": false,
      "causeCode": "DELAY",                   // null = ไม่มีเหตุผล
      "flightRef": { "flightId": 55121, "label": "XC118" },
      "requestId": 7781,                      // RosterRequest (ไฟล์ 03)
      "approver": { "staffId": 1002, "role": "STATION_MANAGER" },
      "humanOsExport": { "status": "PENDING", "sentAt": null }   // PENDING | SENT | FAILED | BLOCKED_NO_REASON
    }]
  }
}
```
**กติกา** ไม่มีจำนวนเงิน · OT ที่ไม่มี `causeCode` ส่ง Human OS ไม่ได้ (`BLOCKED_NO_REASON`) · ช่วงสูงสุด 12 เดือน
**Error** `403 FORBIDDEN` · `404 NOT_FOUND`

---

### R-05 `GET /roster/pay-cycles?countryCode=TH&employmentGroupId=1&year=2026`
คืนรอบเงินเดือน `PayCycle { cycleId; label; from: "2026-11-21"; to: "2026-12-20"; status: "OPEN"|"CLOSED"; employmentGroupId }` · รอบมาจาก HR (Human OS) ★ Q14 (ถ้า Human OS ไม่มี → ตั้งต่อกลุ่มการจ้างใน S-62)

### R-06 `POST /roster/reports/hr-payroll/preview` · ส่งออกสำหรับ HR ตามรอบเงินเดือน
**วัตถุประสงค์** ตัวอย่างข้อมูลก่อนส่งออก (ไฟล์จริงใช้ R-14 `reportCode: HR_PAYROLL`) · **ไม่มีจำนวนเงิน** · ระบุว่าชั่วโมงจริงมาจาก Human OS และเวลาซิงก์
**บทบาท** HR · PL · SM◐ · **audit** `VIEW_PERSONAL_DATA`

Request `{ "cycleId": 202612, "stationCodes": ["BKK"], "positions": ["CS","MECH"] }`

```jsonc
{
  "responseData": {
    "cycle": { "cycleId": 202612, "from": "2026-11-21", "to": "2026-12-20" },
    "source": { "actualHours": "HUMAN_OS", "syncedAt": "2026-12-16T23:00:00Z", "rosterVersion": "BKK-2026-12-v3" },
    "rows": [{
      "staffId": 2031, "employeeNo": "C0031", "nameTh": "…", "nameEn": "…", "position": "CS", "stationCode": "BKK",
      "netMin": 11400, "dutyMin": 12300,
      "otMin": 1320, "otPlannedMin": 240, "otUnplannedMin": 1080,
      "publicHolidayShifts": 1, "nightShifts": 6, "splitShifts": 0,
      "otRecords": [{ "otRecordId": 9012, "date": "2026-12-16", "netMinutes": 120, "planned": false, "causeCode": "DELAY", "approver": { "staffId": 1002, "role": "STATION_MANAGER" } }]
    }],
    "exceptions": [
      { "type": "OT_OVER_CAP_7D", "staffId": 2044, "windowFrom": "2026-12-01", "windowTo": "2026-12-07", "params": { "actualMin": 2220, "capMin": 2160 } },
      { "type": "REST_UNDER_MIN", "staffId": 2050, "date": "2026-12-03", "params": { "actualMin": 500, "requiredMin": 540 } },
      { "type": "OT_WITHOUT_REASON", "staffId": 2077, "otRecordId": 9100 }
    ],
    "summary": { "persons": 42, "netMin": 452000, "otMin": 18400, "otPlannedPct": 38, "publicHolidayShifts": 31, "nightShifts": 260, "splitShifts": 12, "exceptionCount": 14 }
  }
}
```
**กติกา** ข้อยกเว้น `OT_OVER_CAP_7D` / `REST_UNDER_MIN` เกิดได้จากเวลาจริง (ระบบป้องกันในแผนแล้ว) · คอลัมน์และรูปแบบไฟล์ ★ Q15 (รอ HR)

---

### R-07 `POST /roster/reports/fairness` · ความเป็นธรรม (33b)
Request: `ReportFilter` (+ `teamIds`, `positions`)

```jsonc
{
  "responseData": {
    "meta": { "reportCode": "FAIRNESS" },
    "kpis": [
      { "code": "NIGHT_SPREAD_MAX_MIN", "value": 3.1, "unit": "NIGHTS", "secondary": { "baselineBeforeAutoRoster": 6.4 } },
      { "code": "PUBLIC_HOLIDAY_WORK_PER_PERSON", "value": 2.4, "unit": "DAYS" },
      { "code": "OVER_HOLIDAY_THRESHOLD", "value": 2, "unit": "PERSONS", "secondary": { "thresholdDaysPerYear": 6 } },
      { "code": "PREFERENCE_MET_PCT", "value": 78, "unit": "PCT", "delta": { "value": 11, "unit": "PCT_POINT", "isImprovement": true } }
    ],
    "trend": [{ "month": "2026-07", "value": 7, "target": 3 }],     // ส่วนต่างกะดึก สูงสุด–ต่ำสุด ต่อเดือน
    "persons": [{
      "staffId": 2031, "shortName": "Mark L.", "teamId": 11,
      "nightShifts": 28, "nightVsAvg": 4.6,
      "publicHolidaysWorked": 5, "weekendDaysWorked": 19, "splitShifts": 3,
      "preferenceMetPct": 62,
      "cumulative": { "nightShifts3Periods": 14 },                 // ยอดสะสมที่ auto-roster ใช้
      "status": "ABOVE_AVG"                                       // NORMAL | ABOVE_AVG | BELOW_AVG | EXEMPT
    }],
    "insights": [{ "code": "EXEMPT_EXCLUDED_FROM_AVG", "params": { "staffId": 2110, "exceptionId": 31 } }]
  }
}
```
**กติกา** คนที่มีข้อยกเว้นรายคนเรื่องกะดึก (S-30) → `EXEMPT` และไม่นับในค่าเฉลี่ย · กะดึกนับตามหน้า 37 (ทับ 22:00–07:00 ≥ 4 ชม. เป็นของวันที่เริ่มกะ) · เกณฑ์วันหยุดอ่านจาก S-53

---

### R-08 `POST /roster/reports/fatigue` · ความล้าและการปฏิบัติตามกฎ (33c)
**บทบาท** หลักคือ QA · ดูได้ตาม 32d

```jsonc
{
  "responseData": {
    "meta": { "reportCode": "FATIGUE" },
    "kpis": [
      { "code": "MIN_REST_INSTANCES", "value": 38, "unit": "COUNT", "secondary": { "restUpperBoundMin": 720 }, "delta": { "value": -41, "unit": "PCT", "isImprovement": true } },
      { "code": "CALLOUTS_OUTSIDE_SHIFT", "value": 21, "unit": "COUNT", "secondary": { "AOG": 9, "SHORT_NOTICE_LEAVE": 12 } },
      { "code": "EDITS_AFTER_PUBLISH", "value": 64, "unit": "COUNT", "secondary": { "withReasonPct": 95 } },
      { "code": "HARD_RULE_VIOLATIONS", "value": 0, "unit": "COUNT", "status": "OK" }
    ],
    "trend": [{ "month": "2026-07", "value": 11 }],                 // near-miss ต่อเดือน
    "byStation": [{ "stationCode": "BKK", "minRest": 22, "nightCapReached": 4, "callouts": 13, "editsAfterPublish": 41, "hardViolations": 0 }],
    "insights": [{ "code": "EDITS_WITHOUT_REASON", "params": { "count": 3 }, "link": { "screen": "33e", "filter": { "category": "ROSTER", "missingReason": true } } }]
  }
}
```
**นิยาม near-miss** (ค่าเริ่มต้น ★ Q10): `MIN_REST` = พักระหว่างกะ ≥ ขั้นต่ำแต่ ≤ 12 ชม. · `NIGHT_CAP_REACHED` = กะดึกติดกันเท่าเพดาน · `HARD_RULE_VIOLATIONS` นับจากเวลาจริง (ระบบไม่ยอมให้บันทึกในแผน) · เกณฑ์เก็บใน `ReportSettings` ขององค์กร (ไม่มี endpoint แก้ในเฟสแรก)

### R-09 `POST /roster/reports/fatigue/events/search`
Request `ReportFilter + { "eventTypes": ["MIN_REST","NIGHT_CAP_REACHED","CALLOUT","EDIT_AFTER_PUBLISH"], "page", "perPage" }` → รายการ `{ eventType, staffId, shortName, stationCode, date, params, refEntity, refId, auditId? }` · audit `VIEW_PERSONAL_DATA`

---

### R-10 `POST /roster/reports/qualifications` · คุณสมบัติและ recency (33d)
Request: `ReportFilter` + `qualificationKinds`

```jsonc
{
  "responseData": {
    "meta": { "reportCode": "QUALIFICATIONS", "dataFreshness": [{ "source": "QA", "syncedAt": "…", "status": "OK" }, { "source": "TRAINING", "syncedAt": "…", "status": "OK" }, { "source": "MRO", "syncedAt": null, "status": "NOT_CONNECTED" }] },
    "kpis": [
      { "code": "EXPIRED_IN_PERIOD", "value": 9, "unit": "COUNT", "secondary": { "TRAINING": 5, "CUSTOMER_AUTH": 3, "LICENSE": 1 } },
      { "code": "RENEWED_BEFORE_EXPIRY", "value": 67, "unit": "PCT", "secondary": { "renewed": 6, "total": 9, "targetPct": 100 } },
      { "code": "ROSTER_IMPACT", "value": 3, "unit": "COUNT", "secondary": { "unassignableShifts": 11 } },
      { "code": "NEAR_RECENCY_LOSS", "value": 5, "unit": "PERSONS", "secondary": { "withinMonths": 3 }, "status": "WARN" }   // null ถ้า MRO ยังไม่เชื่อม
    ],
    "trend": [{ "month": "2026-07", "value": 1 }],
    "items": [{
      "staffId": 2044, "shortName": "ธนากร ส.", "stationCode": "BKK",
      "qualification": { "id": 812, "kind": "TRAINING", "trainingCode": "HF_RECURRENT", "validTo": "2026-12-18", "source": "TRAINING" },
      "renewal": { "status": "NOT_RENEWED", "lateDays": null, "bookedTrainingId": null },   // NOT_RENEWED | RENEWED | RENEWED_LATE | TRAINING_BOOKED | NOT_PLANNED
      "impact": { "code": "CANNOT_SIGN_CS", "params": { "shifts": 6 } }                      // CANNOT_SIGN_CS | NOT_COUNTED_FOR_AIRLINE | CUSTOMER_BELOW_SLA | NONE
    }],
    "insights": []
  }
}
```
**กติกา** recency ต้องใช้ข้อมูล MRO · ถ้า `MRO` = NOT_CONNECTED ให้ KPI `NEAR_RECENCY_LOSS.value = null` · "กระทบการจัดคน" นับจากผลตรวจด่าน 4/5 ที่ตกเพราะสิทธิ์หมดอายุ

---

### R-11 `POST /roster/audit-logs/search` · Audit log (33e)
**บทบาท** PL · SM◐ · QA · HR · CO (ผู้ตรวจภายนอกใช้บัญชีบทบาท `EXECUTIVE` อ่านอย่างเดียว ★ Q2) · ข้อมูลแก้ไม่ได้ (ไม่มี PUT/DELETE)

Request
```jsonc
{
  "dateFrom": "2026-12-01T00:00:00Z", "dateTo": "2026-12-17T23:59:59Z",
  "stationCodes": ["BKK"], "actorIds": [], "actorKinds": ["USER", "SYSTEM"],
  "categories": ["ROSTER"],         // ROSTER | ASSIGNMENT | RULE | SETTING | DATA | PERMISSION | PERSONAL_DATA_VIEW | NOTIFICATION | REQUEST | EXPORT
  "entity": "RosterEntry", "entityId": null,
  "staffId": null,                  // เรื่องที่เกี่ยวกับคนนี้ (เป็นผู้ถูกกระทำ)
  "missingReason": false, "q": "HS-XXG",
  "page": 1, "perPage": 50, "sort": [{ "field": "at", "dir": "desc" }]
}
```
Response (`AuditLog` + ส่วนแสดงผล)
```jsonc
{
  "responseData": [{
    "auditId": 880123, "at": "2026-12-17T02:10:00Z", "category": "ROSTER",
    "actorId": 1001, "actorName": "วรเชษฐ์ พ.", "actorRole": "PLANNER", "actorKind": "USER",   // SYSTEM = ระบบ / sync
    "stationCode": "BKK", "entity": "RosterEntry", "entityId": 552001, "action": "UPDATE",
    "summary": { "code": "ROSTER_CELL_CHANGED", "params": { "staffId": 2050, "date": "2026-12-17", "from": "OFF", "to": "N" } },
    "changes": [{ "field": "shiftCode", "before": "OFF", "after": "N" }],
    "reason": { "code": "SHORTAGE", "text": "B1 A320 กะ N ขาด" },
    "ruleSetVersion": "BKK-2026.11-v3", "hasCheckResult": true
  }],
  "page": 1, "perPage": 50, "total": 412
}
```
**กติกา**
- หมวด `PERSONAL_DATA_VIEW`: `action = VIEW_PERSONAL_DATA`, `entity` = `STAFF_PROFILE` | `TIME_ATTENDANCE` | `OT_REPORT` | `LEAVE_REASON` | `LICENSE_NO` · ดูหมวดนี้ได้เฉพาะ QA, HR, CO ★ Q3
- หมวด `PERMISSION`: การเพิ่ม/ถอนบทบาท รักษาการ (S-70–S-72) · `RULE`: ทุกเวอร์ชันกฎ (S-09–S-16, S-19) · `NOTIFICATION`: การส่ง/รับทราบ/บันทึกว่าแจ้งแล้ว (S-83) · `EXPORT`: การส่งออก (R-14)
- การค้นหา audit เองบันทึก audit เฉพาะเมื่อค้นหมวด `PERSONAL_DATA_VIEW`
- ช่วงค้นหาสูงสุด 366 วันต่อครั้ง · ระยะเก็บรักษา ★ Q4

### R-12 `GET /roster/audit-logs/{auditId}`
คืน `AuditLog` เต็ม: `before`, `after` (snapshot JSON), `reason`, `checkResult` (CheckResult ณ เวลานั้น), `ruleSetVersion`, `relatedAuditIds` (เช่น approve ของ request เดียวกัน)

### R-13 `POST /roster/audit-logs/point-in-time` · ใครดูแลเครื่องลำไหน ด้วยสิทธิ์อะไร
Request `{ "registration": "HS-XCD", "at": "2026-12-15T12:00:00Z" }` หรือ `{ "flightId": 55120 }`

```jsonc
{
  "responseData": {
    "flight": { "flightId": 55120, "label": "XC231", "workType": "NIGHTSTOP", "registration": "HS-XCD", "stationCode": "BKK" },
    "rosterVersion": "BKK-2026-12-v3",
    "confirmed": { "byStaffId": 1201, "byRole": "SHIFT_LEAD", "at": "2026-12-15T11:40:00Z" },
    "people": [{
      "staffId": 2031, "employeeNo": "C0031", "shortName": "Mark L.", "role": "B1",
      "aircraftTypeCode": "B737",
      "gates": [                                   // snapshot จาก Assignment.checkResult ณ เวลา assign (ไม่ใช่ปัจจุบัน)
        { "gate": 3, "ok": true, "code": "ORG_APPROVAL", "params": { "regulator": "CAAT", "approval": "Part-145", "stationCode": "BKK" } },
        { "gate": 5, "ok": true, "code": "CUSTOMER_AUTH", "params": { "airlineCode": "XC", "aircraftTypeCode": "B737" } },
        { "gate": 4, "ok": true, "code": "PERSONAL_AUTH", "params": { "category": "B1", "aircraftTypeCode": "B737", "hfValidTo": "2027-06-30" } },
        { "gate": 6, "ok": true, "code": "REST_BETWEEN_SHIFTS", "params": { "actualMin": 780 } }
      ],
      "qualificationSource": { "source": "QA", "syncedAt": "2026-12-14T23:00:00Z" }
    }]
  }
}
```
**กติกา** ข้อมูลสิทธิ์เป็น snapshot ที่เก็บพร้อม assignment (ข้อตกลง §3.3) · audit `VIEW_PERSONAL_DATA` (entity `POINT_IN_TIME`)

---

### R-14 `POST /roster/exports` · ส่งออก (ทุกรายงาน)
**บทบาท** ต้องมี `canExport` ของเมนูรายงานนั้น (ข้อตกลง §3.2) และสิทธิ์ดูข้อมูลชุดนั้น · **audit** หมวด `EXPORT`

Request
```jsonc
{
  "reportCode": "OT_BY_PERSON",
  "filter": { "period": { "from": "2026-07", "to": "2026-12" }, "stationCodes": ["BKK"] },   // body เดียวกับ endpoint รายงาน · HR_PAYROLL ใช้ { cycleId, stationCodes }
  "format": "XLSX",                 // XLSX | CSV | PDF
  "lang": "th",                     // th | en (เลือกตอนส่งออก · ไม่ผูกกับภาษาหน้าจอ)
  "timeDisplay": "LT",              // LT | UTC
  "nameDisplay": "FULL"             // FULL | SHORT (SHORT บังคับสำหรับ EXECUTIVE · PDPA)
}
```
Response `{ "jobId": "exp_8f2c", "status": "QUEUED" }` (HTTP 202)

### R-15 `GET /roster/exports/{jobId}`
`ExportJob { jobId; reportCode; status: "QUEUED"|"RUNNING"|"DONE"|"FAILED"; fileName; rowCount; downloadUrl?; expiresAt?; errorCode? }` · ลิงก์หมดอายุ 15 นาที · ดูได้เฉพาะผู้สร้าง
**กติกา** ไฟล์ทุกไฟล์มีส่วนหัว: ชื่อรายงาน ตัวกรอง เวลาสร้าง แหล่งข้อมูล + เวลาซิงก์ · ไม่มีจำนวนเงิน · ภาษาของหัวคอลัมน์และรหัสตาม `lang` · ปี: `th` = พ.ศ., `en` = ค.ศ.
**Error** `403 FORBIDDEN` · `413 EXPORT_TOO_LARGE` (เกิน 200,000 แถว) · `503 UPSTREAM_UNAVAILABLE`

### R-16 – R-19 รายงานที่บันทึกไว้ / ส่งอัตโนมัติ
```ts
ReportSubscription {
  id; name: "SLA รายเดือน · ผู้บริหาร"; ownerId;
  reportCode; filter: object;                         // period แบบสัมพัทธ์: { relative: "LAST_MONTH" | "LAST_7_DAYS" | "LAST_6_MONTHS" }
  schedule: { kind: "MONTHLY"; dayOfMonth: 1; time: "08:00"; timezone: "Asia/Bangkok" }   // MONTHLY | WEEKLY(dayOfWeek) | ON_EVENT
  event?: { type: "FLIGHT_COMPLETED"; airlineCode: "XC" };   // "Audit · XC ทุกเที่ยว" ★ Q5
  recipients: { userIds: number[]; roles?: string[] };       // ผู้รับต้องมีสิทธิ์ดูรายงานนั้น ณ เวลาส่ง
  format; lang; isActive; rowVersion;
}
```
- R-16 body `{ reportCode?, mineOnly?: true }` · R-17 สร้าง · R-18 แก้ (ส่ง `rowVersion`) · R-19 ลบ (เฉพาะเจ้าของ)
- ส่งทางอีเมลเป็นลิงก์ (ไม่แนบไฟล์ที่มีข้อมูลส่วนบุคคล) · ผู้รับที่ไม่มีสิทธิ์ ณ เวลาส่งถูกข้าม · audit หมวด `SETTING`

---

## 4. ผู้ใช้ปัจจุบัน

### S-01 `GET /roster/me`
```jsonc
{
  "responseData": {
    "user": { "userId": 501, "staffId": 1001, "employeeNo": "P0101", "nameTh": "วรเชษฐ์ พ.", "nameEn": "Worachet P." },
    "roles": [
      { "role": "PLANNER", "stationCodes": ["*"], "isActing": false, "validFrom": null, "validTo": null, "source": "SSO" },
      { "role": "STATION_MANAGER", "stationCodes": ["HKT"], "isActing": true, "validFrom": "2026-12-01", "validTo": "2026-12-15", "source": "PLATFORM" }
    ],
    "permissions": [                                    // สิทธิ์การทำงาน (32d) หลังรวมทุกบทบาท
      { "code": "ROSTER_EDIT", "stationCodes": ["*"] },
      { "code": "ROSTER_APPROVE", "stationCodes": ["HKT"] },
      { "code": "RULE_PROPOSE", "stationCodes": ["*"] },
      { "code": "RULE_APPROVE", "stationCodes": ["*"], "ownerRoles": ["PLANNING"] },   // ปุ่มอนุมัติแสดงเฉพาะกฎที่ ownerRole อยู่ในรายการ
      { "code": "SOFT_WEIGHT_EDIT", "stationCodes": ["*"] },
      { "code": "AUDIT_VIEW", "stationCodes": ["*"], "categories": ["ROSTER","ASSIGNMENT","RULE","SETTING","DATA","NOTIFICATION","REQUEST"] }
    ],
    "menus": [{ "menuCode": "ROSTER_RULES", "canView": true, "canCreate": true, "canEdit": true, "canDelete": false, "canExport": true }],   // จากระบบสิทธิ์เดิมของ SAMS
    "preferences": { "lang": "th", "timeDisplay": "LT", "defaultStationCode": "BKK", "landing": "OPS_ALL_STATIONS" },
    "viewLabel": "PLANNER"                              // "มุมมอง Planner" ในส่วนล่างของ sidebar
  }
}
```
**กติกา**
- `permissions[].code` เป็นรายการปิด (ภาคผนวก A) · frontend ใช้ซ่อน/แสดงปุ่ม · server ตรวจซ้ำทุก request
- รักษาการที่หมดอายุไม่ถูกส่ง · `stationCodes: ["*"]` = ทุกสถานี
- ค่า `lang` เริ่มต้นจาก Human OS หรือ `Accept-Language`
- ไม่ cache ฝั่ง server · frontend cache ได้ 5 นาที และโหลดใหม่เมื่อได้ `403`

### S-02 `PUT /roster/me/preferences`
Body `{ "lang": "en", "timeDisplay": "UTC", "defaultStationCode": "HKT" }` · บันทึกต่อผู้ใช้ · ไม่ audit

---

## 5. กฎ & น้ำหนัก (30)

### 5.1 โมเดล
```ts
RuleTemplate {
  code: "MAX_HOURS_ROLLING";                // ภาคผนวก B
  kind: "HARD"|"SOFT";
  paramsSchema: { name: "maxMinutes"; type: "INT"|"DECIMAL"|"BOOL"|"ENUM"|"TIME"|"CODE_LIST"; unit?: "MIN"|"DAY"|"NIGHT"|"COUNT"|"PCT";
                  strictness: "LOWER_IS_STRICTER"|"HIGHER_IS_STRICTER"|"NONE"; required: boolean }[];
  allowedActions: ("BLOCK"|"WARN"|"APPROVAL_REQUIRED"|"CALCULATE")[];
  hoursBasis?: "DUTY"|"NET";                // กฎความล้าใช้ duty · กฎแรงงานใช้สุทธิ
  isAvailable: boolean;                     // false = มีคำขอแล้วแต่ยังไม่พัฒนา
}

RuleSet {
  ruleSetId; code: "ORG"|"TH"|"JP"|"BKK";
  layer: "ORG"|"COUNTRY"|"EMPLOYMENT_GROUP"|"STATION";
  countryCode?; employmentGroupId?; stationCode?;
  name; status: "DRAFT"|"ACTIVE";
  notes: { id; text; templateRequestId? }[];   // กฎที่ยังไม่มีแม่แบบ (ไม่ถูกใช้ตรวจ)
}

Rule (ตาม 00 §7.7 + ส่วนขยาย) {
  ruleId; code: "REST_BETWEEN_SHIFTS"; name: string (รหัสข้อความ); template;
  kind; params: { minMinutes: 540 }; action; scope: { layer; code };
  ruleSetId;
  sourceRef: "IFA C.6.7";                    // แหล่งที่เป็นตัวกำหนดค่า (เข้มสุด)
  references: { ref: "IFA C.6.7"; params: { minMinutes: 540 } }[]   // ทุกแหล่ง ใช้ตรวจ "ไม่หลวมกว่าแหล่ง"
             | { ref: "AMO 8"; params: { minMinutes: 480 } }[];
  ownerRole: "QA"|"HR"|"PLANNING"; effectiveFrom: "2027-01-01";
  version: 3; status: "DRAFT"|"PENDING_APPROVAL"|"ACTIVE"|"REJECTED"|"RETIRED";
  isEnabled: boolean;                        // false = "ยังไม่ใช้" (เช่น งานอันตราย)
  weight?: number;                           // soft · 0–10
  proposedBy?; proposedAt?; approvedBy?; approvedAt?; changeReason?;
  pendingInterpretation?: boolean;           // "รอ HR / QA ยืนยันการตีความ"
  rowVersion;
}
```
- กฎ 1 ข้อ (`ruleId`) มีหลายเวอร์ชัน · มีได้ ACTIVE ≤ 1 เวอร์ชันต่อช่วงวันที่มีผล และ DRAFT/PENDING ≤ 1 เวอร์ชัน
- ตาราง (`RosterPeriod`) ผูกกับ `ruleSetVersion` ของสถานี ณ เวลาสร้าง/publish (ข้อตกลง §4) · กฎที่อนุมัติแล้วมีผลกับรอบที่เริ่ม ≥ `effectiveFrom` และร่างที่ยังไม่ publish เท่านั้น ไม่ย้อนแก้ตารางที่ publish แล้ว
- `ruleSetVersion` ของสถานี (เช่น `BKK-2026.11-v3`) เพิ่มขึ้นทุกครั้งที่มีกฎใดในชั้นที่ใช้กับสถานีนั้นเปลี่ยนเป็น ACTIVE

### S-03 `GET /roster/rule-templates?kind=HARD`
คืน `RuleTemplate[]` · frontend ใช้สร้างฟอร์ม params

### S-04 `POST /roster/rule-template-requests` · ขอแม่แบบกฎใหม่
```jsonc
{ "ruleSetId": 31, "title": "Japan overtime cap per agreement (Art. 36)", "description": "…", "exampleParams": { "monthlyMin": 2700, "yearlyMin": 21600 }, "sourceRef": "Labor Standards Act Art. 36", "stationCode": "FUK" }
```
→ `{ "templateRequestId": 12, "status": "SUBMITTED" }` · ระบบเพิ่ม `RuleSet.notes[]` ให้อัตโนมัติ · แจ้งทีมพัฒนา (อีเมล / ระบบ ticket ★ Q6) · audit `SETTING`

### S-05 `GET /roster/rule-sets?layer=COUNTRY` · S-06 `POST /roster/rule-sets`
S-06 body `{ "code": "JP", "layer": "COUNTRY", "countryCode": "JP", "name": "Japan · Labor Standards Act", "copyFromRuleSetId": 2 }` → สร้างชุดกฎสถานะ DRAFT พร้อมกฎร่างที่คัดลอกมา (ถ้ามี) · บทบาท: HR (แรงงาน), QA (ความล้า/สิทธิ์), CO

### S-07 `POST /roster/rules/search`
```jsonc
{ "ruleSetIds": [1, 2], "kind": "HARD", "ownerRoles": ["QA"], "statuses": ["ACTIVE", "PENDING_APPROVAL"], "includePendingDraft": true }
```
→ `Rule[]` (เวอร์ชัน ACTIVE) + `pendingDraft?: Rule` ของแต่ละข้อ + `canPropose`, `canApprove` (คำนวณต่อผู้ใช้)

### S-08 `GET /roster/rules/{ruleId}` → `{ rule, versions: Rule[], usedByStations: string[] }`

### S-09 `POST /roster/rules` · สร้างกฎ (ร่าง)
```jsonc
{ "ruleSetId": 31, "template": "TIERED_BREAK", "code": "JP_BREAK_TIERED", "kind": "HARD",
  "params": { "tiers": [{ "afterMin": 360, "breakMin": 45 }, { "afterMin": 480, "breakMin": 60 }] },
  "action": "CALCULATE", "ownerRole": "HR", "sourceRef": "LSA Art. 34",
  "references": [{ "ref": "LSA Art. 34", "params": { "tiers": [{ "afterMin": 360, "breakMin": 45 }, { "afterMin": 480, "breakMin": 60 }] } }],
  "effectiveFrom": "2027-04-01", "changeReason": "New country setup" }
```
→ `Rule` (status DRAFT, version 1)

### S-10 `PUT /roster/rules/{ruleId}` · แก้กฎ
```jsonc
{ "params": { "maxNights": 3 }, "action": "BLOCK", "effectiveFrom": "2027-01-01", "changeReason": "Tighten for 12h shifts", "rowVersion": 7, "dryRun": false }
```
- ถ้ายังไม่มีร่าง → สร้างเวอร์ชันร่างใหม่จาก ACTIVE · มีร่างของผู้ใช้อยู่แล้ว → แก้ร่างนั้น · ร่างของคนอื่น → `409 INVALID_STATE`
- **ตรวจ "ไม่หลวมกว่าแหล่งอ้างอิง"**: เทียบทุก param ที่ `strictness ≠ NONE` กับทุก `references[]` ของกฎข้อนั้น และกับกฎข้อเดียวกันในชั้นบน (ORG) → หลวมกว่า = `422 RULE_LOOSER_THAN_SOURCE` พร้อม `{ param, value, strictestRef, strictestValue }` · เข้มกว่าได้
- เปลี่ยน `ownerRole`, `sourceRef`, `references` ได้เฉพาะ QA/HR/CO ★ Q7
- `dryRun: true` คืนผลตรวจ + ผลกระทบย่อ (เหมือน S-12 แบบไม่ละเอียด) โดยไม่บันทึก

### S-11 `DELETE /roster/rules/{ruleId}/draft` · ทิ้งร่างของตัวเอง (สถานะ DRAFT/REJECTED)

### S-12 `POST /roster/rules/{ruleId}/impact` · ทดสอบกับตารางและแผน
Body `{ "draftVersion": 8 }` หรือ `{ "params": {...} }` (ค่าที่ยังไม่บันทึก)
```jsonc
{
  "responseData": {
    "draftRosters": [{ "periodId": 301, "stationCode": "BKK", "month": "2027-01", "newViolations": 4, "severity": "BLOCK" }, { "periodId": 305, "stationCode": "HKT", "month": "2027-01", "newViolations": 2 }],
    "publishedRosters": { "affected": false, "reasonCode": "EFFECTIVE_NEXT_PERIOD" },
    "manpower": [{ "stationCode": "BKK", "csDelta": 1, "mechDelta": 1, "scenario": "BASE" }],
    "computedAt": "2026-12-06T04:00:00Z"
  }
}
```
ใช้ rule engine ตัวเดียวกับทุกการเขียน · ถ้าใช้เวลาเกิน 10 วินาที คืน `202 { jobId }` แล้วดึงผลด้วย `GET /roster/rules/impact-jobs/{jobId}` ★

### S-13 `POST /roster/rules/{ruleId}/submit`
Body `{ "comment": "…" }` → ร่างเป็น `PENDING_APPROVAL` · แจ้งผู้มีบทบาทตาม `ownerRole` (WEB + EMAIL) · ตรวจ S-10 ซ้ำ

### S-14 `POST /roster/rules/{ruleId}/approve` · S-15 `/reject` · S-16 `/retire`
- S-14 body `{ "version": 8, "comment": "…" }` · ผู้อนุมัติต้องมี `RULE_APPROVE` ที่ `ownerRoles` ครอบคลุม `rule.ownerRole`: QA → บทบาท QA · HR → บทบาท HR · PLANNING → LM Manager ★ Q8 · ผู้เสนออนุมัติเองไม่ได้ (`403 SELF_APPROVAL_NOT_ALLOWED`) · ไม่ใช่เจ้าของ → `403 RULE_OWNER_ONLY`
- อนุมัติแล้ว: เวอร์ชันเดิมได้ `effectiveTo = effectiveFrom − 1`, ร่างเป็น ACTIVE, เพิ่ม `ruleSetVersion` ของสถานีที่ได้รับผล, แจ้ง Planner ของสถานีที่มีร่างติดกฎเพิ่ม
- S-15 body `{ "version": 8, "reason": { "code": "INTERPRETATION", "text": "…" } }` (เหตุผลบังคับ)
- S-16 body `{ "effectiveFrom": "2027-02-01", "reason": {...} }` · สร้างเวอร์ชัน RETIRED ผ่านการอนุมัติแบบเดียวกัน (ผู้เรียกที่ไม่ใช่เจ้าของ → สร้างเป็นคำขอ PENDING)

**Audit** ทุก S-09–S-16: entity `Rule`, before/after params, reason, ผู้เสนอ/ผู้อนุมัติ · หมวด `RULE`
**Error** `403 FORBIDDEN` · `403 RULE_OWNER_ONLY` · `403 SELF_APPROVAL_NOT_ALLOWED` · `409 VERSION_CONFLICT` · `409 INVALID_STATE` · `422 RULE_LOOSER_THAN_SOURCE` · `400 VALIDATION_FAILED` (params ไม่ตรง schema)

### S-17 `POST /roster/rules/effective` · กฎที่มีผลจริง (เข้มสุดชนะ)
Body `{ "stationCode": "BKK", "employmentGroupId": 1, "staffId": null, "date": "2027-01-15", "includeDrafts": false }` (หน้า 30 ตัวเลือก "ใช้กับ: สถานีในไทย · พนักงานไทย")
```jsonc
{
  "responseData": {
    "ruleSetVersion": "BKK-2027.01-v1",
    "layers": [{ "layer": "ORG", "ruleSetId": 1 }, { "layer": "COUNTRY", "ruleSetId": 2 }, { "layer": "EMPLOYMENT_GROUP", "ruleSetId": 5 }, { "layer": "STATION", "ruleSetId": 11 }],
    "rules": [{
      "code": "CONSECUTIVE_NIGHTS_12H", "kind": "HARD",
      "applied": { "ruleId": 21, "version": 3, "layer": "ORG", "params": { "maxNights": 4 }, "action": "BLOCK", "ownerRole": "QA" },
      "candidates": [                                  // ทุกแหล่ง/ทุกชั้น · ✓ = ตัวที่ใช้
        { "source": "IFA C.6.6", "layer": "ORG", "params": { "maxNights": 4 }, "isApplied": true },
        { "source": "AMO 7", "layer": "COUNTRY", "params": { "maxNights": 7 }, "isApplied": false }
      ],
      "resolution": "STRICTEST"                        // STRICTEST (ความปลอดภัย/ความล้า) | EMPLOYMENT_GROUP (กฎแรงงาน) | MOST_SPECIFIC (นโยบาย/soft)
    }]
  }
}
```
**กติกาการเลือก** (ข้อกำหนด §8, หน้า 32b): ความปลอดภัย/ความล้า = ค่าเข้มสุดของทุกชั้นที่ใช้กับคนนั้น · กฎแรงงาน = ชุดของกลุ่มการจ้างของคน (ไม่ใช่สถานีที่ไปทำงาน) · ค่าตั้งนโยบายและ soft = ชั้นที่เจาะจงที่สุด (สถานี > ประเทศ > องค์กร) · การจัดหมวดเก็บใน `RuleTemplate` / `Rule.code` ★

### S-18 `GET /roster/soft-weights?stationCode=HKT`
```jsonc
{ "responseData": [{ "ruleCode": "MINIMIZE_OT", "ruleId": 40, "orgWeight": 7, "stationWeight": 9, "effectiveWeight": 9, "lastChange": { "by": 1301, "role": "STATION_MANAGER", "at": "2026-11-01T03:00:00Z" } }] }
```
### S-19 `PUT /roster/soft-weights`
```jsonc
{ "stationCode": "HKT",            // null = ค่าองค์กร (Planning เท่านั้น)
  "items": [{ "ruleCode": "MINIMIZE_OT", "weight": 9 }, { "ruleCode": "BALANCE_NIGHTS", "weight": null }],   // null = กลับไปใช้ค่าองค์กร
  "changeReason": "High season", "rowVersion": 4 }
```
- น้ำหนัก 0–10 · **ไม่ต้องอนุมัติ** (บันทึก audit `RULE`) ★ Q8 · SM แก้ได้เฉพาะสถานีตัวเอง · ค่าต่อรอบ (per run) ส่งใน body ของ auto-roster (ไฟล์ `02`) ไม่บันทึกที่นี่
- มีผลกับ auto-roster ครั้งถัดไป · ไม่เปลี่ยนตารางที่สร้างแล้ว

---

## 6. กะ รูปแบบหมุนเวียน ข้อยกเว้นรายคน (24)

### 6.1 โมเดล
```ts
ShiftCode (00 §7.5 + ส่วนขยาย) {
  shiftCodeId; code: "N13"; stationCode; name; type; segments; breakMinutes; dutyMinutes; netMinutes;
  crossesMidnight: boolean; handoverOverlapMin: 60; countsAsPosition: boolean; effectiveFrom: "2027-01-01";
  source: "HUMAN_OS"|"PLATFORM"; sourceRef?; syncedAt?;
  status: "ACTIVE"|"PENDING_HR"|"REJECTED"|"INACTIVE";
  pendingNote?: { code: "SPLIT_IDLE_TIME_PENDING_HR" };   // "ช่วงว่างรอ HR (ม.27)"
  rowVersion;
}
RotationPattern {
  patternId; stationCode; name: "HKT ไฮซีซั่น"; cycleDays: 7;
  days: { dayNo: 1; shiftCode: "D13" | null }[];          // null = หยุด
  activeMonths: number[];                                 // [1,2,3,4,11,12]
  stats: { shiftsPerWeek: 4.0; netMinPerWeek: 2880; shiftsPerYear: 208; minRestMin: 660 };   // server คำนวณ
  status: "ACTIVE"|"DRAFT"; rowVersion;
}
TeamPatternAssignment { teamId; patternId; patternStartDay: 1; anchorDate: "2027-01-01" }   // day 1 ของรอบตรงกับ anchorDate → ต่อเนื่องข้ามเดือน
ShiftException {
  id; staffId; stationCode;
  rule: { kind: "ONLY_SHIFTS"|"NO_NIGHT"|"WEEKDAYS_ONLY"|"FOLLOW_MENTOR"|"USE_PATTERN"; shiftCodes?; weekdays?; mentorStaffId?; patternId?; teamId? };
  from; to?;                          // to = null → ต้องมี reviewEveryMonths + nextReviewDate
  reviewEveryMonths?; nextReviewDate?;
  reasonCode: "HEALTH"|"POSITION"|"PERSONAL"|"OJT"|"ROTATE";   // เก็บเฉพาะหมวด ไม่เก็บรายละเอียดสุขภาพ
  approverRole: "HR"|"STATION_MANAGER"|"PLANNING";
  status: "PENDING"|"APPROVED"|"REJECTED"|"AUTO"|"EXPIRED";    // AUTO = สร้างจากแผน rotate
  sourceRef?: { kind: "ROTATION_PLAN"; id };
  rowVersion;
}
```

### S-20 `POST /roster/shift-codes/search`
Body `{ "stationCode": "HKT", "includeInactive": false, "asOfDate": "2027-01-01" }` → `ShiftCode[]` + `dataFreshness` ของ Human OS

### S-21 `POST /roster/shift-codes` · เสนอกะใหม่ของสถานี
```jsonc
{ "stationCode": "HKT", "code": "S", "name": "Split", "type": "SPLIT",
  "segments": [{ "start": "07:30", "end": "10:30" }, { "start": "15:30", "end": "21:00" }],
  "breakMinutes": 60, "handoverOverlapMin": 0, "countsAsPosition": true, "effectiveFrom": "2027-01-01", "dryRun": true }
```
`dryRun` คืน `ShiftSetupCheck`:
```jsonc
{ "items": [
  { "code": "COVERS_24H", "ok": true, "params": { "shiftCodes": ["D13","N13"] } },
  { "code": "MIN_REST_BETWEEN", "ok": true, "params": { "minRestMin": 660, "requiredMin": 540 } },
  { "code": "MAX_CONSECUTIVE_NIGHTS", "ok": true, "params": { "max": 2 } },
  { "code": "AVG_WEEKLY_HOURS", "ok": false, "severity": "WARN", "params": { "avgNetMinPerWeek": 2880 }, "needs": "HR_CONFIRM" },
  { "code": "TEAM_IN_EVERY_SHIFT", "ok": true }
],
  "manpowerImpact": { "stationCode": "HKT", "shiftsPerPersonYear": { "from": 182, "to": 208 }, "csRequired": { "from": 9, "to": 8 } } }
```
บันทึกจริง → `status: PENDING_HR` · `source: PLATFORM` · แจ้ง HR · ส่งไป Human OS หลัง HR ยืนยัน (ระยะ 1 HR สร้างรหัสใน Human OS เอง ★ Q16)

### S-22 `PUT /roster/shift-codes/{shiftCodeId}`
- กะ `source: HUMAN_OS`: แก้ได้เฉพาะ `handoverOverlapMin`, `countsAsPosition`, `name` ที่แสดง · แก้เวลา/segments → `409 READ_ONLY_SOURCE`
- กะ `source: PLATFORM`: แก้ได้ทุก field → `PENDING_HR` ใหม่ (ค่าเดิมยังใช้จนกว่า HR ยืนยัน)
- รองรับ `dryRun` (คืน `ShiftSetupCheck`) · ส่ง `rowVersion`

### S-23 `POST /roster/shift-codes/{shiftCodeId}/approve` · `/reject`
HR เท่านั้น · reject ต้องมี `reason` · audit `SETTING`

### S-24 `POST /roster/stations/{stationCode}/shift-setup/copy`
Body `{ "fromStationCode": "BKK" | null, "templateCode": "TWO_SHIFT_13H" | null, "include": ["SHIFT_CODES","PATTERNS"] }` → คืนร่าง (ไม่บันทึก) ให้ผู้ใช้ปรับแล้วเรียก S-21 / S-26

### S-25 – S-28 รูปแบบหมุนเวียน
- S-25 body `{ "stationCode": "HKT" }` → `RotationPattern[]` พร้อม `stats` และ `usedByTeamIds`
- S-26 body = `RotationPattern` (ไม่มี `stats`) + `dryRun?` → คืน `stats` + `ShiftSetupCheck` (ตรวจกับกฎที่มีผล S-17: พักระหว่างกะ กะดึกติดกัน วันหยุด 7 วัน ชั่วโมง 7 วัน)
- S-27 แก้ (`rowVersion`) · pattern ที่ทีมใช้อยู่: มีผลตาม `effectiveFrom` ใน body (ไม่ย้อนแก้ตารางที่ publish แล้ว)
- S-28 ลบได้เมื่อไม่มีทีมใช้ ไม่งั้น `409 IN_USE`

### S-29 `GET /roster/stations/{stationCode}/rotation-calendar?from=2027-01-01&to=2027-01-14`
```jsonc
{ "responseData": {
  "days": ["2027-01-01", "…"],
  "teams": [{ "teamId": 11, "name": "A", "patternId": 3, "patternStartDay": 1, "cells": ["D13","D13","N13","N13",null,null,null] }],
  "teamsPerShift": [{ "date": "2027-01-01", "counts": { "D13": 1, "N13": 1 }, "gap": false }],
  "patternSwitches": [{ "date": "2027-05-01", "fromPatternId": 3, "toPatternId": 4 }]   // เปลี่ยนตามฤดู
} }
```
คำนวณจาก `anchorDate` + `cycleDays` จึงต่อเนื่องข้ามเดือนและข้ามรอบตาราง · วันที่ไม่มีทีมในกะ D หรือ N → `gap: true`

### S-30 – S-33 ข้อยกเว้นรายคน
- S-30 body `{ "stationCode": "HKT", "statuses": ["PENDING","APPROVED","AUTO"] }` → `ShiftException[]` + `summary { noNightCount: 3, rotatingNightCount: 10, noNightPct: 23, thresholdPct: 20, exceedsThreshold: true }` (เกณฑ์จากสมมติฐาน Manpower ไฟล์ `05`)
- S-31 body = `ShiftException` + `dryRun?` → `dryRun` คืน `summary` หลังเพิ่ม · เกินเกณฑ์ = WARN (บันทึกได้ ต้องมี `overrideReasons`) · ผู้สร้าง: PL, SM◐ · `approverRole` ตั้งตาม `reasonCode` (HEALTH/PERSONAL → HR, POSITION/OJT → STATION_MANAGER, ROTATE → AUTO)
- S-32 แก้ / บันทึกการทบทวน (`nextReviewDate`) · S-33 approve/reject ตาม `approverRole` (SM◐ เฉพาะสถานีตัวเอง)
- **PDPA**: `reasonCode` เห็นเฉพาะ PL, SM◐, HR · บทบาทอื่นเห็นเพียง "มีข้อยกเว้น" · audit `SETTING` ทุกการเขียน
- ข้อยกเว้น `ROTATE` สร้าง/ลบโดยระบบจากแผน rotate (ไฟล์ `05`) แก้ที่นี่ไม่ได้ (`409 READ_ONLY_SOURCE`)

---

## 7. ทีม (24b)

### S-34 `POST /roster/teams/search`
Body `{ "stationCode": "HKT", "asOfDate": "2027-01-01" }`
```jsonc
{ "responseData": {
  "source": { "phase": 1, "source": "HUMAN_OS", "syncedAt": "2026-12-05T23:00:00Z" },   // ระยะ 1 อ่านจาก Human OS ★ Q16
  "effectiveFrom": "2027-01-01", "rowVersion": 12,
  "teams": [{
    "teamId": 11, "name": "A", "shiftLeadStaffId": 2201, "rotationPatternId": 3, "patternStartDay": 1,
    "members": [{ "staffId": 2201, "role": "MEMBER", "position": "CS", "capabilities": ["B1:A320","B1:B737"], "isActive": true },
                { "staffId": 2240, "role": "MENTOR", "position": "MECH", "menteeStaffIds": [2250] }],
    "capabilitySummary": [{ "key": "A320", "ok": true }, { "key": "B787", "ok": false }, { "key": "B2", "ok": false }, { "key": "OJT_WITH_MENTOR", "ok": true }]
  }]
} }
```

### S-35 `PUT /roster/stations/{stationCode}/teams` · บันทึกชุดทีม
```jsonc
{ "effectiveFrom": "2027-01-01", "rowVersion": 12,
  "teams": [{ "teamId": 11, "name": "A", "shiftLeadStaffId": 2201, "rotationPatternId": 3, "patternStartDay": 1, "members": [{ "staffId": 2201, "role": "MEMBER" }] }],
  "overrideReasons": [{ "ruleCode": "TEAM_COVERAGE_GAP", "reasonCode": "ACCEPTED_GAP", "text": "…" }] }
```
- คนหนึ่งอยู่ได้ 1 ทีมต่อช่วงวันที่ · OJT ต้องอยู่ทีมเดียวกับ mentor (`BLOCK` ตามกฎ OJT) · ผลตรวจครอบคลุม (S-36) ที่เป็น WARN ต้องมี `overrideReasons`
- ระยะ 1: บันทึกเป็น "แผนทีม" ใน Platform แล้วแจ้ง HR ให้แก้ใน Human OS (`humanOsSync: "PROPOSED"`) · ระยะ 2: ส่งไป Human OS อัตโนมัติ ★ Q16
- หลังบันทึก ตอบ `{ "rosterDraftsAffected": [{ "periodId": 305, "month": "2027-01" }] }` ให้ frontend เสนอ "สร้างร่างใหม่" (ไฟล์ `02`)
- audit `SETTING` · Error `409 VERSION_CONFLICT`, `422 RULE_BLOCKED`, `422 OVERRIDE_REASON_REQUIRED`

### S-36 `POST /roster/stations/{stationCode}/teams/coverage-check`
Body `{ "teams": [...] (ร่างที่ยังไม่บันทึก หรือว่าง = ชุดปัจจุบัน), "flightMonth": "2027-01" }`
```jsonc
{ "responseData": {
  "flightSource": { "source": "AOG", "syncedAt": "…", "month": "2027-01" },
  "gaps": [
    { "teamId": 13, "code": "MISSING_CAPABILITY", "severity": "WARN", "params": { "capability": "B1:A350", "flightsPerWeek": 4, "airlineCodes": ["TR"], "shiftType": "NIGHT", "whenInCycle": "ALWAYS_WHEN_ON_NIGHT" } },
    { "teamId": 13, "code": "OJT_SEPARATED_FROM_MENTOR", "severity": "BLOCK", "params": { "ojtStaffId": 2250, "mentorStaffId": 2240, "mentorTeamId": 11 } },
    { "teamId": 14, "code": "INACTIVE_REDUCES_CS", "severity": "WARN", "params": { "staffId": 2260, "csRemaining": 2 } }
  ]
} }
```
เทียบแต่ละทีมกับเที่ยวบิน (Current · ให้บริการ) ที่ตกในกะที่ทีมจะทำตลอดรอบหมุนเวียน · ใช้ manning ที่ resolve แล้ว (S-44) และ capability จาก QA

### S-37 `POST /roster/stations/{stationCode}/teams/suggest-moves`
Body `{ "teams": [...], "flightMonth": "2027-01", "maxMoves": 3, "keepShiftLeads": true }`
```jsonc
{ "responseData": { "suggestions": [{
  "suggestionId": "m2",
  "moves": [{ "staffId": 2230, "fromTeamId": 12, "toTeamId": 11 }, { "staffId": 2240, "fromTeamId": 11, "toTeamId": 13, "withMentees": [2250] }],
  "resolves": ["MISSING_CAPABILITY:13:B1:A350", "OJT_SEPARATED_FROM_MENTOR:13"],
  "creates": [],
  "resultSummary": { "allTeamsCover": ["A350"], "teamSizes": { "12": { "cs": 1, "mech": 1 } } },
  "requiresPair": null
}] } }
```
ข้อเสนอคำนึงคู่ mentor–OJT (ย้ายด้วยกัน) และไม่ย้ายหัวหน้ากะ · ระบบไม่ย้ายเอง frontend นำ `moves` ไปปรับร่างแล้วเรียก S-36 / S-35

### S-38 `POST /roster/stations/{stationCode}/teams/auto-draft`
Body `{ "teamCount": 4, "rotationPatternId": 3, "effectiveFrom": "2027-04-01", "staffIds": null (null = ทุกคนที่อยู่จริงในสถานี), "reason": "NEW_STATION"|"NEW_SEASON" }` → ร่าง `teams[]` + ผล S-36 · ไม่บันทึก · ใช้ในขั้น 6 ของ wizard ด้วย

---

## 8. Manning standard (29)

### 8.1 กติกา
- ลำดับความเจาะจง (ข้อกำหนด §5.2): `CUSTOMER_TYPE_WORK` (ลูกค้า + แบบเครื่อง + ประเภทงาน) → `CUSTOMER_WORK` → `STATION_WORK` → `ORG_DEFAULT` · ใช้ระดับแรกที่มีกฎ `APPROVED` ที่มีผล ณ วันที่เที่ยวบิน
- ข้อมูลสัญญาจาก Commercial อ่านอย่างเดียว · Planning แปลงเป็นจำนวนคน · LM Manager อนุมัติ · ระหว่างรออนุมัติ ค่าเดิมยังใช้ (แสดงป้าย "แก้แล้ว รออนุมัติ")
- สัญญาเปลี่ยน (Commercial sync) → ระบบตั้ง `reviewStatus = CONTRACT_CHANGED` ของลูกค้านั้น และแจ้ง Planner
- เปลี่ยนค่า → audit `SETTING` + แจ้งแผนกำลังคน (ไฟล์ `05`) ให้คำนวณใหม่

### S-39 `POST /roster/manning-standards/search`
Body `{ "stationCode": "BKK", "airlineCodes": [], "aircraftTypeCodes": [], "workTypes": [], "includeDefaults": true, "includePending": true }`
```jsonc
{ "responseData": {
  "summary": { "ruleCount": 38, "customerCount": 6 },
  "alerts": [{ "code": "NEW_CONTRACT_NO_STANDARD", "params": { "airlineCode": "XE", "stationCode": "BKK", "aircraftTypeCode": "A320", "startDate": "2027-03-01", "contractRef": "XE-2027-01" } }],
  "items": [{
    "id": 77, "level": "CUSTOMER_TYPE_WORK", "airlineCode": "DRK", "aircraftTypeCode": "A319", "stationCode": "BKK", "workType": "NIGHTSTOP",
    "workTypeLabel": "NIGHTSTOP_DAILY",                       // ชนิดงานย่อยตามสัญญา ★ Q17
    "b1": 1, "b2": 1, "mech": 1,
    "extraQualifications": [], "arriveBeforeStaMin": 15,
    "receiveWindow": null, "releaseWindow": null,
    "contractRef": "DRK-2026-07 §3", "status": "APPROVED", "effectiveFrom": "2026-07-01",
    "pendingChange": { "id": 78, "mech": 2, "status": "PENDING_APPROVAL", "proposedBy": 1001, "proposedAt": "2026-12-12T03:02:00Z" },
    "rowVersion": 5
  }]
} }
```

### S-40 `GET /roster/manning-standards/{id}` → `{ standard, history: [{ version, changes, by, at, reason, approvedBy }], contract: CommercialContract | null }`

### S-41 `POST /roster/manning-standards`
Body `{ "level", "airlineCode", "aircraftTypeCode", "stationCode", "workType", "b1", "b2", "mech", "extraQualifications", "arriveBeforeStaMin", "receiveWindow", "releaseWindow", "contractRef", "effectiveFrom", "copyFromId": 41 | null, "templateCode": "A320_FAMILY" | null, "changeReason" }` → status `DRAFT`

### S-42 `PUT /roster/manning-standards/{id}`
แก้กฎ APPROVED → สร้างเวอร์ชันร่างใหม่ (`pendingChange`) · `dryRun: true` คืน
```jsonc
{ "impact": { "flightsPerWeek": 14, "shiftTypes": ["NIGHT"], "manpowerDelta": { "stationCode": "BKK", "mech": 2, "cs": 0 } } }
```
ลด B1/B2 ต่ำกว่าค่าในสัญญา (ถ้าสัญญาระบุ) → `422 RULE_LOOSER_THAN_SOURCE`

### S-43 `POST /roster/manning-standards/{id}/submit` · `/approve` · `/reject`
submit: PL · approve/reject: LM Manager (`MANNING_APPROVE`) ไม่ใช่ผู้เสนอ · reject ต้องมีเหตุผล · Error `403 SELF_APPROVAL_NOT_ALLOWED`, `409 INVALID_STATE`

### S-44 `POST /roster/manning-standards/resolve`
Body `{ "stationCode": "BKK", "airlineCode": "DRK", "aircraftTypeCode": "A319", "workType": "NIGHTSTOP", "date": "2027-01-10" }` หรือ `{ "flightId": 55120 }`
```jsonc
{ "responseData": { "applied": { "id": 77, "level": "CUSTOMER_TYPE_WORK", "b1": 1, "b2": 1, "mech": 1 },
  "chain": [{ "level": "CUSTOMER_TYPE_WORK", "id": 77, "found": true }, { "level": "CUSTOMER_WORK", "found": false }, { "level": "STATION_WORK", "id": 3, "found": true }, { "level": "ORG_DEFAULT", "id": 1, "found": true }] } }
```

### S-45 `POST /roster/commercial-contracts/search`
Body `{ "stationCode": "BKK", "airlineCode": "DRK" }` → `CommercialContract { contractRef; airlineCode; stationCode; scope: string[]; validFrom; validTo?; sla: { code; params }; registryUrl; source: "COMMERCIAL"; syncedAt }` · อ่านอย่างเดียว · ทะเบียนสัญญายังไม่มี API ★ Q17

### S-46 `POST /roster/manning-standards/default-customers`
Body `{ "stationCode": "BKK", "flightMonth": "2027-04", "page": 1, "perPage": 50 }`
→ `[{ airlineCode, airlineName, flightsPerWeek, reviewStatus: "NOT_REVIEWED"|"CONTRACT_CHANGED"|"REVIEWED_USE_DEFAULT"|"NEEDS_SPECIFIC", reviewedBy?, reviewedAt? }]` เรียงเที่ยว/สัปดาห์ · `total` = ลูกค้าทั้งหมดที่ยังใช้ค่าเริ่มต้น

### S-47 `PUT /roster/manning-standards/default-customers/{stationCode}/{airlineCode}`
Body `{ "reviewStatus": "REVIEWED_USE_DEFAULT", "note": "…" }` · PL · audit `SETTING`

---

## 9. วันหยุด & ช่วงห้ามลา (31)

### S-48 `GET /roster/holiday-calendars?countryCode=TH&year=2027`
```jsonc
{ "responseData": { "calendarId": 4, "countryCode": "TH", "year": 2027, "source": "HUMAN_OS", "syncedAt": "…",
  "holidays": [{ "date": "2027-01-01", "nameTh": "วันขึ้นปีใหม่", "nameEn": "New Year's Day", "kind": "PUBLIC", "isTentative": false },
               { "date": null, "nameTh": "มาฆบูชา", "nameEn": "Makha Bucha", "kind": "PUBLIC", "isTentative": true }] } }   // รอประกาศ HR
```
อ่านอย่างเดียว · ปฏิทินผูกกับ `EmploymentGroup.holidayCalendarId`

### S-49 – S-52 ช่วงห้ามลา
```ts
LeaveBlackout {
  id; countryCode; stationCodes: string[] | ["*"];       // ["*"] = ทุกสถานีในประเทศ
  type: "BLACKOUT"|"LIMITED";
  dateFrom?: "2027-04-10"; dateTo?: "2027-04-17";
  holidayRef?: { code: "CHINESE_NEW_YEAR"; daysBefore: 0; daysAfter: 2 };   // ตามปฏิทิน (เปลี่ยนวันทุกปี)
  limit?: { perTeam: 1 };                                // LIMITED
  reasonText: "สงกรานต์"; rowVersion;
}
```
- S-49 body `{ "countryCode": "TH", "year": 2027, "stationCode": "HKT" }` · ใช้ร่วมกับหน้าตาราง (แสดงช่วงห้ามลา) และหน้าเว็บงานของฉัน
- S-50 / S-51 / S-52: PL · ทับช่วงเดิมของสถานีเดียวกันได้ (ใช้ค่าที่เข้มกว่า) · ไม่ยกเลิกลาที่อนุมัติแล้ว แต่คืน `affectedApprovedLeaves: [{ staffId, from, to }]` ให้ Planner รู้ · audit `SETTING`
- การบังคับใช้: ส่งค่าให้ Human OS ใช้ตอนยื่นลา ★ Q18 · ใน Platform ใช้เป็นข้อมูลตรวจตาราง (แสดงเตือน)

### S-53 `GET /roster/holiday-fairness?countryCode=TH&year=2026` · S-54 `PUT /roster/holiday-fairness`
```jsonc
{ "settings": { "countryCode": "TH", "maxPublicHolidaysPerPersonYear": 6, "noRepeatConsecutiveYears": ["NEW_YEAR", "SONGKRAN"], "noRepeatEnabled": true, "lookbackYears": 2, "rowVersion": 3 },
  "linkedSoftRule": { "ruleCode": "ROTATE_PUBLIC_HOLIDAYS", "weight": 6 },
  "topWorkers": [{ "staffId": 2031, "shortName": "Mark L.", "stationCode": "BKK", "days": 8, "overThreshold": true }] }
```
S-54 แก้เฉพาะ `settings` (PL) · `topWorkers` เป็นข้อมูลส่วนบุคคลระดับต่ำ (นับวัน) ไม่ audit

---

## 10. ค่าตั้ง roster ต่อสถานี (32)

### S-55 `GET /roster/stations/{stationCode}/profile`
```jsonc
{ "responseData": {
  "master": { "code": "HKT", "name": "Phuket", "timezone": "Asia/Phuket", "status": "ACTIVE",       // อ่านอย่างเดียว · Admin / Compliance
              "orgApprovals": [{ "regulator": "CAAT", "aircraftTypes": ["A320 family", "B737"] }], "stationManagerStaffId": 1301, "source": "PLATFORM" },
  "cycle": {
    "type": "MONTHLY", "publishLeadDays": 14,
    "milestones": { "draftByDay": 10, "approveByDay": 15, "publishByDay": 20, "acknowledgeByDay": 23 },   // วันที่ของเดือนก่อนรอบ ★ Q19
    "freezeDaysBeforeStart": 7
  },
  "approvers": { "roster": "STATION_MANAGER", "swap": "SHIFT_LEAD", "leave": "HUMAN_OS", "ot": "STATION_MANAGER", "otApproverStaffIds": [1301] },
  "swapAutoApprove": { "enabled": true, "condition": "ALL_RULES_PASS" },
  "teamsSummary": [{ "teamId": 11, "name": "A", "shiftLeadStaffId": 2201, "memberCount": 4 }],   // อ่านจาก S-34
  "patternSummary": [{ "patternId": 3, "name": "HKT ไฮซีซั่น" }],                                  // อ่านจาก S-25
  "assignment": {
    "forecastDays": 30,
    "confirmAt": "FIRST_DAY_OF_DUTY_BLOCK",
    "mode": "PROPOSE_THEN_CONFIRM",            // PROPOSE_THEN_CONFIRM | CONFIRM_FIRST
    "briefingTimes": ["06:45", "18:45"],
    "standTravelMin": 5,
    "dutyEngineerEditWindow": { "scope": "OWN_AND_NEXT_SHIFT", "maxHours": 24 },
    "ruleBacked": {                              // อ่านจาก Rule ชั้นสถานี (แก้ที่หน้า 30)
      "maxOverlapMin": { "value": 15, "ruleId": 30, "requiresReason": true },
      "csAsMech": { "value": "LAST_RESORT", "ruleId": 33 }
    }
  },
  "rotateAndEmergency": {
    "maxOutbound": 2, "outboundSeasons": ["LOW"], "acceptFromStations": ["BKK", "CNX"],
    "emergencySourceOrder": ["IN_SHIFT", "EXTEND_SHIFT", "OFF_DUTY", "STATION:BKK"],
    "responseTimeMin": 45, "contactChain": ["SHIFT_LEAD", "STATION_MANAGER"]
  },
  "rowVersion": 9
} }
```
**บทบาท** ดู: PL, SM◐, SL◐, HR, QA · แก้: PL (S-56) · SM◐ แก้เฉพาะ `approvers.otApproverStaffIds` ★

### S-56 `PUT /roster/stations/{stationCode}/profile`
Body = ส่วนที่แก้ได้ (`cycle`, `approvers`, `swapAutoApprove`, `assignment` ยกเว้น `ruleBacked`, `rotateAndEmergency`) + `rowVersion`
- `master`, `teamsSummary`, `patternSummary`, `ruleBacked` ส่งมา → ไม่สนใจ (ignored) · แก้ master → ทำที่ Admin
- ตรวจ: `forecastDays` 7–60 · `freezeDaysBeforeStart` ≥ 0 · `dutyEngineerEditWindow.maxHours` 12–48 · milestones เรียงลำดับ draft < approve < publish < acknowledge · `acceptFromStations` เป็นสถานีที่ ACTIVE
- เปลี่ยน `cycle` มีผลรอบถัดไป · audit `SETTING` · Error `400 VALIDATION_FAILED`, `409 VERSION_CONFLICT`

### S-57 `POST /roster/stations/{stationCode}/profile/copy-from`
Body `{ "fromStationCode": "BKK", "sections": ["cycle", "approvers", "assignment"] }` → profile ร่าง (ไม่บันทึก)

### S-58 `GET /roster/stations/setup-status`
```jsonc
{ "responseData": [
  { "stationCode": "HKT", "status": "ACTIVE", "overall": "COMPLETE", "items": [
      { "code": "SHIFTS_PATTERNS", "ok": true, "params": { "shiftCodes": ["D13","N13"], "patterns": 2 } },
      { "code": "MANNING", "ok": true, "params": { "usesDefaults": true, "customerRules": 4 } },
      { "code": "TEAMS", "ok": true, "params": { "teams": 4, "people": 13 } },
      { "code": "HOLIDAYS_BLACKOUTS", "ok": true }, { "code": "SOFT_WEIGHTS", "ok": true }, { "code": "APPROVERS", "ok": true } ] },
  { "stationCode": "HDY", "overall": "MISSING", "missingCount": 1, "items": [{ "code": "APPROVERS", "ok": false, "params": { "missing": ["OT"] } }] },
  { "stationCode": "FUK", "status": "SETUP", "overall": "NO_STAFF" },
  { "stationCode": "USM", "status": "PENDING_APPROVAL", "overall": "PENDING_COMPLIANCE" }
] }
```
สถานีจัดตารางได้เมื่อรายการบังคับครบ · ใช้ร่วมกับ wizard ขั้น 7

---

## 11. ประเทศ & ชุดกฎ (32b)

### S-59 `POST /roster/countries/search`
```jsonc
{ "responseData": [{ "code": "TH", "name": "Thailand", "timezone": "Asia/Bangkok", "regulator": "CAAT", "privacyLaw": "PDPA",
  "laborRuleSet": { "ruleSetId": 2, "status": "ACTIVE", "summary": { "normalDailyMin": 480, "normalWeeklyMin": 2880, "otCap7dMin": 2160 } },
  "holidayCalendar": { "calendarId": 4, "year": 2027, "status": "IMPORTED", "source": "HUMAN_OS" },
  "stationCodes": ["BKK","DMK","HKT","CNX","HDY","KBV","CEI","USM"], "rowVersion": 2 }] }
```
`summary` ดึงจากกฎ ACTIVE ของชุดนั้น (ไม่เก็บซ้ำ)

### S-60 `POST /roster/countries` · `PUT /roster/countries/{code}`
Body `{ "code": "JP", "name": "Japan", "timezone": "Asia/Tokyo", "regulator": "JCAB", "privacyLaw": "APPI" }` · CO สร้าง/แก้ · HR ผูก `laborRuleSetId` · audit `SETTING`

### S-61 / S-62 กลุ่มการจ้าง
`EmploymentGroup (00 §7.1) + { employerName?: string; status: "ACTIVE"|"PENDING_DECISION"; staffCount }` · S-62 HR เท่านั้น · เปลี่ยน `laborRuleSetId` → มีผลรอบถัดไป และแสดงใน S-17 · กลุ่ม `PENDING_DECISION` (เช่น พนักงานไทยที่ไปประจำ FUK) ใช้กฎของประเทศสังกัดเดิมจนกว่า HR ตัดสิน ★ Q20

---

## 12. เพิ่มสถานีใหม่ · wizard 7 ขั้น (32c)

### 12.1 โมเดล
```ts
StationSetup {
  stationCode: "FUK"; countryCode: "JP"; goLiveDate: "2027-04-01";
  stationStatus: Station["status"];            // SETUP → ACTIVE
  steps: {
    stepNo: 1..7;
    code: "COUNTRY"|"STATION"|"LABOR_RULE_SET"|"HOLIDAYS_EMPLOYMENT_GROUPS"|"APPROVALS_LICENSES"|"SHIFTS_TEAMS_MANNING"|"COMPLETENESS_ACTIVATE";
    ownerRole: "COMPLIANCE"|"COMPLIANCE"|"HR"|"HR"|"QA"|"PLANNER"|"STATION_MANAGER";
    approverRole?: "HR"|"QA"|"COMPLIANCE";     // ขั้นที่ต้องอนุมัติ (เช่น ขั้น 3 HR อนุมัติชุดกฎ)
    status: "NOT_STARTED"|"IN_PROGRESS"|"PENDING_APPROVAL"|"WAITING_EXTERNAL"|"DONE";
    waitingFor?: { code: "JCAB_APPROVAL" };
    refs: { kind: "COUNTRY"|"RULE_SET"|"HOLIDAY_CALENDAR"|"EMPLOYMENT_GROUP"|"ORG_APPROVAL"|"SHIFT_CODE"|"TEAM"|"MANNING"; id }[];
    notes?: string; updatedBy; updatedAt;
  }[];
  completeness: { code: "COUNTRY_TZ_REGULATOR"|"STATION_COUNTRY_GOLIVE"|"LABOR_RULES_APPROVED"|"HOLIDAYS_GROUPS"|"ORG_APPROVAL"|"MIN_STAFF_SHIFTS_TEAMS"; ok: boolean; params? }[];
  devWork: { code: "HR_PAYROLL_INTEGRATION"|"PAYROLL_FILE_FORMAT"|"NEW_RULE_TEMPLATE"|"LOCALE_UI"; status: "NOT_NEEDED"|"REQUESTED"|"DONE"; ref? }[];
  rowVersion;
}
```
**หลักการ** ข้อมูลจริงบันทึกผ่าน endpoint ของแต่ละเรื่อง (S-60 ประเทศ, S-06/S-09 ชุดกฎ, S-62 กลุ่มการจ้าง, S-21/S-26/S-35/S-41 กะ ทีม manning) แล้วอ้างใน `steps[].refs` · wizard เก็บสถานะ เจ้าของ หมายเหตุ และคำนวณ `completeness`

### S-63 `POST /roster/station-setups`
Body `{ "stationCode": "FUK", "name": "Fukuoka", "countryCode": "JP", "timezone": "Asia/Tokyo", "goLiveDate": "2027-04-01" }` · CO · สร้าง `Station(status: SETUP)` + `StationSetup` · แจ้งเจ้าของขั้นถัดไป

### S-64 `GET /roster/station-setups/{stationCode}` → `StationSetup` + `canEditStep[]`, `canApproveStep[]` ของผู้ใช้

### S-65 `PUT /roster/station-setups/{stationCode}/steps/{stepNo}`
Body `{ "refs": [...], "notes": "…", "status": "IN_PROGRESS", "rowVersion": 4 }` · เฉพาะ `ownerRole` ของขั้น · "บันทึกร่าง"

### S-66 `POST /roster/station-setups/{stationCode}/steps/{stepNo}/submit` · `/approve` · `/reopen`
- submit: ตรวจความครบของขั้น (เช่น ขั้น 3: กฎทุกข้อในชุดมีค่าและแม่แบบ หรือเป็น note ที่รอแม่แบบ) → `PENDING_APPROVAL` หรือ `DONE` (ขั้นที่ไม่ต้องอนุมัติ) · ไม่ครบ → `422 STEP_INCOMPLETE` พร้อมรายการ
- approve: `approverRole` (ขั้น 3 → HR อนุมัติชุดกฎ = อนุมัติกฎทุกข้อในชุดผ่าน S-14 ในครั้งเดียว) · ผู้ส่งอนุมัติเองไม่ได้
- reopen: เปิดแก้ขั้นที่ DONE (ต้องมีเหตุผล) · ทำให้ขั้น 7 กลับเป็น NOT_STARTED
- ขั้นทำคู่ขนานได้ ไม่ต้องเรียงลำดับ (ยกเว้นขั้น 7) ★ Q21

### S-67 `POST /roster/station-setups/{stationCode}/activate`
Body `{ "dryRun": true }` → `completeness` · ครบทุกข้อ + ไม่ dryRun → `Station.status = ACTIVE` (หรือ `PENDING_APPROVAL` ถ้า Compliance ต้องอนุมัติ ★) · ไม่ครบ → `409 STATION_SETUP_INCOMPLETE` · บทบาท: SM ของสถานีนั้น · audit `SETTING`

ขอแม่แบบกฎใหม่จากขั้น 3 ใช้ S-04

---

## 13. บทบาท & สิทธิ์ (32d)

### 13.1 โมเดล
```ts
RoleAssignment {
  id; userId; staffId?; userName;
  role: "PLANNER"|"STATION_MANAGER"|"SHIFT_LEAD"|"QA"|"HR"|"TRAINING"|"COMMERCIAL"|"EXECUTIVE"|"TECHNICIAN"
       |"COMPLIANCE"|"IT_ADMIN"|"LM_MANAGER"|"SENIOR_MANAGER";
  stationCodes: string[] | ["*"]; teamId?;
  isActing: boolean; validFrom?: "2026-12-01"; validTo?: "2026-12-15";   // isActing → validTo บังคับ
  source: "SSO"|"PLATFORM";                 // SSO = บทบาทจากระบบผู้ใช้องค์กร (แก้ที่นี่ไม่ได้) · PLATFORM = ขอบเขตสถานี / รักษาการ ที่เพิ่มในระบบนี้
  status: "PENDING_APPROVAL"|"ACTIVE"|"REJECTED"|"EXPIRED"|"REVOKED";
  requestedBy; approvedBy?; reason; rowVersion;
}
```

### S-68 `GET /roster/roles/permission-matrix`
```jsonc
{ "responseData": {
  "roles": [{ "role": "PLANNER", "userCount": 4 }, { "role": "TECHNICIAN", "userCount": 121 }],
  "totalUsers": 183,
  "groups": [{ "group": "FLIGHT_ROSTER", "rows": [{ "permissionCode": "ASSIGNMENT_EDIT", "cells": { "PLANNER": { "level": "EDIT", "ownStationOnly": false }, "STATION_MANAGER": { "level": "EDIT", "ownStationOnly": true }, "QA": { "level": "NONE" } } }] }]
} }
```
`level`: `NONE`|`VIEW`|`EDIT`|`APPROVE` · ตาราง matrix เป็นค่าตั้งของระบบ (แก้ผ่าน deploy/IT ไม่มี PUT ในเฟสแรก ★ Q1)

### S-69 `POST /roster/role-assignments/search`
Body `{ "q": "สมชาย", "roles": [], "stationCodes": ["HKT"], "includeActing": true, "statuses": ["ACTIVE","PENDING_APPROVAL"], "page", "perPage" }` → `RoleAssignment[]` จัดกลุ่มตามผู้ใช้

### S-70 `POST /roster/role-assignments`
```jsonc
{ "userId": 640, "role": "STATION_MANAGER", "stationCodes": ["HKT"], "isActing": true, "validFrom": "2026-12-01", "validTo": "2026-12-15", "reason": { "code": "ACTING", "text": "Station manager on leave" } }
```
- IT / CO สร้าง → `PENDING_APPROVAL` · ผู้อนุมัติ ★ Q1 (เสนอ: หัวหน้าสถานีขึ้นไปของสถานีนั้น หรือ LM Manager) · ผู้ขออนุมัติเองไม่ได้
- ตรวจ: `isActing` → `validTo` บังคับ (`400 VALIDATION_FAILED`, field `validTo`) · `validTo ≥ validFrom` · ไม่ซ้อนกับ assignment ACTIVE เดิมที่เหมือนกัน
- รักษาการหมดอายุ → ระบบเปลี่ยนเป็น `EXPIRED` อัตโนมัติ (audit `actorKind: SYSTEM`)

### S-71 `PUT /roster/role-assignments/{id}` แก้ `stationCodes` / `validTo` → ต้องอนุมัติใหม่ · บทบาท `source: SSO` → `409 READ_ONLY_SOURCE`
### S-72 `POST /roster/role-assignments/{id}/approve` · `/reject` · `/revoke`
revoke มีผลทันที (ต้องมีเหตุผล) · **Audit ทุกการเปลี่ยนสิทธิ์** หมวด `PERMISSION` (ผู้ขอ ผู้อนุมัติ ก่อน/หลัง เหตุผล)

---

## 14. สถานะเชื่อมต่อข้อมูล & ข้อมูลไม่สอดคล้อง (16)

### S-73 `GET /roster/data-sources`
```jsonc
{ "responseData": [{
  "source": "AOG", "feedName": "FLIGHT_SCHEDULE", "direction": "INBOUND",
  "scope": { "code": "PER_FLIGHT_1Y_CURRENT" },
  "lastInboundAt": "2026-11-17T03:31:00Z", "lastOutbound": null,
  "status": "STALE",                         // OK | STALE (> 24 ชม. หรือ sub-feed ค้าง) | ERROR | NOT_CONNECTED
  "staleSubFeeds": [{ "feed": "ELY", "lastAt": "2026-11-15T03:30:00Z" }],
  "openIssues": 2, "impact": { "code": "FLIGHTS_AFFECTED", "params": { "flights": 41 } }
}, {
  "source": "HUMAN_OS", "direction": "BOTH", "lastInboundAt": "2026-11-16T23:00:00Z",
  "lastOutbound": { "at": "2026-11-18T02:00:00Z", "what": "ROSTER_PUBLISHED", "ref": "BKK-2026-12" },
  "status": "OK", "openIssues": 2
}, {
  "source": "COMMERCIAL", "feedName": "PRODUCTION_PLAN", "direction": "INBOUND", "lastImport": { "versionDate": "2026-10-26", "importedAt": "2026-10-27T02:00:00Z" },
  "status": "OK", "openIssues": 0, "impact": { "code": "MISMATCH_WITH_AOG", "params": { "customers": 2 } }
}, { "source": "MRO", "status": "NOT_CONNECTED", "impact": { "code": "RECENCY_NOT_AVAILABLE" } }] }
```

### S-74 `POST /roster/data-sources/recheck`
Body `{ "sources": ["AOG", "HUMAN_OS"] }` (ว่าง = ทุกแหล่ง) → `202 { "jobId" }` · รัน "ตรวจความไม่ตรงกัน" ทันที (ปกติวันละครั้ง) · จำกัด 1 ครั้ง/5 นาที (`429 RATE_LIMITED`)

### S-75 `POST /roster/data-issues/search`
```jsonc
{ "sources": ["QA"], "statuses": ["OPEN","NOTIFIED"], "affectsCurrentWeekOnly": true, "hideResolved": true, "stationCodes": [], "page": 1, "perPage": 50 }
```
Response: `DataIssue` + ส่วนขยาย
```jsonc
{ "responseData": [{
  "id": 301, "source": "QA", "ownerTeam": "COMPLIANCE_QA", "entity": "Staff", "entityRef": "0068",
  "issueCode": "CUSTOMER_AUTH_WITHOUT_TYPE_RATING",
  "detail": { "staffId": 2068, "airlineCode": "AIC", "aircraftTypeCode": "A320" },     // params · frontend สร้างข้อความ
  "impact": { "code": "NOT_COUNTED_AS_CS_FOR_AIRLINE", "params": { "airlineCode": "AIC", "assignedShiftsThisWeek": 2 } },
  "affectsCurrentWeek": true, "detectedAt": "2026-11-16T23:05:00Z",
  "status": "OPEN", "notifiedAt": null, "notifyCount": 0, "fixedAtSourceAt": null,
  "links": [{ "screen": "14b", "params": { "staffId": 2068 } }]
}], "facets": { "bySource": { "ALL": 8, "AOG": 2, "QA": 2, "HUMAN_OS": 3, "TRAINING": 1 } } }
```
`issueCode` (เริ่มต้น): `CUSTOMER_AUTH_WITHOUT_TYPE_RATING` · `FLIGHT_WITHOUT_AIRCRAFT_TYPE` · `FLIGHT_CODE_AIRLINE_MISMATCH` · `DUPLICATE_STAFF` · `STAFF_WITHOUT_STATION` · `STAFF_WITHOUT_NAME` · `TRAINING_WITHOUT_EXPIRY` · `STATION_MISMATCH_BETWEEN_SOURCES` · `ROSTER_MISMATCH_HUMAN_OS` · `PRODUCTION_PLAN_VS_AOG` · `FEED_STALE`

### S-76 `GET /roster/data-issues/{id}` → issue + `history: [{ at, action: "DETECTED"|"NOTIFIED"|"NOTE"|"FIXED_AT_SOURCE"|"RESOLVED", by, channel?, text? }]`

### S-77 `POST /roster/data-issues/{id}/notify`
Body `{ "recipients": "OWNER_DEFAULT" | { "userIds": [] }, "message": "…" }` · ส่งอีเมล + WEB ถึงเจ้าของข้อมูล (ผู้ติดต่อของแต่ละแหล่ง ★ Q22) · `status: NOTIFIED`, `notifyCount + 1` · จำกัดแจ้งซ้ำ 1 ครั้ง/24 ชม. (`429 RATE_LIMITED`) · audit `DATA`

### S-78 `POST /roster/data-issues/{id}/notes`
Body `{ "text": "…" }` · หน้านี้บันทึกได้เฉพาะหมายเหตุภายใน **ไม่แก้ข้อมูลต้นทาง** · issue ปิดเอง (`RESOLVED`) เมื่อซิงก์รอบถัดไปไม่พบปัญหา

---

## 15. การแจ้งเตือน (36) และคำศัพท์ (37)

### S-79 `GET /roster/notification-settings?stationCode=` (ว่าง = ค่าองค์กร ★ Q23)
```jsonc
{ "responseData": {
  "messageTypes": [{
    "type": "FLIGHT_ASSIGNMENT_CHANGED",            // ROSTER_PUBLISHED | ROSTER_CHANGED_AFTER_PUBLISH | FLIGHT_ASSIGNMENT_CHANGED | FLIGHT_NOT_SERVICED | OPEN_SHIFT_AVAILABLE | URGENT_CALLOUT | QUALIFICATION_EXPIRING | REQUEST_DECIDED | RULE_PENDING_APPROVAL
    "recipients": "AFFECTED_STAFF",                 // ALL_STATION_STAFF | AFFECTED_STAFF | ASSIGNED_STAFF | ELIGIBLE_STAFF | SELECTED_STAFF | STAFF_SM_TRAINING
    "channels": { "EMAIL": "OFF", "CALENDAR": "OFF", "WEB": "ON", "LINE": "PHASE_1" },   // ON | OFF | PHASE_1 (ยังไม่เปิด)
    "dutyEngineerRelay": true,                      // duty engineer แจ้งเอง (LINE สำเร็จรูป / โทร)
    "ackRequired": true, "ackWithinMin": 30          // ROSTER_PUBLISHED: ackWithinMin = 4320 (3 วัน)
  }],
  "escalation": { "remindDutyEngineerAfterMin": 30, "callAfterMin": 10, "callAppliesTo": ["URGENT_CALLOUT"],
                  "quietHours": { "from": "22:00", "to": "06:00", "appliesTo": "NON_URGENT" } },
  "line": { "mode": "MANUAL_TEMPLATE", "officialAccountStatus": "PENDING_IT_PDPA" },        // MANUAL_TEMPLATE (นำร่อง) | OFFICIAL_ACCOUNT (เฟส 1)
  "rowVersion": 6
} }
```
### S-80 `PUT /roster/notification-settings`
Body = ส่วนที่แก้ได้ + `rowVersion` · ตั้ง `LINE: "ON"` ได้เมื่อ `line.officialAccountStatus = READY` (`409 CHANNEL_NOT_AVAILABLE`) · `URGENT_CALLOUT` ปิด WEB หรือปิด `ackRequired` ไม่ได้ · audit `SETTING`

### S-81 `POST /roster/notifications/search` · ประวัติการแจ้ง
Body `{ "stationCodes": ["BKK"], "date": "2026-11-17", "types": [], "ackStatus": "PENDING"|"ACKED"|"ALL", "recipientStaffId": null, "page", "perPage" }`
```jsonc
{ "responseData": [{
  "dispatchId": "d_7712", "at": "2026-11-17T05:22:00Z", "type": "FLIGHT_ASSIGNMENT_CHANGED",
  "recipient": { "staffId": 2301, "shortName": "Pongsak W." }, "teamId": null,
  "payload": { "flightLabel": "5J931", "change": "ASSIGNED_TO_YOU" },
  "deliveries": [{ "channel": "WEB", "deliveryMode": "AUTO", "status": "READ" },
                 { "channel": "LINE", "deliveryMode": "MANUAL", "status": "SENT", "recordedBy": { "staffId": 1401, "shortName": "พงศกร ว." } }],
  "ack": { "required": true, "ackAt": "2026-11-17T05:25:00Z", "ackCount": null },          // ทีม: ackCount { acked: 5, total: 6 }
  "escalation": [{ "kind": "CALLED", "at": "…", "by": 1401 }, { "kind": "ARRIVED", "at": "…" }]
}] }
```
ข้อความในประวัติเป็น `payload` (รหัส + params) ไม่มีเลขใบอนุญาต

### S-82 `GET /roster/notifications/dispatches/{dispatchId}/manual-message?lang=th`
```jsonc
{ "responseData": { "text": "[BKK] เปลี่ยนคน 17 พ.ย.\n5J931/932 13:10–14:20 A320\nCS: Tanawat R. → Pongsak W.\nเหตุผล: ดีเลย์ทำให้เวลาทับ\nรับทราบ: roster.company.co.th/me", "lang": "th" } }
```
server สร้างข้อความตามภาษาผู้รับ (ข้อยกเว้นข้อตกลง §2 เพราะเป็นข้อความที่ส่งออกนอกระบบ) · ใช้ชื่อย่อ ไม่มีเลขใบอนุญาตหรือข้อมูลส่วนบุคคลอื่น

### S-83 `POST /roster/notifications/dispatches/{dispatchId}/manual-deliveries`
Body `{ "channel": "LINE"|"PHONE", "kind": "NOTIFIED"|"CALLED"|"ARRIVED", "at": "2026-11-17T05:23:00Z", "note": "" }`
- duty engineer (SL◐ ในเวรของตัวเอง), SM◐, PL · บันทึก `Notification { deliveryMode: MANUAL, recordedBy }` · ไม่ถือเป็นการรับทราบของช่าง (ช่างต้องกดรับทราบเอง) ★ Q24
- audit หมวด `NOTIFICATION` · Error `403 FORBIDDEN`, `404 NOT_FOUND`

### S-84 `GET /roster/glossary`
```jsonc
{ "responseData": { "owner": "PLANNING", "updatedAt": "2026-11-25T00:00:00Z", "languages": ["th", "en"],
  "sections": [{ "key": "FLIGHTS", "title": { "th": "เที่ยวบิน", "en": "Flights" },
    "entries": [{ "key": "FLIGHT_COUNT", "anchor": "flight-count",
      "term": { "th": "เที่ยวบิน", "en": "Flight" },
      "definition": { "th": "1 เที่ยว 1 การจอด (ลงแล้วออก) …", "en": "One flight = one turnaround …" },
      "pending": null,                                   // { "owner": "HR", "question": {...} } = ★ รอยืนยัน
      "relatedRuleCodes": [] }] }] } }
```
อ่านอย่างเดียวทุกบทบาท · cache ได้ (ETag) · ภาษาที่ไม่มีคำแปล → fallback `en` · การแก้นิยาม (Planning) ยังไม่อยู่ในเฟสแรก ★ Q25 · `key` ใช้เป็น `glossaryKey` ใน KPI ของทุกรายงาน

---

## 16. Error code เพิ่มเติม (เสนอเพิ่มใน `00` §6)
| HTTP | errorCode | ความหมาย |
|---|---|---|
| 403 | `RULE_OWNER_ONLY` | อนุมัติ / เลิกใช้กฎที่ไม่ใช่บทบาทเจ้าของ |
| 409 | `INVALID_STATE` | action ไม่ตรงสถานะ (เช่น approve สิ่งที่ไม่ใช่ PENDING, มีร่างของคนอื่น) |
| 409 | `IN_USE` | ลบสิ่งที่ยังถูกใช้ (รูปแบบหมุนเวียน กลุ่มการจ้าง) |
| 409 | `STATION_SETUP_INCOMPLETE` | เปิดใช้สถานีทั้งที่ยังไม่ครบ · `responseData.completeness` |
| 409 | `CHANNEL_NOT_AVAILABLE` | เปิดช่องทางที่ยังไม่พร้อม (LINE OA) |
| 413 | `EXPORT_TOO_LARGE` | ส่งออกเกินขนาด ให้แบ่งช่วง |
| 422 | `RULE_LOOSER_THAN_SOURCE` | ค่ากฎ / manning หลวมกว่าแหล่งอ้างอิง · `responseData: { param, value, strictestRef, strictestValue }` |
| 422 | `STEP_INCOMPLETE` | ส่งขั้น wizard ที่ยังไม่ครบ |
| 429 | `RATE_LIMITED` | ตรวจซ้ำ / แจ้งซ้ำถี่เกิน |

---

## 17. ส่วนที่หน้าเว็บใช้ต่างจากสเปก (ขั้น 4)

หน้า Settings และ mock ใช้รูปแบบต่อไปนี้ ขอให้ backend ทำตาม หรือแจ้งเพื่อแก้หน้าเว็บ (ชนิดข้อมูลเต็มอยู่ใน `lib/api/roster-platform/settings/types.ts`)

| Endpoint | สิ่งที่หน้าเว็บใช้ | เหตุผล |
|---|---|---|
| S-17 | แต่ละกฎมี `template` | ใช้จัดรูปค่าตาม `paramsSchema` |
| แม่แบบกฎ | `ParamSpec` ชนิด ENUM มี `options` | ใช้แสดงตัวเลือก |
| S-18 / S-19 | `{ rowVersion, items }` | ป้องกันการบันทึกทับกัน |
| S-20 | `{ items, syncedAt }` | แสดงเวลา sync จาก Human OS |
| ทีม, manning, ข้อยกเว้น, บทบาท, ประวัติแจ้งเตือน | ส่งชื่อคนและชื่อสายการบินมาด้วย | หน้าเว็บไม่ต้องเรียกเพิ่มทีละคน |
| ข้อยกเว้น, manning, บทบาท | `canApprove` ต่อแถว | server เป็นผู้ตัดสินว่าใครอนุมัติได้ |
| manning `pendingChange` | มี `extraQualifications`, `arriveBeforeStaMin` | ค่าที่รออนุมัติต้องครบทุกช่อง |
| S-36 | ส่ง `teams[].capabilitySummary` ด้วย | แสดงผลทันทีเมื่อย้ายคน |
| S-48 | วันหยุดมี `month` | วันหยุดที่ยังไม่ประกาศวันที่ต้องรู้เดือน |
| S-64 | มี `canActivate`, `ruleSetId` | ใช้กับปุ่มเปิดใช้และคำขอแม่แบบกฎ |
| บทบาท | ยังไม่มี endpoint ค้นหาผู้ใช้ หน้าเว็บค้นจาก S-69 | ควรเพิ่ม เพราะคนที่ยังไม่มีบทบาทจะค้นไม่พบ |

ประวัติการแก้กฎจาก R-11 ดูได้ที่ `/roster/reports/audit?cat=RULE`

### 17.1 รายงานและ Audit Log (ขั้น 6)

| จุด | หน้าเว็บใช้ |
|---|---|
| R-14, R-15 | `exportId` และสถานะ `READY` เหมือน export ของตาราง (ไม่ใช่ `jobId` / `DONE`) |
| KPI | `value` เป็น null ได้ เมื่อแหล่งข้อมูลยังไม่เชื่อม |
| R-01 | แถวลูกค้ามี `airlineName` |
| R-03 | `perMonth[].aboveAverage` และ `excluded[].shortName` |
| R-07, R-09 | แถวมีชื่อคนและสถานี |
| R-10 | ชนิดใบอนุญาตมี `COMPANY_AUTH` |
| R-11 | แถวมี `reasonRequired` เพื่อแยก "ไม่ต้องมีเหตุผล" กับ "ไม่ให้เหตุผล" |
| R-13 | `confirmed.byName` |
| R-16 – R-19 | `ownerName` |

## ภาคผนวก A · permission code (ใช้ใน `GET /roster/me`)
`ROSTER_VIEW` `ROSTER_EDIT` `ROSTER_APPROVE` `ROSTER_PUBLISH` `ASSIGNMENT_EDIT` `ASSIGNMENT_CONFIRM` `FLIGHT_STATUS_EDIT` `THF_ATTACH` `FLIGHT_ADD_PLANNING` `SWAP_APPROVE` `OT_APPROVE` `EMERGENCY_EDIT` `ROSTER_CHANGE_REQUEST` `QUALIFICATION_VIEW` `LICENSE_NO_VIEW` `MANPOWER_EDIT` `TRANSFER_APPROVE` `REPORT_VIEW` `REPORT_PERSONAL_VIEW` (R-03, R-04, R-06) `AUDIT_VIEW` (+ `categories`) `RULE_PROPOSE` `RULE_APPROVE` (+ `ownerRoles`) `SOFT_WEIGHT_EDIT` `SHIFT_SETUP_EDIT` `SHIFT_CODE_APPROVE` `SHIFT_EXCEPTION_APPROVE` (+ `reasonCodes`) `TEAM_EDIT` `MANNING_EDIT` `MANNING_APPROVE` `HOLIDAY_SETTING_EDIT` `STATION_PROFILE_EDIT` `COUNTRY_EDIT` `EMPLOYMENT_GROUP_EDIT` `STATION_SETUP_STEP` (+ `steps`) `STATION_ACTIVATE` `ROLE_ASSIGN` `ROLE_APPROVE` `DATA_ISSUE_NOTIFY` `NOTIFICATION_SETTING_EDIT` `NOTIFICATION_MANUAL_RECORD` `PRODUCTION_PLAN_IMPORT`

## ภาคผนวก B · แม่แบบกฎเริ่มต้น (ข้อกำหนด §7.4, หน้า 32b)
| template | ตัวอย่างกฎ | params หลัก |
|---|---|---|
| `MAX_SHIFT_HOURS` | ความยาวกะ ≤ 12 ชม. · ขยายกะ ≤ 16 | `maxMinutes`, `basis` |
| `MAX_HOURS_ROLLING` | duty 72 ชม. / 7 วัน · OT 36 / 7 วัน | `windowDays`, `maxMinutes`, `basis: DUTY\|NET\|OT` |
| `MIN_REST` | พักระหว่างกะ ≥ 9 ชม. · พักก่อน OT ≥ 20 นาที | `minMinutes`, `measureFrom: SHIFT_END\|LAST_SEGMENT_END` |
| `MAX_CONSECUTIVE` | กะดึกติดกัน ≤ 4 (12 ชม.) / ≤ 6 (8 ชม.) | `what`, `max`, `shiftLengthFilter` |
| `MIN_DAYS_OFF_PER_PERIOD` | หยุด ≥ 1 วัน + พัก 48 ชม. / 7 วัน | `periodDays`, `minDaysOff`, `minContinuousRestMin` |
| `MAX_CONTINUOUS_WORK_BEFORE_BREAK` | ≤ 4 ชม. | `maxMinutes` |
| `NO_TASK_AFTER_HOURS` | complex task หลัง 8 ชม. | `taskCategory`, `afterMinutes` |
| `REQUIRE_QUALIFICATION_OR_MANNING` | manning, สิทธิ์ 3 ชั้น, OJT กับ mentor | `requirement` |
| `BLOCK_WHEN_STATUS` | ลา อบรม rotate | `statuses` |
| `TIERED_BREAK` (ใหม่) | ญี่ปุ่น 45 นาที > 6 ชม. · 60 > 8 | `tiers[]` |
| `CAP_MONTHLY_YEARLY` (ใหม่) | เพดาน OT รายเดือน / รายปี | `monthlyMin`, `yearlyMin` |
| `SPECIAL_TIME_WINDOW` | ช่วงกะดึก (payroll) | `from`, `to` |
| `NORMAL_HOURS_OT_THRESHOLD` | ปกติ 8 ชม./วัน · 48 (TH) / 40 (JP) ชม./สัปดาห์ | `dailyMin`, `weeklyMin` |
| `LEAVE_ENTITLEMENT_CHECK` | วันลาคงเหลือ (จาก HR) | — |
| `SOFT_OBJECTIVE` | น้ำหนัก soft ทุกข้อ | `objective`, `lookbackPeriods?` |

---

## Open questions
| # | เรื่อง | ถามใคร |
|---|---|---|
| ★ Q1 | บทบาทนอก 9 บทบาท (Compliance, IT admin, LM Manager, Senior Manager) มีใน SSO หรือไม่ · ใครอนุมัติการเปลี่ยนสิทธิ์ · matrix บทบาท × การทำงานแก้ผ่านหน้าจอหรือ deploy | IT · HR · QA |
| ★ Q2 | ผู้ตรวจ (auditor) ภายนอกเข้าระบบด้วยบทบาทใด เห็น Audit log ทุกสถานีหรือไม่ | QA · Compliance |
| ★ Q3 | ใครดูหมวด "การเปิดดูข้อมูลส่วนบุคคล" ใน Audit log ได้ (PDPA / APPI) | IT · Legal |
| Q4 | ระยะเก็บ Audit log และ log การเปิดดูข้อมูลส่วนบุคคล | QA · Legal |
| Q5 | "Audit · XC ทุกเที่ยว" ในรายงานที่บันทึกไว้ หมายถึงส่งรายงานต่อเที่ยวเมื่อเที่ยวจบ ใช่หรือไม่ | Planner (ผู้ออกแบบ) |
| Q6 | ช่องทางส่งคำขอแม่แบบกฎใหม่ให้ทีมพัฒนา (อีเมล / Jira) | IT |
| Q7 | ใครเปลี่ยน `ownerRole` และแหล่งอ้างอิงของกฎได้ | QA · HR |
| ★ Q8 | กฎของ Planning (manning, นโยบาย) ใครอนุมัติ · น้ำหนัก soft ต้องอนุมัติหรือไม่ (ต้นแบบแสดงว่าหัวหน้าสถานีแก้ได้ทันที) | ผู้บริหาร · Planning |
| ★ Q9 | "ดีเลย์ที่เกิดจากกำลังคน" ใช้ delay code ใดจากระบบ AOG / OCC | Commercial · OCC |
| Q10 | เกณฑ์ "ใกล้เพดาน" (OT ≥ 30, duty ≥ 66?) และ near-miss (พัก ≤ 12 ชม.) ตั้งค่าได้ที่ไหน | QA · HR |
| ★ Q11 | เกณฑ์ไม่นับคนลายาว / เข้าใหม่ ในค่าเฉลี่ยและค่ากลาง (เสนอ `presenceFactor ≥ 0.5`) | HR |
| Q12 | คนที่ rotate นับชั่วโมงในสถานีที่อยู่จริงหรือสถานีสังกัด | HR · Planning |
| Q13 | "OT รายสัปดาห์" ใช้สัปดาห์ จ.–อา. หรือสัปดาห์ตามรอบ Human OS | HR |
| ★ Q14 | รอบเงินเดือน (21–20) มาจาก Human OS ได้หรือต้องตั้งในระบบ · แต่ละกลุ่มการจ้างต่างกันหรือไม่ | HR |
| ★ Q15 | รูปแบบไฟล์และคอลัมน์ส่งออกสำหรับ HR · CSV / XLSX · รหัสพนักงานแบบใด | HR |
| ★ Q16 | ระยะ 1: กะใหม่และทีม สร้างใน Platform แล้ว HR ทำซ้ำใน Human OS หรือห้ามสร้างใน Platform · ระยะ 2 ส่งอัตโนมัติ | HR · IT |
| Q17 | ชนิดงานย่อยตามสัญญา (Transit, Night-stop + Daily, ETOPS) map กับ `workType` 5 ค่าอย่างไร · ทะเบียนสัญญามี API หรือไม่ | Commercial · Planning |
| Q18 | ช่วงห้ามลาบังคับใน Human OS ได้หรือไม่ หรือเป็นเพียงข้อมูลแสดงใน Platform | HR |
| ★ Q19 | วันที่ในรอบตาราง (ทำร่าง 10 · อนุมัติ 15 · publish 20 · รับทราบ 23 · ห้ามแก้ 7 วัน) เป็นค่าต่อสถานีหรือทั้งองค์กร | HR · Planning |
| ★ Q20 | กลุ่มการจ้างของคนไทยที่ไปประจำ FUK ใช้กฎแรงงานประเทศใด | HR · Legal |
| Q21 | ขั้นของ wizard ต้องทำตามลำดับหรือทำคู่ขนานได้ · การเปิดใช้ต้องให้ Compliance อนุมัติอีกชั้นหรือไม่ | Compliance |
| Q22 | ผู้ติดต่อ (owner contact) ของแต่ละแหล่งข้อมูลสำหรับปุ่ม "แจ้ง" | IT · HR · QA · Training |
| Q23 | ค่าตั้งการแจ้งเตือนเป็นระดับองค์กรหรือต่อสถานี | Planning |
| ★ Q24 | "บันทึกว่าแจ้งแล้ว" ทาง LINE ถือเป็นการรับทราบแทนช่างได้หรือไม่ · LINE Official Account ผ่าน PDPA เมื่อไร | IT · Legal · QA |
| Q25 | นิยามหน้า 37 แก้ผ่านหน้าจอโดย Planning หรือแก้ผ่านไฟล์ข้อความ | Planning |
