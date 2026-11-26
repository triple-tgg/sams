# API Specification: THF Revision & Mapping Workflow
**ระบบวงจรชีวิตการขอแก้ไขเอกสาร THF และการผูกสัญญา (Mapping Lifecycle)**
**ระบบ:** SAM Airline Maintenance System (SAMS)
**วันที่:** 10 กันยายน 2026
**โมดูลที่เกี่ยวข้อง:** Flight THF (ทีมช่าง), Invoice > THF DOCUMENT (ทีมบัญชี), Pre-Invoice / Contract Mapping

---

## 1. บทนำและภาพรวมของ Workflow (Overview)

เอกสารนี้ระบุข้อกำหนดทางเทคนิค (API Specifications) สำหรับฝั่ง Backend เพื่อรองรับกระบวนการขอแก้ไขเอกสาร Technical Handling Form (THF) และการควบคุมความถูกต้องทางบัญชีก่อนออกใบแจ้งหนี้ (Invoice)

### ปัญหาที่ต้องแก้ไข
1. เมื่อเอกสาร THF บันทึกเสร็จสมบูรณ์และถูกผูกสัญญา (Mapped) ไปแล้ว หากช่างหน้างานเข้ามาแก้ไขโดยพลการ จะทำให้ยอดเงินและบริการในระบบบัญชีคลาดเคลื่อน
2. บัญชีที่ตรวจพบข้อผิดพลาดในเอกสาร THF ไม่มีช่องทางส่งกลับแก้ไขพร้อมระบุเหตุผลให้ช่างทราบ
3. ช่างหน้างานไม่ทราบว่าเที่ยวบินใดมีเอกสารที่ต้องแก้ไข และต้องแก้ไขในจุดใด
4. เมื่อช่างแก้ไขเสร็จ เอกสารต้องถูกส่งกลับมาให้บัญชีเพื่อทำการคำนวณราคาและ Re-map ใหม่

### แผนผังวงจรสถานะ (State Lifecycle Diagram)

```mermaid
stateDiagram-v2
    [*] --> NONE: THF Submitted (สร้างเอกสารครั้งแรก)
    NONE --> MAPPED: บัญชีกด Create Pre-Invoice สำเร็จ
    MAPPED --> MAPPED: บัญชีกด Create Pre-Invoice ซ้ำ (คำนวณราคาใหม่)
    
    %% กรณีบัญชีสั่งแก้ไข
    MAPPED --> REVISION_REQUESTED: บัญชีกด Request Revision (ระบุเหตุผล)
    REVISION_REQUESTED --> REVISED: ช่างเปิดแก้ไขและกด Submit THF
    REVISED --> MAPPED: บัญชีกด Re-map Contract (คำนวณราคาใหม่)
    
    %% กรณีช่างขอแก้ไขเอง
    MAPPED --> UNLOCK_REQUESTED: ช่างกด Request Edit (รออนุมัติ)
    UNLOCK_REQUESTED --> REVISION_REQUESTED: บัญชี Approve ให้แก้ไข
    UNLOCK_REQUESTED --> MAPPED: บัญชี Reject คำขอ
    
    %% ขั้นตอนสุดท้าย
    MAPPED --> LOCKED: บัญชีกด Lock THF (จบงาน)
```

---

## 2. การปรับปรุงโครงสร้างฐานข้อมูล (Database Schema)

ตารางเป้าหมาย: `LineMaintenances` (หรือตารางที่เก็บสถานะเอกสาร THF)

