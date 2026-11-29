# API Specification: เลือก Rate On-Call / Standby ก่อน Create Invoice

**ระบบ:** SAM Airline Maintenance System (SAMS)
**วันที่:** 28 พฤศจิกายน 2026
**โมดูล:** Invoice > THF DOCUMENT
**สถานะ:** AS BUILT ตาม API บน staging (ฉบับนี้แทนข้อเสนอเดิมวันที่ 27/11/2026)

หน้า Create Invoice เรียก pre-check, บันทึก Engineer หรือ Mechanic ลง THF แล้วจึง mapping ตรวจบน staging ล่าสุด 29/11 แล้ว backend แก้จริง 2 เรื่อง **ยังเหลือ 2 เรื่องที่ต้องแก้ก่อนขึ้น production** (หัวข้อ 8) และเลือกแล้วว่ารุ่นถัดไปจะ **เลือก role แยกตามบริการ** (หัวข้อ 10 ยังไม่มีใน API)

---

## 1. API ที่ใช้

| Method / Path | ใช้ทำอะไร |
|---|---|
| `POST /lineMaintenances/mapping-contracts-v2/pre-check` | ตรวจว่า THF ใดต้องมี role และมี Rate อะไร |
| `GET /master/serviceTypeRoles/listdata` | รายการ role (1 = Engineer, 2 = Mechanic) |
| `POST /lineMaintenances/list-done-or-mapped` | อ่านสถานะล่าสุดของ THF ก่อนบันทึก role |
| `POST /lineMaintenances/{lineMaintenanceId}/update-serviceTypeRole` | บันทึก role ลง THF |
| `PUT /lineMaintenances/mapping-contracts-v2` | จับคู่ Contract และสร้าง Pre-Invoice |
| `GET /lineMaintenances/flightInfo/{infoId}` | อ่านบริการ Standby / On-Call ของ THF เมื่อบาง role ขาด Rate |
| `GET /contract/byid/{contractId}` | อ่านสกุลเงิน (`currencyType`) ของ Contract เพื่อแสดงในหน้าต่างเลือก role |
| `POST /contract/pre-invoice`, `POST /contract/draft-invoice` | รายงานผล |

`PUT /lineMaintenances/flight-thf` รับ `serviceTypeRoleId` (optional) ด้วย หน้าเว็บยังไม่ส่งค่านี้ ตามเอกสารของ backend ถ้าไม่ส่งตอนแก้ไข ระบบคงค่าเดิม

---

## 2. Flow

```mermaid
sequenceDiagram
    participant U as Accounting (UI)
    participant API as Backend
    U->>API: POST .../pre-check
    API-->>U: requiresRoleSelection, Rate ต่อ THF
    opt มี THF ที่ต้องมี role
        U->>API: GET /master/serviceTypeRoles/listdata
    end
    opt บาง role ขาด Rate ของ Standby หรือ On-Call
        U->>API: GET /lineMaintenances/flightInfo/{infoId} (บริการของ THF)
    end
    opt ต้องเลือก หรือมีคำเตือน
        U->>API: GET /contract/byid/{contractId} (สกุลเงิน ใช้แสดงผลเท่านั้น)
        U->>U: บัญชีเลือก Engineer หรือ Mechanic และยอมรับคำเตือน
    end
    opt มี role ที่ต้องบันทึก (เลือกเอง หรืออัตโนมัติ)
        U->>API: POST list-done-or-mapped (เช็กสถานะล่าสุดทุกใบ)
        U->>API: POST .../update-serviceTypeRole (ทีละใบ)
    end
    U->>API: PUT mapping-contracts-v2
    API-->>U: ผล mapping และ isContractOverlap
```

บันทึก role ไม่สำเร็จแม้ใบเดียว หน้าเว็บจะไม่เรียก mapping ใบที่บันทึกไปก่อนแล้วจะคงค่า role ใหม่

---

## 3. กฎการเลือก role

### 3.1 กฎฝั่ง Backend (ตามที่ backend แจ้ง)

| กฎ | ผลบน staging (ถึง 29/11) |
|---|---|
| บังคับ role เฉพาะ THF ที่มี Standby หรือ On-Call | pre-check ตรง ยังไม่ได้ทดสอบ mapping จริงของใบที่ไม่มีบริการ |
| Rate ที่ต้องใช้มี role เดียว ระบบเลือกให้ | **ยังไม่ได้ผล** ทั้ง pre-check และ mapping (8.2) |
| role ที่เลือกไม่มี Rate ให้ error ก่อนบันทึก | **ยังไม่ได้ผล** (8.1) |
| ใบอื่นสร้าง Pre-Invoice ได้ตามเดิม | ยังไม่ได้ทดสอบ mapping จริง |

### 3.2 การทำงานของหน้าเว็บ

"role ที่ใช้ได้" คือ role ที่มี Rate (มากกว่า 0) ของบริการที่ THF มีอย่างน้อยหนึ่งบริการ ถ้า role มี Rate เฉพาะบริการที่ THF ไม่มี ถือว่าใช้ไม่ได้ เพราะจะคิดเป็น 0

