# API Specification: Master Data - Staff Management

เอกสารนี้อธิบายโครงสร้างของ API สำหรับจัดการข้อมูลหลักส่วน Staff Management (อ้างอิงจาก Postman Collection)

## 1. Endpoint: listdata

- **Method:** `POST`
- **Path:** `/master/staff-management/listdata`
- **Description:** (รอระบุคำอธิบายเพิ่มเติม)

### Example Request Body (JSON)

```json
{
  "keyword": "",
  "name": "",
  "employeeId": "",
  "staffDepartmentPositionId": 0,
  "staffDepartmentMappingId": 0,
  "staffDepartmentPositionAmo145IdList": [0],
  "departmentId": 0,
  "stationId": 0,
  "staffstypeId": [0],
  "isActive": true,
  "sortBy": "",
  "sortDirection": "",
  "page": 1,
  "perPage": 20
}
```

> **2026-12-14:** เพิ่ม `staffDepartmentMappingId` · ไม่มี filter `isDepartmentAmo145` แล้ว — หน้า Work Experience Records ส่ง id ตำแหน่ง AMO145 ทั้งหมดใน `staffDepartmentPositionAmo145IdList` เมื่อไม่ได้เลือก filter

### Example Response (JSON)

> (ยังไม่มีข้อมูล Response ตัวอย่างใน Postman Collection)

---

## 2. Endpoint: byid

- **Method:** `GET`
- **Path:** `/master/staff-management/byid/{id}`
- **Description:** ข้อมูลพนักงานทั้งชุด (ใช้ในหน้า HR Staff Detail และเป็นฐานของ `buildStaffUpsertRequest`)
- **Frontend type:** `StaffByIdData` (`lib/api/qa/staff-management.ts`)

### Response (สรุปโครงสร้าง)

| Field | Type | หมายเหตุ |
|---|---|---|
| `id`, `code`, `name`, `fullNameEn` | number / string | `name` = ชื่อไทย |
| `titleId`, `titleObj` | number, object | `titleObj` = `{id, nameEn, nameTh, sortOrder, isdelete, audit}` เช่น `{1, "Mr.", "นาย", 10}` · ไม่มี `title` (string) แล้ว — แสดงผลด้วย `staffTitleText` |
| `dateOfBirth`, `startDate` | `"YYYY-MM-DD"` | |
| `endWorkingDate` | ISO date-time | ไม่มี `endDate` แล้ว |
| `placeOfBirth`, `nationality`, `idCardNo`, `phone`, `email`, `address`, `employeeId` | string | |
| `isUser`, `userId` | boolean, number | บัญชี login ที่ผูกกับพนักงาน |
| `staffDepartmentMappingId` | number / null | id ของ Department Mapping (Position ID) · ตำแหน่ง แผนก และ AMO145 ทั้งหมดมาจาก mapping นี้ |
| `staffNationalTypeId`, `staffCareerTrackId`, `staffJobGradeId`, `staffEmploymentStatusId` | number / null | ID Type (1 Thai ID, 2 Passport), Career Track, Job Grade, Employment Status (`/master/staffEmploymentStatuses`) |
| `positionObj` | object | มี `staffDepartmentId` |
| `staffDepartmentPositionAmo145Obj` | object | มี `staffDepartmentAmo145Id` |
| `staffDepartmentAmo145Obj`, `departmentObj`, `staffstypeObj`, `stationObj` | object | `{id, code, name, description, isdelete, audit}` |
| `stationId`, `jobTitle`, `profileImagePath`, `isActive` | | |
| `educations[]` | | `degree`, `institution`, `fieldOfStudy`, **`startYear`, `endYear`** |
| `workExperiences[]` | | `periodFrom` / `periodTo` เป็น `"YYYY-MM-DD"` |
| `staffDocumentList[]` | | มี `staffDocumentStatusObj`, `staffDocumentTypeObj` |
| `staffAircraftLicenseList[]` | | `aircraftEngineId` + `aircraftEngineObj` (`familyCode`, `series`, `engineCode`, `similarTechnology`, `validFrom`, `validTo`, `updatedBy`, `updatedAtUtc`) |
| `staffAmelLicenseList[]` | | `licenseNumber`, `categoryId`, `issuedDate`, `expiryDate`, `limitations`, `aircraftRatings`, `attachmentFilePath`, `attachmentFileName` |
| `staffStationTransferList[]` | | `stationId` + **`stationObj`** + audit |