| ชื่อฟิลด์ | ชนิดข้อมูล | ค่าที่อนุญาต / ตัวอย่าง | ค่าเริ่มต้น | คำอธิบาย |
| :--- | :--- | :--- | :--- | :--- |
| `mapping_status` | `VARCHAR(30)` | `'NONE'`, `'MAPPED'`, `'REVISION_REQUESTED'`, `'REVISED'`, `'LOCKED'` | `'NONE'` | สถานะการผูกสัญญากับบัญชี |
| `thf_state` | `VARCHAR(30)` | `'plan'`, `'draft'`, `'save'`, `'revision_required'`, `'pending_unlock'`, `'locked'` | `'plan'` | สถานะเอกสารสำหรับทีมช่าง |
| `revision_category` | `VARCHAR(100)` | `'Manpower'`, `'Parts & Tools'`, `'Fluid / Servicing'`, `'Attachments'`, `'Flight Details'`, `'General'` | `NULL` | หมวดหมู่ข้อผิดพลาดที่บัญชีระบุ |
| `revision_reason` | `TEXT` | เช่น *"ชั่วโมงแรงงานไม่ตรงกับใบล็อกบุ๊กหน้า 2"* | `NULL` | รายละเอียดสิ่งที่ต้องการให้แก้ไข |
| `revision_requested_by` | `VARCHAR(100)` | เช่น *"Somchai (Accounting)"* | `NULL` | ชื่อผู้ส่งกลับแก้ไข |
| `revision_requested_at` | `DATETIME` | `'2026-09-10 14:30:00'` | `NULL` | วันที่และเวลาที่ส่งกลับแก้ไข |
| `unlock_reason` | `TEXT` | เช่น *"ต้องการปรับยอดการเติมน้ำมันไฮดรอลิก"* | `NULL` | เหตุผลที่ช่างขอปลดล็อกเพื่อแก้ไข |
| `unlock_requested_at` | `DATETIME` | `'2026-09-10 15:00:00'` | `NULL` | วันที่และเวลาที่ช่างขอปลดล็อก |
| `revision_count` | `INT` | `0, 1, 2, ...` | `0` | จำนวนครั้งที่เอกสารนี้ถูกแก้ไข |

---

## 3. Endpoints ใหม่ที่ต้องพัฒนา (New API Endpoints)

### 3.1 บัญชีส่งกลับแก้ไขเอกสาร THF (Request Revision)
เมื่อเจ้าหน้าที่บัญชีตรวจสอบเอกสารในหน้า `Invoice > THF DOCUMENT` แล้วพบข้อผิดพลาด จึงกดส่งกลับแก้ไข

- **Method:** `POST`
- **Path:** `/lineMaintenances/{lineMaintenanceId}/request-revision`
- **Headers:** `Content-Type: application/json`, `Authorization: Bearer <token>`

#### Request Body
```json
{
  "category": "Manpower / Technician",
  "reason": "ชั่วโมงแรงงานไม่ตรงกับใบล็อกบุ๊กหน้า 2 ขอให้ตรวจสอบยอดใหม่",
  "requestedBy": "Somchai Accounting"
}
```

#### Response (Success - 200 OK)
```json
{
  "message": "success",
  "responseData": {
    "lineMaintenanceId": 1234,
    "thfNumber": "THF-2026-0089",
    "mappingStatus": "REVISION_REQUESTED",
    "thfState": "revision_required",
    "revisionCategory": "Manpower / Technician",
    "revisionReason": "ชั่วโมงแรงงานไม่ตรงกับใบล็อกบุ๊กหน้า 2 ขอให้ตรวจสอบยอดใหม่",
    "revisionRequestedBy": "Somchai Accounting",
    "revisionRequestedAt": "2026-09-10T07:30:00Z"
  },
  "error": ""
}
```

#### Business Logic:
1. อัปเดต `mapping_status = 'REVISION_REQUESTED'`
2. อัปเดต `thf_state = 'revision_required'`
3. บันทึก `revision_category`, `revision_reason`, `revision_requested_by`, `revision_requested_at`
4. ปลดการ Map หรือระงับสถานะ Mapping เดิม ไม่ให้นำไปออก Pre-Invoice

---

### 3.2 ช่างขออนุญาตแก้ไขเอกสาร (Request Unlock)
เมื่อเอกสารถูก Save/Mapped ไปแล้ว แต่ช่างหน้างานพบข้อผิดพลาดต้องการขอแก้ไขเอง

- **Method:** `POST`
- **Path:** `/lineMaintenances/{lineMaintenanceId}/request-unlock`
- **Headers:** `Content-Type: application/json`, `Authorization: Bearer <token>`