| กรณี | หน้าเว็บ |
|---|---|
| `requiresRoleSelection = false` | ไม่ถาม อยู่กลุ่ม Ready |
| ไม่พบ Contract (`contractId = null`) | แยกออกเอง (Cannot be invoiced) เพราะ mapping ปฏิเสธทั้งชุดด้วย `Not found Contract` |
| ไม่มี role ใดใช้ได้ | แยกออกเอง (Cannot be invoiced) |
| มี role เดียวที่ใช้ได้ และมี Rate ครบทุกบริการที่ THF มี | บันทึกให้อัตโนมัติ อยู่กลุ่ม Ready และแจ้งผู้ใช้ |
| มี role เดียวที่ใช้ได้ แต่ขาด Rate ของบางบริการที่ THF มี | เปิดหน้าต่าง เลือกไว้ให้ เตือนว่าบริการใดจะไม่ถูกเรียกเก็บ |
| role ที่บันทึกไว้ใช้ได้และมี Rate ครบ | ไม่ถาม อยู่กลุ่ม Ready |
| role ที่บันทึกไว้ใช้ไม่ได้ | เปิดหน้าต่าง ไม่เปลี่ยนค่าเองเงียบ ๆ เลือก role ที่ใช้ได้ไว้ให้ |
| มีสอง role ที่ใช้ได้และยังไม่ได้เลือก | เปิดหน้าต่างให้เลือก |
| Re-map ที่มีสอง role ให้เลือก | เปิดหน้าต่าง เลือกค่าเดิมไว้ให้ |
| role ที่เลือกขาด Rate ของบริการที่ THF มี | เตือน และต้องติ๊กยืนยันก่อนสร้าง Invoice |
| อ่านบริการของ THF ไม่ได้ | แสดง error และไม่สร้าง Invoice |
| THF ล็อก รอปลดล็อก ถูกส่งกลับแก้ไข หรือยืนยันสถานะไม่ได้ (ตรวจก่อนบันทึก role) | ไม่บันทึก role และไม่ mapping |

- เลือกได้ 1 role ต่อ THF ใช้กับทั้ง Standby และ On-Call (จะเปลี่ยนตามหัวข้อ 10)
- คำเตือนอยู่ที่หน้าเว็บเท่านั้น server ยังรับ role ที่ไม่มี Rate (8.1)
- role ที่ใช้ไม่ได้ถูกปิดในหน้าต่าง
- ถ้าไม่มีอะไรต้องเลือกหรือแยกออก หน้าเว็บบันทึก role อัตโนมัติ (ถ้ามี) แล้วเรียก mapping ทันทีโดยไม่เปิดหน้าต่าง
- สิทธิ์: `INVOICE` canCreate

### 3.3 หน้าต่างเลือก role

| Contract currency: USD | (●) Engineer | ( ) Mechanic |
|---|---|---|
| Standby / Check | 234 USD | 150 USD |
| On-Call / Check | 195 USD | 100 USD |

ตัวเลขเป็นตัวอย่าง

- 1 ตารางต่อ THF คอลัมน์คือ role แถวคือ Rate ต่อ Check เลือกจากหัวคอลัมน์หรือคลิกที่ Rate
- Rate ที่เป็น 0 หรือว่างแสดง `-` role ที่ใช้ไม่ได้แสดง `No rate` และเลือกไม่ได้
- สกุลเงินแสดงหลังตัวเลข (`234 USD`) อ่านจาก Contract ของ THF นั้น
- ระหว่างอ่านแสดง `Loading currency...` อ่านไม่ได้แสดง `Currency unavailable` Contract ไม่ระบุแสดง `Currency not set` ทุกกรณียังสร้าง Invoice ได้
- คำเตือนตัวอย่าง: `On-Call will not be charged: the contract has no On-Call rate.`
- ช่องยืนยันตัวอย่าง: `Create the invoice without charging for On-Call.`
- ไม่แสดงยอดรวม เพราะหน้าต่างไม่ได้นับจำนวนรายการของแต่ละบริการ

### 3.4 เลือกหลาย THF แล้ว Create Invoice พร้อมกัน

หน้าต่างแสดงทุก THF ที่เลือก แบ่ง 3 กลุ่ม

| กลุ่ม | แสดง | ผู้ใช้ทำอะไรได้ |
|---|---|---|
| Choose a role | ตาราง Rate ต่อ THF, คำเตือน, ข้อความ role ที่บันทึกไว้ใช้ไม่ได้ | เลือก role หรือกด `Skip this THF` (กด `Invoice this THF` เพื่อเอากลับ) |
| Cannot be invoiced | เหตุผล: ไม่พบ Contract หรือ Contract ไม่มี Rate Standby / On-Call | ไม่ต้องทำอะไร ใบนี้ถูกแยกออกเอง |
| Ready | เลข THF, role และเหตุผล: `selected automatically, the only role with a rate`, `saved on the THF`, `no Standby / On-Call` | ไม่ต้องทำอะไร |