ทุก item ใน list มี `id`, `staffId`, `isdelete`, `createddate`, `createdby`, `updateddate`, `updatedby` · frontend กรอง `isdelete: true` ออกก่อนแสดงผล

> **2026-12-14 (ปัญหาฝั่ง backend):** `byid` ส่ง `staffDepartmentPositionAmo145Obj` และ `staffDepartmentAmo145Obj` เป็น `null` แม้ mapping เป็น AMO145 (`listdata` ส่งค่าถูกต้อง) · frontend ใช้ `useStaffAmo145` ดึงจาก `GET /staffs/department-mappings/byid/{id}` แทนเมื่อเป็น `null`

> **2026-11-15:** sync type กับ response ล่าสุด — `staffStationTransferList[].stationObj` (Roster ใช้ `stationObj.code` ก่อน แล้วจึง fallback ไป master station), `aircraftEngineObj.similarTechnology`, ลบ `endDate` ที่ไม่มีใน response

---

## 3. Endpoint: upsert

- **Method:** `POST`
- **Path:** `/master/staff-management/upsert`
- **Description:** สร้าง (`staffId: 0`) หรือแก้ไขพนักงาน ส่งข้อมูลทั้งชุดทุกครั้ง (list ที่ไม่ส่งไป = ถูกลบ)
- **Frontend:** `upsertStaff` / `buildStaffUpsertRequest` (`lib/api/qa/staff-management.ts`)

### Example Request Body (JSON)

```json
{
  "staffId": 0,
  "titleId": 0,
  "fullNameTh": "string",
  "fullNameEn": "string",
  "dateOfBirth": "string",
  "placeOfBirth": "string",
  "nationality": "string",
  "idCardNo": "string",
  "phone": "string",
  "email": "string",
  "address": "string",
  "employeeId": "string",
  "startDate": "string",
  "endWorkingDate": "string",
  "staffDepartmentMappingId": 0,
  "staffNationalTypeId": 0,
  "staffCareerTrackId": 0,
  "staffJobGradeId": 0,
  "staffEmploymentStatusId": 0,
  "stationId": 0,
  "staffstypeid": 0,
  "jobTitle": "string",
  "profileImagePath": "string",
  "educations": [
    {
      "id": 0,
      "degree": "string",
      "institution": "string",
      "fieldOfStudy": "string",
      "startYear": 0,
      "endYear": 0
    }
  ],
  "workExperiences": [
    {
      "id": 0,
      "jobTitle": "string",
      "company": "string",
      "periodFrom": "string",
      "periodTo": "string",
      "description": "string"
    }
  ],
  "staffDocumentList": [
    {
      "id": 0,
      "staffDocumentStatusId": 0,
      "staffDocumentTypeId": 0,
      "fileName": "string",
      "filePath": "string"
    }
  ],
  "staffAmelLicenseList": [
    {
      "id": 0,
      "licenseNumber": "string",
      "categoryId": 0,
      "issuedDate": "string",
      "expiryDate": "string",
      "limitations": "string",
      "aircraftRatings": "string",
      "attachmentFilePath": "string",
      "attachmentFileName": "string"
    }
  ],
  "staffAircraftLicenseList": [
    {
      "id": 0,
      "aircraftEngineId": 0,
      "isDelete": true
    }
  ],
  "staffStationTransferList": [
    {
      "id": 0,
      "stationId": 0,
      "isDelete": true
    }
  ]
}
```

### หมายเหตุ