#### Request Body
```json
{
  "reason": "ต้องการปรับปรุงยอดการเบิกอะไหล่และแก้ไขเลขตั๋วช่าง",
  "requestedBy": "Somsak Engineer"
}
```

#### Response (Success - 200 OK)
```json
{
  "message": "success",
  "responseData": {
    "lineMaintenanceId": 1234,
    "thfNumber": "THF-2026-0089",
    "thfState": "pending_unlock",
    "unlockReason": "ต้องการปรับปรุงยอดการเบิกอะไหล่และแก้ไขเลขตั๋วช่าง",
    "unlockRequestedAt": "2026-09-10T08:00:00Z"
  },
  "error": ""
}
```

#### Business Logic:
1. ตรวจสอบว่าเอกสารไม่ได้อยู่ในสถานะ `LOCKED` (หากบัญชี Lock THF แล้ว ให้ส่ง Error 400 ห้ามขอปลดล็อก)
2. อัปเดต `thf_state = 'pending_unlock'`
3. บันทึก `unlock_reason`, `unlock_requested_at`

---

### 3.3 บัญชีพิจารณาคำขอปลดล็อก (Review Unlock)
เจ้าหน้าที่บัญชีกดอนุมัติหรือปฏิเสธคำขอปลดล็อกของช่าง

- **Method:** `POST`
- **Path:** `/lineMaintenances/{lineMaintenanceId}/review-unlock`
- **Headers:** `Content-Type: application/json`, `Authorization: Bearer <token>`

#### Request Body
```json
{
  "action": "APPROVE", // "APPROVE" หรือ "REJECT"
  "reviewerNote": "อนุมัติให้แก้ไขได้ กรุณาดำเนินการให้เสร็จก่อน 17:00 น.",
  "reviewedBy": "Somchai Accounting"
}
```

#### Response (Success - 200 OK)
```json
{
  "message": "success",
  "responseData": {
    "lineMaintenanceId": 1234,
    "thfNumber": "THF-2026-0089",
    "mappingStatus": "REVISION_REQUESTED",
    "thfState": "revision_required",
    "reviewedBy": "Somchai Accounting",
    "reviewedAt": "2026-09-10T08:15:00Z"
  },
  "error": ""
}
```

#### Business Logic:
- หาก `action == "APPROVE"`:
  - เปลี่ยน `thf_state = 'revision_required'`
  - เปลี่ยน `mapping_status = 'REVISION_REQUESTED'`
  - คัดลอก `unlock_reason` ไปเป็น `revision_reason` เพื่อให้ช่างเห็นในฟอร์ม
- หาก `action == "REJECT"`:
  - คืนค่า `thf_state = 'save'`
  - คงค่า `mapping_status = 'MAPPED'`

---

### 3.4 บัญชีล็อกเอกสาร THF (Lock THF)
เจ้าหน้าที่บัญชีกด **Lock THF** ในหน้า `Invoice > THF DOCUMENT` เพื่อแจ้งว่า THF ใบนี้จบงานแล้ว ปุ่มแสดงเฉพาะแถวสถานะ `MAPPED`

- **Method:** `POST`
- **Path:** `/lineMaintenances/{lineMaintenanceId}/locked`
- **Headers:** `Authorization: Bearer <token>`

#### Request Body
ไม่มี (ส่งเฉพาะ `lineMaintenanceId` ใน path) ชื่อผู้ล็อกอ่านจาก token (backend ยืนยันแล้ว 2026-11-26)

#### Response (Success - 200 OK)
```json
{
  "message": "success",
  "responseData": 1234,
  "error": ""
}
```
`responseData` เป็นตัวเลข (int32) คือ `lineMaintenanceId` ของเอกสารที่ล็อก (backend ยืนยันแล้ว และทดสอบบน staging ได้ค่าตรงกัน)