- หัวหน้าต่างสรุป เช่น `14 THF selected · 5 to choose · 7 ready · 2 cannot be invoiced`
- `Set all to` ใช้กับ THF ในกลุ่ม Choose a role ที่ไม่ได้ Skip และ role นั้นใช้ได้เท่านั้น
- ช่องยืนยันรวมบริการที่จะไม่ถูกเรียกเก็บจากทุก THF เช่น `Create the invoice without charging for Standby and On-Call.`
- ปุ่มแสดงจำนวนใบที่จะสร้าง เช่น `Create Invoice (11 THF)` กดไม่ได้เมื่อยังเลือกไม่ครบ ยังไม่ติ๊กยืนยัน หรือไม่เหลือ THF ให้สร้าง ข้อความข้างปุ่มบอกสิ่งที่ยังขาด
- ใบที่ Skip หรือถูกแยกออก ไม่ถูกบันทึก role และไม่ mapping (Invoice เดิมของใบ Re-map คงเดิม) หลังสร้างแจ้ง `N THF not invoiced` พร้อมเลข THF (แสดง 15 วินาที)
- การเช็กสถานะล่าสุดก่อนบันทึก role ทำกับทุกใบที่จะสร้าง ไม่รวมใบที่ Skip

---

## 4. Pre-check

`POST /lineMaintenances/mapping-contracts-v2/pre-check`

### Request

```json
{ "lineMaintenanceIdLiist": [6] }
```

### Response (ตัวอย่างจริงจาก staging)

```json
{
  "message": "success",
  "error": "",
  "responseData": [
    {
      "lineMaintenanceId": 6,
      "thfNumber": "TEST-ROLE-02",
      "serviceTypeRoleId": null,
      "serviceTypeRoleObj": null,
      "requiresRoleSelection": true,
      "effectiveServiceTypeRoleId": null,
      "contractId": 20,
      "contractPricingId": 29,
      "standbyEngineerRate": 113,
      "standbyMechanicRate": 0,
      "onCallEngineerRate": 195,
      "onCallMechanicRate": 0,
      "messages": "No selection of Engineer or Mechanic"
    }
  ]
}
```

### Field

| Field | Type | ความหมาย |
|---|---|---|
| `serviceTypeRoleId` / `serviceTypeRoleObj` | int / object, nullable | role ที่บันทึกบน THF |
| `requiresRoleSelection` | boolean | THF ต้องมี role เพื่อคิดราคา |
| `effectiveServiceTypeRoleId` | int, nullable | role ที่ API จะใช้ |
| `contractId`, `contractPricingId` | int, nullable | Contract ที่ match |
| `standbyEngineerRate`, `standbyMechanicRate` | int, nullable | Rate Standby |
| `onCallEngineerRate`, `onCallMechanicRate` | int, nullable | Rate On-Call |
| `messages` | string, nullable | ค่าที่พบ: `No selection of Engineer or Mechanic`, `Role not required`, `Engineer`, `Mechanic` |

response ไม่ได้บอกว่า THF มี Standby, On-Call หรือทั้งคู่ และไม่มีสกุลเงิน หน้าเว็บจึงอ่านบริการจาก `GET /lineMaintenances/flightInfo/{infoId}` ที่ `aircraft.aircraftCheckType[].checkSubType[]` (ค่าจริง `On Call`, `Standby`) ส่วนสกุลเงินอ่านจาก `GET /contract/byid/{contractId}` ที่ `currencyType`

---

## 5. บันทึก role

`POST /lineMaintenances/{lineMaintenanceId}/update-serviceTypeRole`

```json
{ "serviceTypeRoleId": 1 }
```

Response สำเร็จคืน `lineMaintenanceId`, `thfNumber`, `serviceTypeRoleId`, `serviceTypeRoleObj`

ส่ง `null` ได้ HTTP 400 จึงล้าง role ไม่ได้:

```json
{ "message": "error", "error": "A valid serviceTypeRoleId is required." }
```

THF ที่ Locked ได้ HTTP 409:

```json
{ "message": "error", "error": "A locked THF document cannot change its service type role." }
```

**Master:** `GET /master/serviceTypeRoles/listdata` คืน `id`, `code`, `name`, `sortOrder`, `isdelete` มี API `upsert` และ `delete` ด้วย ตามเอกสารของ backend สูตรราคาผูกกับ id ตรง ๆ (1 = Engineer, 2 = Mechanic) จึงไม่ควรเปลี่ยน id ใน master

---

## 6. Mapping

`PUT /lineMaintenances/mapping-contracts-v2`

### Request (เหมือนเดิม)

```json
{ "lineMaintenanceIdLiist": [5] }
```

### Response (ตัวอย่างจริง ตัด `serviceTypeRoleObj` ออก)

```json
{
  "message": "success",
  "error": "",
  "responseData": [
    {
      "lineMaintenanceId": 5,
      "thfNumber": "TEST-ROLE-01",
      "serviceTypeRoleId": 1,
      "contractId": 20,
      "contractNo": "LG005/25",
      "contractPricingId": 29,
      "airlineCode": "KZR",
      "stationCode": "BKK",
      "aircaftTypeCode": "A320",
      "preInvoiceId": 13,
      "isContractOverlap": false,
      "contractOverlapList": []
    }
  ]
}
```

ชื่อ field สะกดว่า `aircaftTypeCode` และ `lineMaintenanceIdLiist` ตาม API จริง

### Error

HTTP 200 พร้อม `message: "error"` และข้อความใน `error` ไม่มี error code

