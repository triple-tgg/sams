# Roster Platform (ref-2)

ปรับ Roster ใหม่ทั้งหมดตาม `documents/ref-2/` · branch `feat/roster-platform`

| ไฟล์ | สำหรับ | เนื้อหา |
|---|---|---|
| `01-analysis-and-plan.md` | ทีม · ผู้ตัดสินใจ | วิเคราะห์ ขนาดงาน แผน 8 ขั้น เรื่องที่ต้องตัดสิน ความเสี่ยง การใช้ agent |
| `02-roster-changes.md` | ทีม | สรุปการเปลี่ยนแปลงของ Roster: เมนู route menuCode สิทธิ์ API ก่อน → หลัง |
| `api-spec/00-conventions-and-data-model.md` | backend | ข้อตกลงร่วม (envelope, เวลา, สิทธิ์, CheckResult, error) และโมเดลข้อมูลหลัก |
| `api-spec/01` … `06` | backend | API spec รายโมดูล |
| `api-spec/07-frontend-handover.md` | backend | เริ่มอ่านที่นี่: ลำดับงาน สิ่งที่ขอเพิ่ม จุดที่ยังไม่ตรงกัน |
| `screens/01` … `06` | frontend | วิเคราะห์หน้าจอรายโมดูล: layout ข้อมูล การกระทำ สิทธิ์ สถานะ |
| `tools/render-screen.sh` | frontend · agent | เรนเดอร์หน้าจอต้นแบบ 1 หน้าเป็น PNG: `tools/render-screen.sh FlightTable out.png` |

Agent ที่ใช้กับงานนี้: `.claude/agents/roster-screen-builder.md`, `.claude/agents/roster-contract-reviewer.md`, `.claude/agents/qa-tester.md`