#### Business Logic:
1. อนุญาตเฉพาะเอกสารที่ `mapping_status = 'MAPPED'` และไม่อยู่ระหว่าง `pending_unlock` สถานะอื่นให้ตอบ `{ "message": "error", "error": "<เหตุผลภาษาอังกฤษ>" }`
   - ⚠️ **ปัจจุบัน server ยังไม่ตรวจสถานะและไม่ตอบ error** มีการตรวจที่ frontend เท่านั้น: ก่อนส่งคำสั่ง frontend ดึงสถานะล่าสุดจาก `list-done-or-mapped` และ `master/ThfStates` ถ้าไม่ใช่ `MAPPED` หรือมีคำขอปลดล็อก / ส่งกลับแก้ไข จะไม่ล็อก (การเรียก API ตรง และช่วงระหว่างตรวจกับล็อก ยังข้ามการตรวจนี้ได้)
2. อัปเดต `mapping_status = 'LOCKED'` และ `thf_state = 'locked'` พร้อมบันทึกผู้ล็อกและเวลา
3. ตรวจสิทธิ์ `INVOICE` canEdit
   - ✅ backend ยืนยันว่าตรวจจาก permission ของ user
4. หลังล็อกแล้ว ต้องปฏิเสธ `mapping-contracts-v2`, `request-revision`, `request-unlock` และการแก้ไขเอกสาร (`PUT /lineMaintenances/*`)
   - ⚠️ **ยังไม่ได้ทำ (กำหนดทำในอนาคต)** ตอนนี้ frontend เพียงซ่อนปุ่มและปิดการแก้บนหน้าจอ ควรครอบคลุม `POST /flight/update-v2`, `/flight/cancel/{flightInfosId}` และ `/flight/delete-flightinfos` ด้วย
5. `POST /lineMaintenances/list-done-or-mapped` ต้องคืน `mappingStatus: "LOCKED"` ของเอกสารนี้

---

## 4. การปรับปรุง Existing APIs (Existing Endpoints Update)

### 4.1 `POST /flight/listdata` (ดึงรายการ Flight List)
เพิ่มฟิลด์เกี่ยวกับ Revision ในออบเจกต์ของแต่ละเที่ยวบิน:

```json
{
  "flightsId": 101,
  "flightInfosId": 501,
  "arrivalFlightNo": "FD3024",
  "state": "revision_required",  // 'plan' | 'draft' | 'save' | 'revision_required' | 'pending_unlock' | 'locked'
  "thfNumber": "THF-2026-0089",
  "lineMaintenancesId": 1234,
  "isMapping": false,
  
  // ฟิลด์ใหม่ที่ต้องส่งเพิ่ม:
  "mappingStatus": "REVISION_REQUESTED",
  "revisionReason": "ชั่วโมงแรงงานไม่ตรงกับใบล็อกบุ๊กหน้า 2 ขอให้ตรวจสอบยอดใหม่",
  "revisionCategory": "Manpower / Technician",
  "revisionRequestedBy": "Somchai Accounting",
  "revisionRequestedAt": "2026-09-10T07:30:00Z",
  "revisionCount": 1
}
```

---

### 4.2 `POST /lineMaintenances/listDoneOrMapped` (ดึงรายการหน้า Invoice > THF DOCUMENT)
เพิ่มฟิลด์สถานะ `mappingStatus` และข้อมูลการ Revision ในแต่ละรายการ:

```json
{
  "flightsObj": { ... },
  "lineMaintenancesObj": { ... },
  "contractsObj": { ... },
  "isMapping": false,
  
  // ฟิลด์ใหม่ที่ต้องส่งเพิ่ม:
  "mappingStatus": "REVISION_REQUESTED", // 'NONE' | 'MAPPED' | 'REVISION_REQUESTED' | 'REVISED' | 'LOCKED'
  "revisionReason": "ชั่วโมงแรงงานไม่ตรงกับใบล็อกบุ๊กหน้า 2",
  "revisionCategory": "Manpower / Technician",
  "revisionRequestedBy": "Somchai Accounting",
  "revisionRequestedAt": "2026-09-10T07:30:00Z",
  "revisionCount": 1
}
```

---