```json
{
  "message": "error",
  "responseData": null,
  "error": "ไม่สามารถแก้ไขหรือออก Pre-Invoice ได้ เนื่องจากเอกสาร TEST-ROLE-01 ถูกล็อกแล้ว (Locked)"
}
```

ข้อความนี้เป็นภาษาไทย หน้าเว็บแปลเป็นภาษาอังกฤษเฉพาะข้อความที่รู้จัก ใบที่ยังไม่มี role ได้ข้อความ `TEST-ROLE-05: No selection of Engineer or Mechanic.`

### หลาย Contract

- `isContractOverlap = true` เมื่อพบ Contract ที่ match มากกว่าหนึ่งฉบับ รายการอยู่ใน `contractOverlapList`
- v2 ใช้ Contract รายการแรกตามลำดับการค้นหา ยังเลือก Contract ผ่าน request ไม่ได้
- หน้าเว็บเตือนให้ผู้ใช้ตรวจสอบ พร้อมเลข THF และ Contract

---

## 7. ผลต่อ Invoice

| เรื่อง | พฤติกรรม |
|---|---|
| การคิดราคา | Rate ของ role ที่เลือก × จำนวนรายการ ตัวอย่างจริง 1 + 1 รายการ: 113 + 195 = 308 USD |
| `preInvoices` / report | มี `serviceTypeRoleId` และ `serviceTypeRoleName` |
| ช่องราคาของ role ที่ไม่เลือก | `0` |
| Draft Invoice | บรรทัด `Stand-by (Per Check)` และ `On Call (Per Check)` ไม่ระบุ role ใบที่ราคาเป็น 0 ไม่พบบรรทัด |
| ที่เก็บข้อมูล | `lineMaintenances.serviceTypeRoleId` และสำเนาใน `preInvoices` |
| Pre-Invoice เดิม | role ว่าง หน้าเว็บแสดง `-` |

หน้าเว็บเพิ่มคอลัมน์ **Role** ในตาราง Pre-Invoice และไฟล์ Excel

การตรวจยอดโดยไม่ล็อก THF ใช้ `POST /contract/invoicelistdata` ได้ (`invoiceObj`) ตรวจเมื่อ 28/11 แล้วว่าไม่เปลี่ยนสถานะหรือ `updatedDate` หน้าเว็บยังไม่ใช้

---

## 8. ผลตรวจ backend บน staging

ตรวจ 2 รอบหลัง backend แจ้งว่าแก้แล้ว ผลล่าสุด: **ผ่าน 2 ยังไม่ผ่าน 2**
- **28/11/2026:** ตรวจครบ 4 เรื่อง
- **29/11/2026** ประมาณ 14:08 น. (07:08 UTC): ตรวจซ้ำเฉพาะ 8.1 และ 8.2 หลัง backend แจ้งว่าแก้ 2 เรื่องนี้แล้ว

| # | สิ่งที่ต้องเป็น | 28/11 | 29/11 | ผลล่าสุดที่พบ |
|---|---|---|---|---|
| 8.1 | role ที่เลือกไม่มี Rate ต้อง error ก่อนบันทึก | ไม่ผ่าน | **ยังไม่ผ่าน** | TEST-ROLE-05 (lineMaintenanceId 9) บันทึก Mechanic ได้ success, mapping ตอบ success, preInvoiceId 16 ยอดจาก 308 เป็น 0 |
| 8.2 | มี Rate role เดียว ระบบเลือกให้ | ไม่ผ่าน | **ยังไม่ผ่าน** | TEST-ROLE-06 (lineMaintenanceId 10) และ TEST-ROLE-04 (lineMaintenanceId 8): pre-check คืน `serviceTypeRoleId` และ `effectiveServiceTypeRoleId` เป็น `null`, mapping ตอบ `No selection of Engineer or Mechanic` |
| 8.3 | การเปิดดูรายงานไม่ล็อก THF | ผ่าน | ไม่ได้ตรวจซ้ำ | 28/11: เรียก `draft-invoice` และ `pre-invoice` แล้ว TEST-ROLE-03 และ 05 ยัง Mapped, `updatedDate` ไม่เปลี่ยน |
| 8.4 | ใบ Locked แก้ role ไม่ได้ | ผ่าน | ไม่ได้ตรวจซ้ำ | 28/11: TEST-ROLE-02 ได้ HTTP 409 |

### ข้อมูลที่ใช้ตรวจ 29/11

| THF | บริการ | Rate Standby / On-Call (Engineer) | Rate Mechanic |
|---|---|---|---|
| TEST-ROLE-05, TEST-ROLE-06 | Standby + On-Call | 113 / 195 (LG005/25, contractId 20, contractPricingId 29) | 0 / 0 |
| TEST-ROLE-04 | Standby + On-Call | 234 / 0 (contractId 11, contractPricingId 16) | 0 / 0 |

หลังตรวจ TEST-ROLE-05 คืนเป็น Engineer ยอด 308 แล้ว ส่วน TEST-ROLE-04 และ 06 ยังไม่มี role และยังไม่มี Invoice