- **2026-12-18 (จาก Swagger staging):**
  - `upsert` และ `migration/import-staff(-validate)` `staffInfo` รับ `underCLevelId`, `staffDivisionId`, `staffDepartmentId`, `staffDepartmentPositionId`, `staffDepartmentPositionLevelId` เพิ่ม (nullable) · `byid` / `listdata` ไม่ส่งกลับ
  - frontend ส่ง `staffDivisionId`, `staffDepartmentId`, `staffDepartmentPositionId`, `staffDepartmentPositionLevelId` จากแถว Department Mapping เดียวกับ `staffDepartmentMappingId` เสมอ (ค่าจึงไม่ขัดกัน): `upsertStaff` โหลด mapping ด้วย `GET /staffs/department-mappings/byid/{id}` ก่อนบันทึก (โหลดไม่ได้ = บันทึกแบบเดิมโดยไม่ส่ง id เหล่านี้) · import ใช้ mapping ที่จับคู่จาก Company Position · ไม่มี mapping = ไม่ส่ง
  - **`underCLevelId` ยังไม่ส่ง** เพราะ mapping ไม่มี field นี้ รอ backend บอกว่ามาจาก master ไหน
  - import อ่านคอลัมน์ **End Working Date** (หรือ End Date) เป็น `endWorkingDate` · ช่องว่าง = ไม่ส่ง เพื่อไม่ล้างวันที่เดิมของพนักงานที่มีอยู่แล้ว
  - mapping (`/staffs/department-mappings`) คืน `staffDivisionId`, `staffJobTitleId` เพิ่ม
  - `staffAircraftLicenseList[].staffAircraftLicensTypeId` (สะกดตาม backend) มีทั้งใน `byid` และ `upsert` · `buildStaffUpsertRequest` ส่งค่าเดิมกลับเมื่อมี · ยังไม่มี UI ให้เลือก รอ backend ยืนยัน master
  - `listdata` รับ filter `staffDepartmentMappingId` (frontend ส่งเมื่อมีค่า) และคืน `isUser`, `userId`, `stationId`, `stationObj`, `staffStationTransferList` เพิ่ม

- **2026-12-15:** เพิ่ม **`staffEmploymentStatusId`** (id ของ master `/master/staffEmploymentStatuses`) ใน `listdata` / `byid` / `upsert` และ `Staffs-list` / `Staffs-byid` / `Staffs-upsert` · ส่ง `null` เมื่อไม่ได้เลือก · `buildStaffUpsertRequest` ส่งค่าเดิมเมื่อแก้ส่วนอื่น · `migration/import-staff(-validate)` `staffInfo` มี field นี้ด้วย

- **2026-12-14:** `staffDepartmentPositionId`, `isDepartmentAmo145`, `staffDepartmentPositionAmo145Id` ถูกแทนด้วย **`staffDepartmentMappingId`** และเพิ่ม `staffNationalTypeId`, `staffCareerTrackId`, `staffJobGradeId` · ส่ง `null` เมื่อไม่ได้เลือก · `byid` ไม่มี `isDepartmentAmo145` แล้ว ให้ใช้ `isAmo145Staff` (listdata) หรือ `useStaffAmo145` (byid) · `migration/import-staff(-validate)` `staffInfo` ใช้ field ชุดเดียวกัน

- **2026-11-15:** `title` (string) เปลี่ยนเป็น **`titleId`** (number, id ของ master คำนำหน้าชื่อ) · `buildStaffUpsertRequest` ส่ง `titleId` เดิมของพนักงาน (`titleId` หรือ `titleObj.id`) เมื่อแก้ส่วนอื่น

- **2026-11-15:** `educations[].year` แยกเป็น `startYear` + `endYear` · frontend ส่ง `0` เมื่อไม่ระบุปี · `GET byid` คืน `startYear` / `endYear` (ข้อมูลเก่ามีแค่ `endYear`, `startYear` เป็น `null`)
- การแสดงผลปีใช้ `formatEducationYears` → `2017 – 2021`, `2021`, `2017 – Present`
- `buildStaffUpsertRequest` ตัด education ที่ `isdelete: true` ออก ไม่ส่งกลับไป

### Example Response (JSON)

```json
{ "message": "string", "responseData": ["string"], "error": "string" }
```

> `responseData` เป็น list ของ string · หน้า New Staff อ่านตัวแรกเป็น staffId ถ้าเป็นตัวเลข (`upsertedStaffId`) แล้วพาไปหน้า detail · ถ้าไม่ใช่ตัวเลขกลับไปหน้า Staff List

---

## 4. Endpoint: delete

- **Method:** `POST`
- **Path:** `/master/staff-management/delete`
- **Description:** (รอระบุคำอธิบายเพิ่มเติม)

### Example Request Body (JSON)

```json
{
  "id": 0,
  "userName": "string"
}
```

### Example Response (JSON)

> (ยังไม่มีข้อมูล Response ตัวอย่างใน Postman Collection)

---

## 5. Endpoint: positions

- **Method:** `GET`
- **Path:** `/master/staff-management/positions`
- **Description:** (รอระบุคำอธิบายเพิ่มเติม)

### Example Response (JSON)

> (ยังไม่มีข้อมูล Response ตัวอย่างใน Postman Collection)

---

## 6. Endpoint: departments

- **Method:** `GET`
- **Path:** `/master/staff-management/departments`
- **Description:** (รอระบุคำอธิบายเพิ่มเติม)