#### สิ่งที่ Frontend อ่านจริง (2026-11-25)
Frontend ใช้สถานะจาก API เท่านั้น ไม่เก็บใน browser แล้ว
- `POST /lineMaintenances/list-done-or-mapped`: `mappingStatus` (ระดับรายการ), `lineMaintenancesObj.thfStateId` (แปลงเป็น code ด้วย `GET /master/ThfStates`), `lineMaintenancesObj.unlockReason`, `unlockRequestedAt` และข้อมูล revision
- `POST /flight/listdata`: `state` ต้องเป็น `revision_required` / `pending_unlock` ตาม `thf_state` พร้อม `mappingStatus` และข้อมูล revision ฟอร์ม Edit THF ใช้ข้อมูลชุดนี้จากแถวที่เปิดระหว่างรอ `flightInfo` หรือเมื่อ `flightInfo` ไม่ส่ง `mappingStatus`
- `GET /lineMaintenances/flightInfo/{infoId}`: ฟอร์ม Edit THF อ่าน `lineMaintenance.mappingStatus`, `revisionReason`, `revisionCategory`, `revisionRequestedBy`, `revisionRequestedAt` เป็นหลัก (staging มีค่าจริง 2026-11-26 ตรวจกับ THF สถานะ `REVISED` ยังไม่ได้ตรวจกับ THF สถานะรอแก้ไข)
  - ⚠️ `flight` ใน response เดียวกันยังตอบ `mappingStatus: null`, `revisionReason: null`, `revisionCount: 0` และ `state: "submitted"` ขณะที่ `flight/listdata` ตอบ `draft` ควรแก้ให้ตรงกัน
- `POST /flight/listdata` ควรส่ง `unlockReason` ด้วย ถ้าไม่ส่ง หน้า Flight List จะแสดงข้อความทั่วไป

---

### 4.3 `PUT /lineMaintenances/attachfile-other` (เมื่อช่างกด Submit THF)
เมื่อช่างทำการแก้ไขเอกสารจนครบทุกขั้นตอนและกด **Submit**:

#### Logic ฝั่ง Backend:
1. บันทึกข้อมูลและไฟล์แนบตามปกติ
2. ตรวจสอบว่าหากเดิม `thf_state == 'revision_required'`:
   - เปลี่ยน `thf_state = 'save'`
   - เปลี่ยน `mapping_status = 'REVISED'` (เพื่อแจ้งบัญชีว่าช่างแก้แล้ว รอกด Re-map)
   - อัปเดต `revision_count = revision_count + 1`
   - ล้างค่า `unlock_reason`

#### ⚠️ ผลทดสอบบน staging (2026-11-26): กด Draft ทำให้สถานะเปลี่ยน
ปุ่ม **Draft** และ **Submit** ของฟอร์ม THF เรียก endpoint นี้เหมือนกัน และ request ไม่มีค่าที่บอกว่ากดปุ่มใด

ทดสอบกับ THF `QATEST-01` (`lineMaintenanceId = 4`) ที่อยู่สถานะรอแก้ไข โดยกด **Draft** โดยไม่ได้แก้ข้อมูล มีคำสั่งบันทึกคำสั่งเดียวคือ `PUT /lineMaintenances/4/attachfile-other` (ตอบ `success`)

| ค่า | ก่อนกด Draft | หลังกด Draft |
|---|---|---|
| `mappingStatus` | `REVISION_REQUESTED` | `REVISED` |
| `state` | `revision_required` | `draft` |
| `revisionCount` | 0 | 1 |

**ผลกระทบ**
- ช่างไม่เห็นคำขอแก้ไขใน Flight List แล้ว ทั้งที่ยังแก้ไม่เสร็จ
- หน้า Invoice THF DOCUMENT ขึ้น `REVISED` และปุ่ม Create Invoice กดได้ (ไม่ได้กดทดสอบ)
- `state` ที่ได้คือ `draft` ไม่ตรงกับ `save` ตาม Logic ข้อ 2

**ยังไม่ได้ทดสอบ:** กรณีกด Submit แล้ว `thf-validate-for-done` ไม่ผ่าน คาดว่าสถานะจะเปลี่ยนเช่นกัน เพราะ endpoint นี้ถูกเรียกก่อนการตรวจ