**สถานะต่อมา (ตรวจ 29/11 เวลา 15:23 น.):** TEST-ROLE-04 และ 06 มี role Engineer และมี Pre-Invoice แล้ว (04: preInvoiceId 17 ยอด 234, 06: preInvoiceId 18 ยอด 308) จึงใช้ทำซ้ำ 8.2 ไม่ได้ การตรวจครั้งต่อไปต้องสร้าง THF ใหม่ที่ยังไม่มี role

### สาเหตุที่น่าจะเป็นของ 8.1 และ 8.2 (ยังไม่ยืนยัน)

- Contract LG005/25 มี Rate Engineer 113 / 195 และ Mechanic `0` / `0` backend อาจนับ `0` ว่ามี Rate และถือว่าไม่มีเฉพาะ `null` หน้า Contract บันทึกช่องที่ไม่กรอกเป็น `0` จึงควรถือว่ามี Rate เมื่อค่า **มากกว่า 0** เท่านั้น
- ผลรอบ 29/11 เหมือนรอบ 28/11 โค้ดที่แก้อาจยังไม่ได้ deploy ขึ้น staging

### หน้าเว็บระหว่างรอ

หน้าเว็บทำงานตามหัวข้อ 3.2 ได้ คือเลือก role อัตโนมัติแล้วบันทึกเอง และเตือนก่อนคิดเป็น 0 เมื่อ 8.1 และ 8.2 ผ่าน ต้องปรับ 2 จุด:
- เปลี่ยนคำเตือนจากยืนยันได้เป็นบล็อก
- แยก role ที่ backend เลือกให้ (ยังไม่บันทึก) ออกจาก role ที่บันทึกแล้ว เพื่อแจ้งผู้ใช้

### ขอเพิ่ม / ขอยืนยัน

- pre-check บอกว่า THF มี Standby, On-Call หรือทั้งคู่ และส่งสกุลเงินของ Rate
- ยืนยันว่าโค้ดที่แก้ 8.1 และ 8.2 deploy ขึ้น staging แล้วหรือยัง
- กรณี Engineer มี Rate แค่ Standby แต่ THF มี On-Call ด้วย (TEST-ROLE-04) ต้องเลือกให้ หรือต้อง error
- ยืนยันว่า `pre-check` และ `update-serviceTypeRole` ตรวจสิทธิ์ฝั่ง server
- ยืนยันว่าผู้ใช้ที่มีสิทธิ์ Invoice แต่ไม่มีสิทธิ์ Contract เรียก `GET /contract/byid/{contractId}` ได้ หรือให้ pre-check ส่ง `currencyType` มาเลย
- แจ้งเมื่อ deploy production (ณ 29/11 ยังยืนยันไม่ได้)
- เตรียม Contract ที่มี Rate Mechanic สำหรับทดสอบ (ไม่พบใน Contract ที่ Active บน staging)

---

## 9. สถานะการทดสอบ

| # | กรณี | ผล |
|---|---|---|
| 1 | THF มี On-Call + Standby เลือก Engineer แล้วสร้าง Invoice | ผ่าน (server จริง) |
| 2 | ยอด Pre-Invoice และ Draft ของ Engineer | ผ่าน: 308 USD บน TEST-ROLE-01 |
| 3 | THF ไม่มี On-Call / Standby | ผ่าน (server จริง): TEST-ROLE-07 อยู่กลุ่ม Ready, Invoice ไม่มี role |
| 4 | role เดียวมี Rate ครบ เลือกอัตโนมัติ | ผ่าน (server จริง): TEST-ROLE-08, 308 USD |
| 5 | role ไม่มี Rate | หน้าเว็บปิดตัวเลือก ผ่าน, server **ไม่ผ่าน** (8.1, ตรวจซ้ำ 29/11) |
| 6 | THF ล็อกแล้ว | หน้าเว็บไม่บันทึก ผ่าน, mapping ปฏิเสธ ผ่าน, update role ปฏิเสธ (409) ผ่าน, เลือกในตารางไม่ได้ |
| 7 | บันทึก role ไม่สำเร็จบางใบ | unit test และจำลอง: หยุดและไม่ mapping |
| 8 | หลาย Contract | จำลองบนหน้าเว็บเท่านั้น |
| 9 | Re-map | ผ่าน (server จริง): TEST-ROLE-12 เปลี่ยน Mechanic เป็น Engineer ได้ 429 USD, TEST-ROLE-03/05/06 อยู่กลุ่ม Ready ได้ 308 เท่าเดิม |
| 10 | สอง role มี Rate ครบ 4 ช่อง | ผ่าน (server จริง): TEST-ROLE-12 Mechanic 250 USD |
| 11 | role ขาด Rate ของบริการที่ THF มี | ผ่าน (server จริง): TEST-ROLE-10 เตือน On-Call ติ๊กยืนยันแล้วได้ 234 USD |
| 12 | เปิด Draft / Pre-Invoice แล้ว THF ไม่ล็อก | ผ่าน (server จริง) |
| 13 | server เลือก role ให้เมื่อมี Rate role เดียว | **ไม่ผ่าน** (8.2, ตรวจซ้ำ 29/11) |
| 14 | หน้าต่างแสดง Rate เป็นตารางพร้อมสกุลเงิน | ผ่าน (server จริง) ยังไม่ได้ทดสอบกับผู้ใช้ที่ไม่มีสิทธิ์ Contract |
| 15 | THF มีเฉพาะ Standby, role เดียวมี Rate Standby | ผ่าน (server จริง): TEST-ROLE-09 เลือก Engineer อัตโนมัติ 234 USD |
| 16 | THF มีเฉพาะ On-Call, Engineer มีแค่ Standby, Mechanic มี On-Call | ผ่าน (server จริง): TEST-ROLE-16 เลือก Mechanic อัตโนมัติ On-Call 100 USD |
| 17 | Engineer มีแค่ Standby, Mechanic มีแค่ On-Call, THF มีทั้งคู่ | ผ่าน (server จริง): TEST-ROLE-13 ต้องเลือกและเตือนทั้งสองทาง Mechanic ได้ On-Call 100 USD |
| 18 | role ที่บันทึกไว้ไม่มี Rate | ผ่าน (server จริง): TEST-ROLE-15 แจ้งและเลือก Engineer ไว้ให้ ได้ 308 USD |
| 19 | Contract มี Rate เป็น 0 ทั้งหมด | ผ่าน (server จริง): TEST-ROLE-14 ถูกแยกออก ยัง NONE |
| 20 | ไม่พบ Contract | ผ่าน (server จริง): TEST-ROLE-11 ถูกแยกออก ยัง NONE (เมื่อ mapping ใบนี้เดี่ยว ๆ ได้ `Not found Contract`) |
| 21 | Skip ใบ Re-map | ผ่าน (server จริง): TEST-ROLE-04 Invoice เดิม 234 USD และ `updatedDate` ไม่เปลี่ยน |
| 22 | เลือก 14 THF สร้างพร้อมกัน | ผ่าน (server จริง): สร้าง 11 ใบในคำสั่งเดียว แยกออก 3 ใบ |

