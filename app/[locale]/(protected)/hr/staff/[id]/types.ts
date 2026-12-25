// ── Staff Profile Types ──

export interface StaffLicense {
    number: string
    category: string
    issuedDate: string
    expiryDate: string
    status: string
    limitations?: string
    aircraftRatings?: string[]
}

export interface TrainingRecord {
    course: string
    courseCode?: string
    type: string
    dateFrom: string
    dateTo: string
    validUntil: string
    status: string
}

export interface WorkExperience {
    id?: number
    title: string
    company: string
    period: string
    description: string
}

export interface Education {
    id?: number
    degree: string
    institution: string
    /** Display text, e.g. "2017 – 2021" */
    year: string
    /** Empty / missing when unknown (mock data has only `year`) */
    startYear?: string
    endYear?: string
    field: string
}

export interface LogbookEntry {
    date: string
    aircraft: string
    regNo: string
    taskType: string
    thfNo: string
    description: string
    hours: number
    signedOff: boolean
}

// ── Print Preview Types ──

export interface AmelLicense {
    licenseNo: string
    ratings: string[]
    validFrom: string
    validTo: string
}

export interface PreviousTrainingRecord {
    dateFrom: string
    dateTo: string
    course: string
    provider: string
}

export interface CurrentTrainingRecord {
    id?: number
    courseCode?: string
    dateFrom: string
    dateTo: string
    validUntil: string
    course: string
    provider: string
    status?: string
}

export interface PreviousEmployment {
    employer: string
    position: string
    from: string
    to: string
}

export interface StaffData {
    id: number
    empId: string
    name: string
    nameEn: string
    position: string
    department: string
    status: string
    startDate: string | null
    endDate: string | null
    stationId?: number | null
    /** Station code from stationObj; may be empty when byid sends only stationId. */
    station?: string
    initials: string
    avatarBg: string
    profileImage?: string
    titleName?: string
    /** Name title master id (titleObj.id) */
    titleId?: number
    dob: string
    idCard: string
    /** Passport number ('-' when not set) */
    passportNumber?: string
    /** Passport expiry as YYYY-MM-DD ('-' when not set) */
    passportExpiry?: string
    nationality: string
    phone: string
    email: string
    address: string
    /** Address in English ('-' when not set); address is the Thai one */
    addressEn?: string
    placeOfBirth: string
    license?: StaffLicense
    ratings: string[]
    training: TrainingRecord[]
    experience: WorkExperience[]
    education: Education[]
    logbook: LogbookEntry[]
    amelLicenses?: AmelLicense[]
    previousTraining?: PreviousTrainingRecord[]
    currentTraining?: CurrentTrainingRecord[]
    previousEmployment?: PreviousEmployment[]
    jobNote?: string
    staffType?: string
    staffTypeId?: number
    /** Department Mapping row that sets position, department and AMO 145 */
    mappingId?: number | null
    /** The staff member's own organisation ids (underCLevelId = Unit); null when not set. */
    orgUnitId?: number | null
    orgDivisionId?: number | null
    orgDepartmentId?: number | null
    orgPositionId?: number | null
    orgPositionLevelId?: number | null
    /** The staff member's own Job Title (staffJobTitles master); null when not set. */
    orgJobTitleId?: number | null
    nationalTypeId?: number | null
    jobGradeId?: number | null
    careerTrackId?: number | null
    employmentStatusId?: number | null
}

export type TabName = 'Profile' | 'Training' | 'Experience' | 'Logbook Records' | 'User Account'