### Example Response (JSON)

> (ยังไม่มีข้อมูล Response ตัวอย่างใน Postman Collection)

---


## 7. Endpoint: print-preview

- **Method:** `GET`
- **Path:** `/staffs/{staffId}/print-preview`
- **Description:** ข้อมูลสำหรับฟอร์ม Certifying Staff Maintenance Experience Summary (QA Document › Work Experience Records)
- **Frontend:** `getStaffPrintPreview` → `useStaffPrintPreview` → `CertifyingStaffPreview.tsx`

### Response (สรุปโครงสร้าง)

| Field | หมายเหตุ |
|---|---|
| `profile` | โครงสร้างเดียวกับ `GET /master/staff-management/byid/{id}` (type `StaffByIdData`) — มี `titleId` + `titleObj`, ไม่มี `title` |
| `training.summary` | `totalCourses`, `expired`, `permanent`, `expiringSoon` + list ของแต่ละกลุ่ม (`totalCoursesList`, `expiredList`, `permanentList`, `expiringSoonList`) |
| `training.records[]` / list ใน summary | `id`, `courseName`, `courseCode`, `validUntil`, `providedBy`, `status`, `dateFrom`, `dateTo` |
| `training.needsMatrix` | `completionPercentage`, `validCount`, `totalRequired`, `courses[] {courseName, isRequired, status}` |
| `training.histories[]` | `id`, `courseName`, `academyName`, `dateFrom`, `dateTo` |
| `summaryOfMaintenaneObj` | `group1`, `group2`, `group3`, `trainingManagementInstructor`, `total` — ใช้ใน Part 4 ของฟอร์ม |

> **ชื่อ key สะกดผิดใน API:** `summaryOfMaintenaneObj` (ขาด "c") · frontend อ่านตัวนี้ก่อน และรองรับ `summaryOfMaintenanceObj` ไว้ด้วยถ้า backend แก้ชื่อ
>
> **2026-11-15:** Part 4 เดิมเป็นตัวเลข hardcode (370 / 6 / 2 / 378) → ใช้ค่าจาก `summaryOfMaintenaneObj` · แถว Group 3 ไม่อยู่ในแบบฟอร์มต้นฉบับ แสดงเฉพาะเมื่อ `group3 > 0`

---

---

## 8. Master คำนำหน้าชื่อ (titles)

- **`GET /master/titles/listdata`** → `{ message, responseData: StaffTitle[], error }`
- **`GET /master/titles/{id}`** → `{ message, responseData: StaffTitle, error }`
- **`POST /master/titles/upsert`** body `{ id, nameTh, nameEn, sortOrder }` (`id: 0` = สร้างใหม่) → `{ message, responseData: StaffTitle, error }` · frontend `upsertStaffTitle` → `useUpsertStaffTitle` (สำเร็จเมื่อ `message === "success"` แล้ว refresh รายการ) · ยังไม่มีหน้าจัดการ master นี้ใน UI
- **`POST /master/titles/delete`** body `{ id }` → `{ message, responseData: StaffTitle (isdelete: true), error }` · frontend `deleteStaffTitle` → `useDeleteStaffTitle` (สำเร็จแล้ว refresh รายการ) · listdata กรอง `isdelete` ออก · พนักงานที่ใช้ title ที่ถูกลบยังมี `titleObj` เดิม (ยังแสดงผลได้) แต่จะไม่อยู่ในตัวเลือกของฟอร์ม
- `StaffTitle` = `{ id, nameTh, nameEn, sortOrder, isdelete, createddate, createdby, updateddate, updatedby }`
- **Frontend:** `getStaffTitles` / `getStaffTitleById` (`lib/api/master/staff-titles.ts`) → `useStaffTitles` / `useStaffTitleById` (`staff-titles.hooks.ts`) · ใช้ในฟอร์ม New Staff, Edit Personal Info และ Staff Excel Import (แปลง Title → `titleId`)
- staging (2026-11-15): `1` Mr./นาย · `2` Mrs./นาง · `3` Miss/นางสาว · `4` Ms./นางสาว · `5` Dr./ดร.
- Miss กับ Ms. ใช้ชื่อไทยเดียวกัน → `resolveStaffTitleId` จับคู่ชื่อตรงตัวก่อน ("Ms." → 4, "Miss" → 3, "นางสาว" → 3 ตาม sortOrder) · select ภาษาไทยแสดง "นางสาว (Miss)" / "นางสาว (Ms.)"