### ข้อมูลทดสอบ 29/11

THF TEST-ROLE-07 ถึง 16 วันที่ 29/11/2026 สถานี BKK แนบ PDF ทดสอบ ไม่ได้ส่งไป SharePoint

| THF | สายการบิน / A/C | บริการ | Rate S-Eng / S-Mech / O-Eng / O-Mech | ผล |
|---|---|---|---|---|
| 07 | KZR A320 | ไม่มี | 113 / 0 / 195 / 0 | ไม่มี role |
| 08 | KZR A320 | S + O | 113 / 0 / 195 / 0 | Engineer 308 |
| 09 | AXB A320 | S | 234 / 0 / 0 / 0 | Engineer 234 |
| 10 | AXB A320 | S + O | 234 / 0 / 0 / 0 | Engineer 234 |
| 11 | KZR B787 | S + O | ไม่พบ Contract | แยกออก |
| 12 | KZR B788 | S + O | 234 / 150 / 195 / 100 | Mechanic 250 แล้ว Re-map Engineer 429 |
| 13 | AXB A339 | S + O | 234 / 0 / 0 / 100 | Mechanic, On-Call 100 |
| 14 | KMI A320 | S + O | 0 / 0 / 0 / 0 | แยกออก |
| 15 | KZR A320 | S + O (บันทึก Mechanic ไว้ก่อน) | 113 / 0 / 195 / 0 | Engineer 308 |
| 16 | AXB A339 | O | 234 / 0 / 0 / 100 | Mechanic, On-Call 100 |

ยอดรวมของ 13 และ 16 ใน Invoice คือ 306 USD เพราะรวมค่าบริการอื่นของ Contract A330 ด้วย ช่อง Standby / On-Call ตรงตามตาราง

**Contract ที่แก้เพื่อทดสอบ (เดิมเป็น 0 / 0 / 0 / 0 ทั้งคู่):**
- LG005/25 (KZR) BKK B787 / B788 / B789 (pricing id 28): 234 / 150 / 195 / 100
- LG007/25 (AXB) BKK A330 / A339 (pricing id 17): 234 / 0 / 0 / 100

### ก่อนขึ้น production

ห้าม deploy หน้าเว็บก่อน backend ถ้า production ไม่มี API ชุดนี้ จะ Create Invoice ไม่ได้

---

## 10. รุ่นถัดไป: เลือก role แยกตามบริการ

**สถานะ:** เลือกทางนี้แล้ว (28/11/2026) **ยังไม่มีใน API** ชื่อ field เป็นข้อเสนอ ให้ backend ยืนยัน

### 10.1 เหตุผล

THF ใบเดียวมีทั้ง Standby และ On-Call ได้ แต่ Contract อาจมี Rate คนละ role

| เลือก | Standby (Engineer 234) | On-Call (Mechanic 100) | รวม |
|---|---|---|---|
| Engineer ทั้งใบ (ปัจจุบัน) | 234 | 0 | 234 |
| Mechanic ทั้งใบ (ปัจจุบัน) | 0 | 100 | 100 |
| แยกตามบริการ | 234 | 100 | **334** |

### 10.2 กฎ (พิจารณาทีละบริการที่ THF มี)

| role ที่มี Rate ของบริการนั้น | ผล |
|---|---|
| 1 role | ระบบเลือกให้ |
| 2 role | บัญชีเลือก |
| ไม่มี | error ก่อนบันทึก ไม่คิดเป็น 0 |

### 10.3 สิ่งที่ขอจาก backend