**ข้อเสนอ (รอทีม backend ยืนยัน)**
- `attachfile-other` บันทึกข้อมูลและไฟล์แนบเท่านั้น ไม่เปลี่ยน `thf_state`, `mapping_status` และ `revision_count`
- ย้าย Logic ข้อ 2 ไปทำเมื่อ `POST /lineMaintenances/{id}/thf-validate-for-done` ผ่านแล้ว

**แนวทางชั่วคราว (2026-11-26):** frontend ซ่อนปุ่ม Draft ใน THF ที่สถานะรอแก้ไข ให้นำปุ่มกลับเมื่อ backend ไม่เปลี่ยนสถานะใน endpoint นี้แล้ว กรณี Submit ที่ตรวจไม่ผ่านยังป้องกันไม่ได้

---

### 4.4 `PUT /lineMaintenances/mapping-contracts-v2` (สร้าง Pre-Invoice / Mapping สัญญา V2)
*(หมายเหตุ: API V1 `PUT /lineMaintenances/{id}/mapping-contracts` ยกเลิกการใช้งานแล้ว ระบบเปลี่ยนมาใช้ V2 ซึ่งรวมการคำนวณสัญญากับการสร้าง Pre-Invoice ไว้ในขั้นตอนเดียว)*

เมื่อบัญชีกดปุ่ม **Pre-Invoice** ในหน้า Invoice THF DOCUMENT:

#### Request Body:
```json
{
  "curencyType": "THB",
  "curencyRate": 35,
  "lineMaintenanceIdLiist": [101, 102]
}
```

#### Logic ฝั่ง Backend:
1. ประมวลผลจับคู่สัญญากับบริการล่าสุด และคำนวณราคาตาม Currency & Rate ที่ระบุ
2. สำหรับรายการที่มีสถานะเป็น `REVISED`: อัปเดต `mapping_status = 'MAPPED'`
3. อัปเดต `isMapping = true`
4. สร้างข้อมูลชุด Pre-Invoice เพื่อให้แสดงในแท็บ `PRE-INVOICE` ต่อไป

---

## 5. กฎความปลอดภัยทางธุรกิจ (Business Rules & Validations)

1. **การป้องกันการนำเอกสารไปออก Pre-Invoice:**
   - ที่ Endpoint `PUT /lineMaintenances/mapping-contracts-v2` (สร้าง Pre-Invoice):
   - Backend ต้องทำการตรวจสอบก่อนว่า ในรายชื่อ `lineMaintenanceIdLiist` ที่ส่งมา มีรายการใดที่มี `mapping_status === 'REVISION_REQUESTED'` หรือ `mapping_status === 'LOCKED'` หรือไม่
   - หากมี ให้ตอบกลับเป็น Error ทันที:
     ```json
     {
       "message": "error",
       "error": "ไม่สามารถออก Pre-Invoice ได้ เนื่องจากเอกสาร THF-2026-0089 อยู่ระหว่างรอการแก้ไข (Revision Requested)"
     }
     ```

2. **การล็อกเอกสารที่จบงานแล้ว (Hard Lock):**
   - สถานะ `LOCKED` เกิดจากบัญชีกด Lock THF (ข้อ 3.4) เท่านั้น การออก Pre-Invoice / Draft Invoice ไม่ล็อกเอกสาร (สถานะเป็น `MAPPED` และคำนวณใหม่ได้)
   - เมื่อล็อก Backend ต้องตั้งค่า `mapping_status = 'LOCKED'` และ `thf_state = 'locked'`
   - บล็อกคำสั่งการแก้ไขทุกชนิด (`PUT /lineMaintenances/*`) และบล็อกคำขอ `request-unlock`
   - ⚠️ ข้อบล็อกคำสั่งยังไม่ได้ทำที่ backend (กำหนดทำในอนาคต ดูข้อ 3.4)
   - หากต้องการแก้ไข จะต้องทำการยกเลิก/ใบลดหนี้ (Credit Note) ผ่านระบบบัญชีก่อนเท่านั้น

---

## 6. Checklist สำหรับทีม Backend