| ส่วน | การเปลี่ยนแปลง |
|---|---|
| ข้อมูล THF | `standbyServiceTypeRoleId`, `onCallServiceTypeRoleId` (nullable) |
| `pre-check` | เพิ่ม `hasStandby`, `hasOnCall`, `standbyServiceTypeRoleId`, `onCallServiceTypeRoleId`, `effectiveStandbyServiceTypeRoleId`, `effectiveOnCallServiceTypeRoleId`, `currencyType` และคง Rate 4 ช่อง |
| `update-serviceTypeRole` | รับ `standbyServiceTypeRoleId`, `onCallServiceTypeRoleId` และปฏิเสธ THF ที่ Locked |
| `mapping-contracts-v2` | คิดแต่ละบริการตาม role ของบริการนั้น และ error ตามกฎ 10.2 |
| `pre-invoice` / report | คืน role id และชื่อของแต่ละบริการ ช่องของ role ที่ไม่ใช้เป็น `0` |
| ข้อมูลเดิม | ถ้า field ใหม่ว่าง ให้ใช้ `serviceTypeRoleId` กับทั้งสองบริการ และคง field เดิมไว้จนหน้าเว็บเปลี่ยนเสร็จ |

หน้าเว็บจะปรับหน้าต่างให้เลือกแยกตามบริการหลัง backend ยืนยัน field

**เกณฑ์ผ่าน:** THF มีทั้งสองบริการ, Contract มี Standby Engineer 234 และ On-Call Mechanic 100 → สร้าง Invoice ได้ 334 โดยไม่ต้องถาม

---

## 11. สิ่งที่ขอให้ backend ปรับ (สรุป 29/11/2026)

หน้าเว็บทำเสร็จและทดสอบกับ server จริงบน staging แล้ว 22 กรณี (หัวข้อ 9) MR !41 ยังเป็น Draft จนกว่าข้อ 11.1 จะผ่าน

### สรุปตาม API

เลขข้อตรงกับ 11.1 ถึง 11.3

| API | ต้องแก้อะไร | ข้อ | ความสำคัญ |
|---|---|---|---|
| `POST /lineMaintenances/mapping-contracts-v2/pre-check` | เลือก role ให้เมื่อมี role เดียวที่ใช้ได้ (คืนใน `serviceTypeRoleId` / `effectiveServiceTypeRoleId`) · ถือว่ามี Rate เมื่อค่า > 0 และนับเฉพาะบริการที่ THF มี · เพิ่ม `hasStandby`, `hasOnCall`, `currencyType` · เพิ่ม field บอกว่าใบนี้ mapping ไม่ได้ (เช่น ไม่พบ Contract) · ยืนยันว่าตรวจสิทธิ์ `INVOICE` | 2, 3, 4, 6 | ก่อน production (ยกเว้น 3 field ใหม่ในข้อ 6) |
| `POST /lineMaintenances/{id}/update-serviceTypeRole` | error เมื่อ role ไม่มี Rate ของบริการที่ THF มี · ปฏิเสธใบที่รอปลดล็อก หรือถูกส่งกลับแก้ไข (ใบ Locked ได้ 409 แล้ว) · ยืนยันว่าตรวจสิทธิ์ `INVOICE` | 1, 4 | ก่อน production |
| `PUT /lineMaintenances/mapping-contracts-v2` | error เมื่อ role ไม่มี Rate (ตอนนี้ได้ยอด 0) · ใช้ role ที่ระบบเลือกให้ ถ้ามี role เดียวที่ใช้ได้ · คืนผลรายใบ ไม่ล้มทั้งชุดเมื่อมีใบเดียวไม่พบ Contract · error code หรือข้อความภาษาอังกฤษ | 1, 2, 3, 8 | ก่อน production (ยกเว้น error code ในข้อ 8) |
| `GET /contract/byid/{id}` | ยืนยันว่าผู้ใช้ที่มีสิทธิ์ Invoice แต่ไม่มีสิทธิ์ Contract เรียกได้ หน้าเว็บใช้อ่านสกุลเงิน ไม่ต้องแก้ ถ้า pre-check ส่ง `currencyType` มาให้ | 6 | ควรปรับ |
| `POST /flight/import-v2` | validate Aircraft Type ที่ไม่มีใน master (ตอนนี้บันทึกได้แต่ acType เป็น null) | 9 | ควรปรับ |
| endpoint ใหม่: บันทึก role หลาย THF | บันทึกหลายใบในคำสั่งเดียว แบบบันทึกทั้งชุดหรือไม่บันทึกเลย | 7 | ควรปรับ |

**รุ่นถัดไป (ข้อ 10):** เลือก role แยกตามบริการ ต้องแก้ pre-check, update-serviceTypeRole, mapping-contracts-v2, `pre-invoice` / report และข้อมูล THF ให้มี `standbyServiceTypeRoleId` กับ `onCallServiceTypeRoleId`

### 11.1 ต้องแก้ก่อนขึ้น production

| # | เรื่อง | ผลบน staging | สิ่งที่ขอ |
|---|---|---|---|
| 1 | role ที่ไม่มี Rate ต้อง error ก่อนบันทึก (8.1) | ยังไม่ผ่าน: TEST-ROLE-05 บันทึก Mechanic (Rate 0 / 0) ได้ success และ mapping ได้ยอด 0 | ถือว่ามี Rate เมื่อค่า **มากกว่า 0** และนับเฉพาะบริการที่ THF มี เช่น THF มีแค่ On-Call แต่ role มีแค่ Rate Standby ถือว่าใช้ไม่ได้ |
| 2 | มี role เดียวที่ใช้ได้ ระบบต้องเลือกให้ (8.2) | ยังไม่ผ่าน: pre-check คืน role เป็น `null` และ mapping ตอบ `No selection of Engineer or Mechanic` ตอนนี้หน้าเว็บเลือกและบันทึกให้เอง | เลือกให้เมื่อ role นั้นมี Rate ครบทุกบริการที่ THF มี และยืนยันว่าถ้าขาดบางบริการ (Engineer มีแค่ Standby แต่ THF มี On-Call ด้วย) ต้องเลือกให้หรือ error |
| 3 | THF ที่ไม่พบ Contract ทำให้ mapping ล้มทั้งชุด | mapping หลายใบ ถ้ามีใบเดียวไม่พบ Contract ได้ error ทั้งคำสั่ง: `Not found Contract. Airline: KZR, Station: BKK, Aircraft Type: ` (Aircraft Type ว่าง) ตอนนี้หน้าเว็บแยกใบที่ `contractId = null` ออกก่อน | mapping คืนผลรายใบ (ใบที่ผ่านสร้างได้ ใบที่ไม่ผ่านบอกเหตุผล) หรืออย่างน้อยให้ pre-check มี field บอกว่าใบนี้ mapping ไม่ได้ |
| 4 | ตรวจสิทธิ์และสถานะฝั่ง server | `update-serviceTypeRole` ปฏิเสธใบ Locked แล้ว (409) แต่ยังรับใบที่รอปลดล็อกหรือถูกส่งกลับแก้ไข ตอนนี้หน้าเว็บเช็กเองก่อนบันทึก | ยืนยันว่า `pre-check` และ `update-serviceTypeRole` ตรวจสิทธิ์ `INVOICE` ฝั่ง server และปฏิเสธใบที่รอปลดล็อกหรือถูกส่งกลับแก้ไขด้วย |
| 5 | Deploy production | ยังยืนยันไม่ได้ | แจ้งเมื่อ API ชุดนี้ขึ้น production หน้าเว็บต้องขึ้นหลัง backend |

### 11.2 ควรปรับ

| # | เรื่อง | ปัจจุบัน | สิ่งที่ขอ |
|---|---|---|---|
| 6 | ข้อมูลใน pre-check | หน้าเว็บเรียก `GET /lineMaintenances/flightInfo/{id}` ทีละใบเพื่อรู้บริการ และ `GET /contract/byid/{id}` เพื่อรู้สกุลเงิน | เพิ่ม `hasStandby`, `hasOnCall`, `currencyType` และยืนยันว่าผู้ใช้ที่มีสิทธิ์ Invoice แต่ไม่มีสิทธิ์ Contract เรียก `contract/byid` ได้ |
| 7 | บันทึก role หลายใบ | เรียก `update-serviceTypeRole` ทีละใบ ถ้าใบกลางล้ม บางใบจะบันทึกไปแล้ว | endpoint แบบ batch ที่บันทึกทั้งชุดหรือไม่บันทึกเลย |
| 8 | ข้อความ error | mapping ตอบภาษาไทย ไม่มี error code (เช่น ใบ Locked) | error code หรือข้อความภาษาอังกฤษ |
| 9 | Flight ที่ Aircraft Type ไม่มีใน master | สร้าง Flight ด้วย `B787` ได้ แต่ acType เป็น `null` จึงหา Contract ไม่เจอ (TEST-ROLE-11) | validate Aircraft Type ตอนสร้าง Flight |

### 11.3 รุ่นถัดไป

| # | เรื่อง | สิ่งที่ขอ |
|---|---|---|
| 10 | เลือก role แยกตามบริการ (หัวข้อ 10) | ตัวอย่างจริง: LG007/25 (AXB) A330 มี Standby Engineer 234 และ On-Call Mechanic 100 TEST-ROLE-13 เลือก Mechanic ได้แค่ On-Call 100 ควรได้ 334 field ที่เสนออยู่ในหัวข้อ 10.3 |

### 11.4 ข้อมูลทดสอบที่ใช้ได้

- THF TEST-ROLE-01 ถึง 16 (ส่วนใหญ่ Mapped แล้ว รายละเอียดในหัวข้อ 9)
- ใบที่ยังไม่ถูกสร้าง Invoice: TEST-ROLE-11 (ไม่พบ Contract) และ TEST-ROLE-14 (Contract KMI Rate 0 ทั้งหมด)
- Contract ที่แก้ราคาเพื่อทดสอบ: LG005/25 (KZR) BKK B787 / B788 / B789 = 234 / 150 / 195 / 100 และ LG007/25 (AXB) BKK A330 / A339 = 234 / 0 / 0 / 100
- การทดสอบข้อ 2 ซ้ำต้องใช้ THF ที่ยังไม่มี role แจ้งฝั่งหน้าเว็บให้สร้างได้