- [ ] เพิ่มคอลัมน์ในตาราง `LineMaintenances`: `mapping_status`, `thf_state`, `revision_category`, `revision_reason`, `revision_requested_by`, `revision_requested_at`, `unlock_reason`, `unlock_requested_at`, `revision_count`
- [ ] สร้าง API `POST /lineMaintenances/{id}/request-revision`
- [ ] สร้าง API `POST /lineMaintenances/{id}/request-unlock`
- [ ] สร้าง API `POST /lineMaintenances/{id}/review-unlock`
- [x] สร้าง API `POST /lineMaintenances/{id}/locked` (ข้อ 3.4) — มีใน swagger ของ staging แล้ว (2026-11-26)
- [ ] ปรับ Response ของ `POST /flight/listdata` ให้คืนค่าฟิลด์สถานะและข้อมูล Revision
- [ ] ปรับ Response ของ `POST /lineMaintenances/listDoneOrMapped` ให้คืนค่า `mappingStatus` และข้อมูล Revision
- [ ] อัปเดต `PUT /lineMaintenances/attachfile-other` ให้เปลี่ยนสถานะเป็น `REVISED` เมื่อช่างส่งงานแก้ไข — ⚠️ ตอนนี้กด Draft ก็เปลี่ยนสถานะด้วย ดูผลทดสอบและข้อเสนอในข้อ 4.3
- [ ] อัปเดต `PUT /lineMaintenances/mapping-contracts-v2` ให้เปลี่ยนสถานะเป็น `MAPPED` หลังคำนวณราคาและออก Pre-Invoice สำเร็จ
- [ ] เพิ่ม Validation ที่ `PUT /lineMaintenances/mapping-contracts-v2` ป้องกันเอกสารที่รอแก้ (`REVISION_REQUESTED`) ไม่ให้ออก Pre-Invoice
- [ ] ทดสอบความถูกต้องร่วมกับ Frontend
- [ ] นำ API ชุดนี้ขึ้น production (แจ้ง base URL เพื่อให้ frontend ตรวจ)
- [ ] ตรวจสถานะที่ server ก่อนล็อก (ข้อ 3.4 ข้อ 1)
- [ ] ปฏิเสธคำสั่งแก้ไขของ THF ที่ `LOCKED` (ข้อ 3.4 ข้อ 4 และข้อ 5) — กำหนดทำในอนาคต

---

## 7. คำตอบจากทีม Backend (2026-11-26)

| คำถาม | คำตอบ | อ้างอิง |
|---|---|---|
| API ชุดนี้ขึ้น production หรือยัง | กำลังจะนำขึ้น production (ยังไม่ได้ตรวจบน production) | — |
| Lock THF บันทึกชื่อผู้ล็อกจาก token หรือไม่ | ใช่ | ข้อ 3.4 |
| ตรวจสิทธิ์ที่ server หรือไม่ | ตรวจจาก permission ของ user | ข้อ 3.4 |
| ล็อกได้เฉพาะ `MAPPED` ที่ไม่อยู่ระหว่าง `pending_unlock` หรือไม่ | ตรวจที่ frontend เท่านั้น | ข้อ 3.4 |
| สถานะอื่น server ตอบ error หรือไม่ | ไม่ตอบ error ต้องตรวจที่ frontend ก่อน | ข้อ 3.4 |
| `responseData` คือ `lineMaintenanceId` หรือไม่ | ใช่ | ข้อ 3.4 |
| server ปฏิเสธคำสั่งแก้ไข THF ที่ `LOCKED` หรือไม่ | ยังไม่มี จะทำในอนาคต | ข้อ 3.4, 5 |
| กรณีกด Draft แล้วสถานะเปลี่ยน | ให้ frontend ซ่อนปุ่ม Draft ใน THF ที่รอแก้ไข | ข้อ 4.3 |

**ยังรอคำตอบ**
- หลังช่างส่ง THF ที่แก้ไขแล้ว `state` เป็น `draft` ขณะที่ข้อ 4.3 ระบุ `save`
- `GET /lineMaintenances/flightInfo/{id}`: `lineMaintenance` ส่ง `mappingStatus` และข้อมูลการส่งกลับแก้ไขแล้ว (2026-11-26) แต่ `flight` ยังตอบค่าว่าง และ `state` ไม่ตรงกับ `flight/listdata`
- base URL ของ API production
