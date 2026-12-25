'use client'

import { useState, useRef, useMemo, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, User, Phone, Briefcase, Save, UserPlus, Camera, Trash2, ChevronDown, GraduationCap, Plus, Loader2, FileText, Upload, X, CheckCircle2, Shield, Award, Pencil, Plane } from 'lucide-react'
import { useUpsertStaff, useUploadStaffFile } from '@/lib/api/hooks/useQAStaffManagement'
import { careerTrackApi, employmentStatusApi, jobGradeApi, jobGradeLabel, nationalTypeApi } from '@/lib/api/master/code-name-master'
import { useCodeNameMasterList } from '@/lib/api/master/code-name-master.hooks'
import { mappingOrgIds } from '@/lib/api/master/staff-department-mapping'
import { POSITION_MAPPING_FIELD_LABELS, type PositionMappingField } from '@/lib/api/master/position-mapping-fields'
import OptionCombobox from '@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox'
import { PositionMappingAmoDetails } from '../components/PositionMappingDetails'
import { selectionOrgIds, unresolvedPositionNote, usePositionMappingSelection } from '../components/usePositionMappingSelection'
import { useCombinations } from '@/lib/api/master/aircraft-engine/aircraftEngine.hooks'
import { UpsertStaffRequest } from '@/lib/api/qa/staff-management'
import { toast } from 'sonner'
import { dateTimeUtils } from '@/lib/dayjs'
import { useStaffDocumentTypes } from '@/lib/api/master/staff/staffDocumentTypes.hooks'
import type { StaffDocumentType } from '@/lib/api/master/staff/staffDocumentTypes'
import { groupCombinationDisplayLabels } from '@/lib/utils/aircraftEngineDisplay'
import { useStaffsTypesAll } from '@/lib/api/hooks/useStaffsTypes'
import { useStations } from '@/lib/api/hooks/useStations'
import { useAmelCategories } from '@/lib/api/master/amel-categories.hooks'
import { useStaffTitles } from '@/lib/api/master/staff-titles.hooks'
import { upsertedStaffId } from '@/lib/api/qa/staff-management'
import { useLocale } from "next-intl";
import { formatAmelCategoryLabel } from '@/lib/api/master/amel-categories'
import {
    AmelEndorsementField,
    DEFAULT_AMEL_ENDORSEMENT,
    endorsementToLimitations,
    validateEndorsement,
} from '../components/AmelEndorsementField'

// ── Form State ──
interface StaffForm {
    // Personal Info
    name: string
    nameEn: string
    /** Selected name title id (titleObj.id), as a string for the <select> */
    titleName: string
    dob: string
    placeOfBirth: string
    /** National type id (Thai ID / Passport) */
    idType: string
    /** Thai ID card number */
    idCard: string
    passportNumber: string
    /** Passport expiry, YYYY-MM-DD */
    passportExpiry: string
    nationality: string
    // Contact
    phone: string
    email: string
    /** Address in Thai */
    address: string
    addressEn: string
    // Employment
    empId: string
    /** Department Mapping id, as a string; sets Position, Position Level and AMO 145, and fills Unit, Division, Department and Job Title */
    position: string
    jobGrade: string
    careerTrack: string
    employmentStatus: string
    staffType: string
    station: string
    jobTitle: string
    startDate: string
}

interface EducationItem {
    degree: string
    institution: string
    field: string
    startYear: string
    endYear: string
}

interface ExperienceItem {
    title: string
    company: string
    periodFrom: string
    periodTo: string
    description: string
}

interface AmelLicenseForm {
    licenseNumber: string
    selectedCategories: string[]
    issuedDate: string
    expiryDate: string
    attachmentFile: File | null
    attachmentFilePath: string
    attachmentFileName: string
    attachmentUploading: boolean
    hasEndorsement: boolean
    endorsementText: string
}

interface DocumentUpload {
    key: string
    label: string
    subtitle?: string
    staffDocumentTypeId: number
    file: File | null
    filePath: string
    fileName: string
    uploading: boolean
}

const INITIAL_FORM: StaffForm = {
    name: '',
    nameEn: '',
    titleName: '',
    dob: '',
    placeOfBirth: '',
    idType: '',
    idCard: '',
    passportNumber: '',
    passportExpiry: '',
    nationality: 'Thai',
    phone: '',
    email: '',
    address: '',
    addressEn: '',
    empId: '',
    position: '',
    jobGrade: '',
    careerTrack: '',
    employmentStatus: '',
    staffType: '',
    station: '',
    jobTitle: '',
    startDate: dateTimeUtils.todayLocal(),
}

// POSITIONS and DEPARTMENTS are now fetched from the API via organization hooks
// STAFF_TYPES are now fetched from the API via useStaffsTypesAll()


// DOCUMENT_TYPES is now fetched from the API via useStaffDocumentTypes()

// AIRCRAFT_TYPE_LICENSES removed — now fetched from API via useCombinations()

// AMEL_LICENSE_CATEGORIES are now fetched from API via useAmelCategories()

// ── Validation Rules ──
const VALIDATION_RULES: Record<string, { validate: (v: string) => string | null }> = {
    name: { validate: (v) => !v.trim() ? 'Full Name (Thai) is required' : null },
    nameEn: { validate: (v) => !v.trim() ? 'Full Name (English) is required' : !/^[a-zA-Z\s.'-]+$/.test(v.trim()) ? 'Please enter English characters only' : null },
    titleName: { validate: (v) => !v ? 'Title is required' : null },
    dob: { validate: (v) => !v ? 'Date of Birth is required' : null },
    idCard: { validate: () => null },
    nationality: { validate: (v) => !v.trim() ? 'Nationality is required' : null },
    phone: { validate: (v) => !v.trim() ? 'Phone is required' : !/^[0-9+\-()\s]{8,15}$/.test(v.trim()) ? 'Invalid phone number format' : null },
    email: { validate: (v) => !v.trim() ? 'Email is required' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? 'Invalid email format' : null },
    empId: { validate: (v) => !v.trim() ? 'Employee ID is required' : null },
    position: { validate: (v) => !v ? 'Position is required' : null },
    startDate: { validate: (v) => !v ? 'Start Date is required' : null },
}

// ── Reusable Components ──
const inputBase =
    'w-full text-sm px-3.5 py-2.5 rounded-lg border bg-white text-slate-800 placeholder:text-slate-300 focus:outline-none focus:ring-2 transition-all'
const inputNormal = `${inputBase} border-slate-200 focus:ring-blue-100 focus:border-blue-300`
const inputError = `${inputBase} border-red-300 focus:ring-red-100 focus:border-red-400 bg-red-50/30`
const selectBase =
    'w-full text-sm px-3.5 py-2.5 rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-2 transition-all appearance-none cursor-pointer'
const selectNormal = `${selectBase} border-slate-200 focus:ring-blue-100 focus:border-blue-300`
const selectError = `${selectBase} border-red-300 focus:ring-red-100 focus:border-red-400 bg-red-50/30`

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string | null; children: React.ReactNode }) {
    return (
        <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                {label} {required && <span className="text-red-400">*</span>}
            </label>
            {children}
            {error && <p className="mt-1 text-[11px] font-medium text-red-500">{error}</p>}
        </div>
    )
}

function SectionCard({
    icon,
    iconBg,
    iconColor,
    title,
    description,
    children,
    defaultOpen = true,
}: {
    icon: React.ReactNode
    iconBg: string
    iconColor: string
    title: string
    description: string
    children: React.ReactNode
    defaultOpen?: boolean
}) {
    const [open, setOpen] = useState(defaultOpen)

    return (
        <div className="bg-white border border-[#e8ecf1] rounded-[14px] py-6 px-7 mb-4">
            <div
                className="flex items-center gap-2.5 cursor-pointer select-none"
                onClick={() => setOpen(prev => !prev)}
            >
                <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: iconBg, color: iconColor }}
                >
                    {icon}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="text-base font-bold text-slate-800">{title}</div>
                    <div className="text-xs text-slate-400">{description}</div>
                </div>
                <ChevronDown className={`h-4.5 w-4.5 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </div>
            {open && (
                <div className="border-t border-slate-100 mt-4 pt-5">
                    {children}
                </div>
            )}
        </div>
    )
}

// ── Required fields for completion tracking ──
// In the order the form shows them, so "Missing:" reads top to bottom
const REQUIRED_FIELDS: (keyof StaffForm)[] = [
    'titleName', 'name', 'nameEn', 'dob', 'nationality', 'idCard',
    'phone', 'email', 'empId', 'startDate', 'position'
]

/** Field labels as the form shows them, to name what is still missing. */
const REQUIRED_FIELD_LABELS: Partial<Record<keyof StaffForm, string>> = {
    name: 'Full Name (Thai)',
    nameEn: 'Full Name (English)',
    titleName: 'Title',
    dob: 'Date of Birth',
    // Filled by either the Thai ID card number or the passport number
    idCard: 'Thai ID Card No. or Passport No.',
    nationality: 'Nationality',
    phone: 'Phone',
    email: 'Email',
    empId: 'Employee ID',
    position: 'Position',
    startDate: 'Start Date',
}

// ── Main Page ──
export default function NewStaffPage() {
    const locale = useLocale();
    const router = useRouter()
    const [form, setForm] = useState<StaffForm>(INITIAL_FORM)
    const [profileImage, setProfileImage] = useState<string | null>(null)
    const [profileImagePath, setProfileImagePath] = useState<string>('')
    const [isUploading, setIsUploading] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [educations, setEducations] = useState<EducationItem[]>([])
    const [experiences, setExperiences] = useState<ExperienceItem[]>([])
    const [touched, setTouched] = useState<Record<string, boolean>>({})
    const [submitAttempted, setSubmitAttempted] = useState(false)
    const [documents, setDocuments] = useState<DocumentUpload[]>([])

    // Fetch document types from API and initialize documents
    const { data: docTypesResp } = useStaffDocumentTypes()
    useEffect(() => {
        const raw = docTypesResp?.responseData ?? []
        if (raw.length > 0 && documents.length === 0) {
            setDocuments(raw.map((dt: StaffDocumentType) => ({
                key: dt.code,
                label: dt.name,
                staffDocumentTypeId: dt.id,
                file: null,
                filePath: '',
                fileName: '',
                uploading: false,
            })))
        }
    }, [docTypesResp])
    const docInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
    const [selectedLicenseIds, setSelectedLicenseIds] = useState<number[]>([])
    const [showLicenseModal, setShowLicenseModal] = useState(false)
    const [tempLicenseIds, setTempLicenseIds] = useState<number[]>([])
    const [amelLicense, setAmelLicense] = useState<AmelLicenseForm>({
        licenseNumber: '', selectedCategories: [], issuedDate: '', expiryDate: '',
        attachmentFile: null, attachmentFilePath: '', attachmentFileName: '', attachmentUploading: false,
        hasEndorsement: false, endorsementText: DEFAULT_AMEL_ENDORSEMENT,
    })
    const [amelEndorsementError, setAmelEndorsementError] = useState<string | null>(null)
    const amelAttachmentRef = useRef<HTMLInputElement>(null)

    // ── API Mutations ──
    const upsertMutation = useUpsertStaff()
    const uploadMutation = useUploadStaffFile()

    // ── Position (Department Mapping) with Position Display, Unit, Division, Department and Job Title ──
    const {
        mappingsLoading, selection, selectedMapping, positionUnresolved, matchCount,
        fieldOptions, fieldLoading, fieldLabel, positionComboOptions, positionDisplay, handlePositionChange, handleFieldChange,
    } = usePositionMappingSelection(
        form.position ? Number(form.position) : null,
        id => setForm(prev => ({ ...prev, position: id ? id.toString() : '' }))
    )
    const mappingFieldSelect = (field: PositionMappingField) => (
        <Field label={POSITION_MAPPING_FIELD_LABELS[field]}>
            <select
                value={selection[field]}
                onChange={e => handleFieldChange(field, e.target.value)}
                disabled={fieldLoading[field]}
                className={`${selectNormal} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
                {fieldOptions[field].map(o => (
                    <option key={o.value} value={o.value}>{o.value ? o.label : `Select ${POSITION_MAPPING_FIELD_LABELS[field]}`}</option>
                ))}
            </select>
        </Field>
    )
    const { data: nationalTypeData } = useCodeNameMasterList(nationalTypeApi)
    const { data: jobGradeData } = useCodeNameMasterList(jobGradeApi)
    const { data: careerTrackData } = useCodeNameMasterList(careerTrackApi)
    const idTypes = (nationalTypeData?.responseData ?? []).filter(r => !r.isdelete)
    const jobGrades = (jobGradeData?.responseData ?? []).filter(r => !r.isdelete)
    const careerTracks = (careerTrackData?.responseData ?? []).filter(r => !r.isdelete)
    const { data: employmentStatusData } = useCodeNameMasterList(employmentStatusApi)
    const employmentStatuses = (employmentStatusData?.responseData ?? []).filter(r => !r.isdelete)
    const { staffTypes: staffTypesList } = useStaffsTypesAll()
    const { data: stationsData } = useStations()
    const stations = useMemo(() => (stationsData?.responseData || []).filter(s => !s.isdelete), [stationsData])
    const { data: amelCategoriesData } = useAmelCategories()
    const { data: staffTitles = [], isLoading: titlesLoading } = useStaffTitles()
    const amelCategories = useMemo(() => (amelCategoriesData || []).filter(c => !c.isdelete), [amelCategoriesData])

    // ── Fetch aircraft engine combinations from API ──
    const { data: combinationsData } = useCombinations()
    const combinations = useMemo(() => combinationsData || [], [combinationsData])
    const [licenseSearch, setLicenseSearch] = useState('')

    // Group combinations by familyCode, filtered by search
    const groupedCombinations = useMemo(() => {
        const filtered = licenseSearch.trim()
            ? combinations.filter(c => c.displayLabel.toLowerCase().includes(licenseSearch.toLowerCase()))
            : combinations
        const groups: Record<string, typeof combinations> = {}
        for (const c of filtered) {
            if (!groups[c.familyCode]) groups[c.familyCode] = []
            groups[c.familyCode].push(c)
        }
        return groups
    }, [combinations, licenseSearch])

    const update = (field: keyof StaffForm, value: string) => {
        setForm(prev => ({ ...prev, [field]: value }))
    }

    const touch = useCallback((field: string) => {
        setTouched(prev => ({ ...prev, [field]: true }))
    }, [])

    // ── Validation ──
    const getError = useCallback((field: keyof StaffForm): string | null => {
        if (!submitAttempted && !touched[field]) return null
        const rule = VALIDATION_RULES[field]
        if (!rule) return null
        return rule.validate(form[field])
    }, [form, touched, submitAttempted])

    const hasErrors = useMemo(() => {
        return Object.keys(VALIDATION_RULES).some(field => {
            const rule = VALIDATION_RULES[field]
            return rule.validate(form[field as keyof StaffForm]) !== null
        })
    }, [form])

    const inputCls = useCallback((field: keyof StaffForm) => {
        return getError(field) ? inputError : inputNormal
    }, [getError])

    const selCls = useCallback((field: keyof StaffForm) => {
        return getError(field) ? selectError : selectNormal
    }, [getError])

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        // Validate image file type
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg']
        const extension = (file.name.split('.').pop() || '').toLowerCase()

        if (!file.type.startsWith('image/') || !allowedTypes.includes(file.type) || !allowedExtensions.includes(extension)) {
            toast.error('Please select an image file only (JPG, PNG, GIF, WEBP, SVG)')
            if (fileInputRef.current) fileInputRef.current.value = ''
            return
        }

        // Show local preview immediately
        const localUrl = URL.createObjectURL(file)
        setProfileImage(localUrl)

        // Convert file to base64
        const reader = new FileReader()
        reader.onload = async () => {
            const base64 = (reader.result as string).split(',')[1] // strip data:...;base64,
            const extension = file.name.split('.').pop() || 'jpg'
            const fileName = file.name.replace(/\.[^/.]+$/, '') // filename without extension

            setIsUploading(true)
            uploadMutation.mutate(
                {
                    FileBase64: base64,
                    FileType: 'staff_profile',
                    ExtensionFile: extension,
                    FileName: fileName,
                },
                {
                    onSuccess: (response) => {
                        const filePath = response.responseData?.[0]?.filePath || ''
                        setProfileImagePath(filePath)
                        setIsUploading(false)
                        toast.success('Photo uploaded successfully')
                    },
                    onError: (error) => {
                        setIsUploading(false)
                        toast.error(error.message || 'Failed to upload photo')
                    },
                }
            )
        }
        reader.readAsDataURL(file)

        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    const handleDocUpload = async (docKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        // Validate file type: images + pdf + doc/docx
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'doc', 'docx']
        const extension = (file.name.split('.').pop() || '').toLowerCase()
        if (!allowedExtensions.includes(extension)) {
            toast.error('Unsupported file type. Please upload an image (JPG, PNG) or document (PDF, DOC, DOCX)')
            const ref = docInputRefs.current[docKey]
            if (ref) ref.value = ''
            return
        }

        setDocuments(prev => prev.map(d => d.key === docKey ? { ...d, file, fileName: file.name, uploading: true } : d))

        const reader = new FileReader()
        reader.onload = async () => {
            const base64 = (reader.result as string).split(',')[1]
            const extension = file.name.split('.').pop() || 'pdf'
            const fileName = file.name.replace(/\.[^/.]+$/, '')

            uploadMutation.mutate(
                { FileBase64: base64, FileType: docKey, ExtensionFile: extension, FileName: fileName },
                {
                    onSuccess: (response) => {
                        const filePath = response.responseData?.[0]?.filePath || ''
                        setDocuments(prev => prev.map(d => d.key === docKey ? { ...d, filePath, uploading: false } : d))
                        toast.success(`${documents.find(dt => dt.key === docKey)?.label} uploaded`)
                    },
                    onError: (error) => {
                        setDocuments(prev => prev.map(d => d.key === docKey ? { ...d, file: null, fileName: '', uploading: false } : d))
                        toast.error(error.message || 'Upload failed')
                    },
                }
            )
        }
        reader.readAsDataURL(file)

        const ref = docInputRefs.current[docKey]
        if (ref) ref.value = ''
    }

    const handleRemoveDoc = (docKey: string) => {
        setDocuments(prev => prev.map(d => d.key === docKey ? { ...d, file: null, filePath: '', fileName: '' } : d))
    }

    const handleRemovePhoto = () => {
        setProfileImage(null)
        setProfileImagePath('')
    }

    // ── Completion calculation ──
    const { filled, total, pct, missing } = useMemo(() => {
        // Staff without a Thai ID card (foreign staff) give a passport number instead
        const isBlank = (f: keyof StaffForm) =>
            f === 'idCard' ? !form.idCard.trim() && !form.passportNumber.trim() : form[f].trim() === ''
        const missingFields = REQUIRED_FIELDS.filter(isBlank)
        const totalCount = REQUIRED_FIELDS.length
        const filledCount = totalCount - missingFields.length
        return {
            filled: filledCount,
            total: totalCount,
            pct: Math.round((filledCount / totalCount) * 100),
            /** Labels of the required fields still empty, in form order. */
            missing: missingFields.map(f => REQUIRED_FIELD_LABELS[f] ?? f),
        }
    }, [form])

    const isComplete = pct === 100

    // ── Build API request body ──
    const buildRequestBody = (): UpsertStaffRequest => {
        const orgIds = selectionOrgIds(selection)
        const selectedStaffTypeId = Number(form.staffType)
        const staffstypeid = !isNaN(selectedStaffTypeId) && selectedStaffTypeId > 0
            ? selectedStaffTypeId
            : (staffTypesList.find(s => s.code === form.staffType || s.name === form.staffType)?.id ?? 1)

        return {
            staffId: 0, // new staff
            titleId: Number(form.titleName) || 0,
            fullNameTh: form.name,
            fullNameEn: form.nameEn,
            dateOfBirth: form.dob || '',
            placeOfBirth: form.placeOfBirth || '',
            nationality: form.nationality || '',
            idCardNo: form.idCard || '',
            passportNumber: form.passportNumber.trim(),
            passportExpirationDate: form.passportExpiry || null,
            phone: form.phone || '',
            email: form.email || '',
            address: form.address || '',
            addressEn: form.addressEn.trim(),
            employeeId: form.empId || '',
            startDate: form.startDate || '',
            endWorkingDate: null,
            staffDepartmentMappingId: Number(form.position) || null,
            // Position and Level of the chosen Position ID; Unit, Division, Department and Job Title as picked
            ...mappingOrgIds(selectedMapping?.mapping),
            underCLevelId: orgIds.unitId,
            staffDivisionId: orgIds.divisionId,
            staffDepartmentId: orgIds.departmentId,
            staffJobTitleId: orgIds.jobTitleId,
            staffNationalTypeId: Number(form.idType) || null,
            staffJobGradeId: Number(form.jobGrade) || null,
            staffCareerTrackId: Number(form.careerTrack) || null,
            staffEmploymentStatusId: Number(form.employmentStatus) || null,
            stationId: form.station ? Number(form.station) : null,
            staffstypeid,
            jobTitle: form.jobTitle || selectedMapping?.positionName || '',
            profileImagePath: profileImagePath,
            educations: educations.map((edu, idx) => ({
                id: idx,
                degree: edu.degree,
                institution: edu.institution,
                fieldOfStudy: edu.field,
                startYear: parseInt(edu.startYear) || 0,
                endYear: parseInt(edu.endYear) || 0,
            })),
            workExperiences: experiences.map((exp, idx) => ({
                id: idx,
                jobTitle: exp.title,
                company: exp.company,
                periodFrom: exp.periodFrom || '',
                periodTo: exp.periodTo || '',
                description: exp.description || '',
            })),
            staffDocumentList: documents
                .filter(d => d.filePath)
                .map((d, idx) => ({
                    id: idx,
                    staffDocumentTypeId: d.staffDocumentTypeId,
                    fileName: d.fileName,
                    filePath: d.filePath,
                    staffDocumentStatusId: 1,
                })),
            staffAircraftLicenseList: selectedLicenseIds.map((engineId) => ({
                id: 0,
                aircraftEngineId: engineId,
                isDelete: false,
            })),
            staffAmelLicenseList: amelLicense.licenseNumber
                ? [{
                    id: 0,
                    licenseNumber: amelLicense.licenseNumber,
                    categoryId: amelCategories.find(c => c.code === amelLicense.selectedCategories[0])?.id || 0,
                    issuedDate: amelLicense.issuedDate || '',
                    expiryDate: amelLicense.expiryDate || '',
                    limitations: endorsementToLimitations(amelLicense),
                    attachmentFilePath: amelLicense.attachmentFilePath || '',
                    attachmentFileName: amelLicense.attachmentFileName || '',
                }]
                : [],
            staffStationTransferList: [],
        }
    }

    const handleSubmit = async () => {
        setSubmitAttempted(true)

        if (hasErrors || !isComplete) {
            toast.error('Please fix all validation errors before submitting')
            return
        }

        const endorsementErr = validateEndorsement(amelLicense)
        if (endorsementErr) {
            setAmelEndorsementError(endorsementErr)
            toast.error(endorsementErr)
            return
        }

        const body = buildRequestBody()

        upsertMutation.mutate(body, {
            onSuccess: (response) => {
                const staffId = upsertedStaffId(response)
                toast.success('Staff registered successfully!')
                if (staffId) {
                    router.push(`/${locale}/hr/staff/${staffId}`)
                } else {
                    router.push(`/${locale}/hr/staff`)
                }
            },
            onError: (error) => {
                toast.error(error.message || 'Failed to register staff')
            },
        })
    }

    const saving = upsertMutation.isPending

    return (
        <>
            <div className="p-8 min-h-screen rounded-xl">
                <div className="bg-slate-50 rounded-xl p-8">
                    {/* ── Top Bar ── */}
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <button
                                className="inline-flex items-center justify-center w-9 h-9 rounded-[10px] border border-slate-200 bg-white text-slate-600 cursor-pointer transition-all duration-200 shrink-0 hover:border-slate-400 hover:text-slate-800 hover:shadow-sm"
                                onClick={() => router.back()}
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            <div>
                                <h1 className="text-xl font-bold text-slate-800">New Staff Registration</h1>
                                <p className="text-sm text-slate-400">Fill in the information below to register a new staff member</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => router.back()}
                                className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer transition-all duration-200 hover:bg-slate-50 hover:border-slate-300"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={saving || !isComplete}
                                title={!isComplete ? `Missing: ${missing.join(', ')} (${filled}/${total})` : ''}
                                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-primary rounded-lg cursor-pointer transition-all duration-200 hover:bg-primary/80 border-none disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {saving ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <Save className="h-4 w-4" />
                                        Save Register
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-12 gap-4">
                        <div className="col-span-8">
                            {/* ─── Section 1: Personal Info ─── */}
                            <SectionCard
                                icon={<User className="h-4 w-4" />}
                                iconBg="#eff6ff"
                                iconColor="#2563eb"
                                title="Personal Info"
                                description="Basic personal information of the staff member"
                            >
                                <div className="grid grid-cols-3 gap-x-5 gap-y-4">
                                    <Field label="Title" required error={getError('titleName')}>
                                        <select value={form.titleName} onChange={e => update('titleName', e.target.value)} onBlur={() => touch('titleName')} className={selCls('titleName')}>
                                            <option value="">{titlesLoading ? 'Loading…' : 'Select Title'}</option>
                                            {staffTitles.map(t => <option key={t.id} value={String(t.id)}>{t.nameEn} ({t.nameTh})</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Full Name (Thai)" required error={getError('name')}>
                                        <input type="text" value={form.name} onChange={e => update('name', e.target.value)} onBlur={() => touch('name')} placeholder="ชื่อ-นามสกุล ภาษาไทย" className={inputCls('name')} />
                                    </Field>
                                    <Field label="Full Name (English)" required error={getError('nameEn')}>
                                        <input type="text" value={form.nameEn} onChange={e => update('nameEn', e.target.value)} onBlur={() => touch('nameEn')} placeholder="Full name in English" className={inputCls('nameEn')} />
                                    </Field>
                                    <Field label="Date of Birth" required error={getError('dob')}>
                                        <input type="date" value={form.dob} onChange={e => update('dob', e.target.value)} onBlur={() => touch('dob')} className={inputCls('dob')} />
                                    </Field>
                                    <Field label="Place of Birth">
                                        <input type="text" value={form.placeOfBirth} onChange={e => update('placeOfBirth', e.target.value)} placeholder="e.g. Bangkok" className={inputNormal} />
                                    </Field>
                                    <Field label="Nationality" required error={getError('nationality')}>
                                        <input type="text" value={form.nationality} onChange={e => update('nationality', e.target.value)} onBlur={() => touch('nationality')} placeholder="e.g. Thai" className={inputCls('nationality')} />
                                    </Field>
                                    <Field label="ID Type">
                                        <select value={form.idType} onChange={e => update('idType', e.target.value)} className={selectNormal}>
                                            <option value="">Select ID Type</option>
                                            {idTypes.map(t => <option key={t.id} value={t.id.toString()}>{t.name || t.code}</option>)}
                                        </select>
                                    </Field>
                                    <div className="col-span-2">
                                        <Field label="Thai ID Card No." required={!form.passportNumber.trim()} error={getError('idCard')}>
                                            <input type="text" value={form.idCard} onChange={e => update('idCard', e.target.value)} onBlur={() => touch('idCard')} placeholder="x-xxxx-xxxxx-xx-x" className={inputCls('idCard')} />
                                        </Field>
                                    </div>
                                    <Field label="Passport No." required={!form.idCard.trim()}>
                                        <input type="text" value={form.passportNumber} onChange={e => update('passportNumber', e.target.value)} placeholder="Passport No." className={inputNormal} />
                                    </Field>
                                    <Field label="Passport Expiry">
                                        <input type="date" value={form.passportExpiry} onChange={e => update('passportExpiry', e.target.value)} className={inputNormal} />
                                    </Field>
                                    <p className="col-span-2 -mt-2 text-xs text-slate-400">Give the Thai ID card number, the passport number, or both.</p>
                                </div>
                            </SectionCard>

                            {/* ─── Section 2: Contact ─── */}
                            <SectionCard
                                icon={<Phone className="h-4 w-4" />}
                                iconBg="#f0fdf4"
                                iconColor="#16a34a"
                                title="Contact"
                                description="Contact details and address"
                            >
                                <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                                    <Field label="Phone" required error={getError('phone')}>
                                        <input type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} onBlur={() => touch('phone')} placeholder="0xx-xxx-xxxx" className={inputCls('phone')} />
                                    </Field>
                                    <Field label="Email" required error={getError('email')}>
                                        <input type="email" value={form.email} onChange={e => update('email', e.target.value)} onBlur={() => touch('email')} placeholder="name@company.com" className={inputCls('email')} />
                                    </Field>
                                    <div className="col-span-2">
                                        <Field label="Address (Thai)">
                                            <textarea
                                                value={form.address}
                                                onChange={e => update('address', e.target.value)}
                                                placeholder="ที่อยู่ (ภาษาไทย)"
                                                rows={3}
                                                className={`${inputNormal} resize-none`}
                                            />
                                        </Field>
                                    </div>
                                    <div className="col-span-2">
                                        <Field label="Address (English)">
                                            <textarea
                                                value={form.addressEn}
                                                onChange={e => update('addressEn', e.target.value)}
                                                placeholder="Address in English"
                                                rows={3}
                                                className={`${inputNormal} resize-none`}
                                            />
                                        </Field>
                                    </div>
                                </div>
                            </SectionCard>

                            {/* ─── Section 3: Employment ─── */}
                            <SectionCard
                                icon={<Briefcase className="h-4 w-4" />}
                                iconBg="#fef3c7"
                                iconColor="#d97706"
                                title="Employment"
                                description="Job position and department assignment"
                            >
                                <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                                    <Field label="Employee ID" required error={getError('empId')}>
                                        <input type="text" value={form.empId} onChange={e => update('empId', e.target.value)} onBlur={() => touch('empId')} placeholder="e.g. EMP-0001" className={inputCls('empId')} />
                                    </Field>
                                    <Field label="Start Date" required error={getError('startDate')}>
                                        <input type="date" value={form.startDate} onChange={e => update('startDate', e.target.value)} onBlur={() => touch('startDate')} className={inputCls('startDate')} />
                                    </Field>
                                    {/* Position is shown by its Position Display; the Position ID stays searchable */}
                                    <Field label="Position" required error={getError('position')}>
                                        <OptionCombobox
                                            value={form.position ? Number(form.position) : null}
                                            options={positionComboOptions}
                                            placeholder="Select Position"
                                            isLoading={mappingsLoading}
                                            substringSearch
                                            onChange={id => { handlePositionChange(id); touch('position') }}
                                        />
                                    </Field>
                                    <Field label="Position Display">
                                        <input
                                            value={positionDisplay}
                                            readOnly
                                            tabIndex={-1}
                                            placeholder="Set by the Position"
                                            className="w-full text-sm px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 placeholder:text-slate-400 outline-none cursor-default"
                                        />
                                    </Field>
                                    {mappingFieldSelect('unit')}
                                    {mappingFieldSelect('division')}
                                    {mappingFieldSelect('department')}
                                    {mappingFieldSelect('jobTitle')}
                                    {(positionUnresolved || selectedMapping) && (
                                        <div className="col-span-2">
                                            {positionUnresolved ? (
                                                <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                                                    {unresolvedPositionNote(matchCount, false)}
                                                </p>
                                            ) : (
                                                <PositionMappingAmoDetails option={selectedMapping} />
                                            )}
                                        </div>
                                    )}
                                    <Field label="Job Grade">
                                        <select value={form.jobGrade} onChange={e => update('jobGrade', e.target.value)} className={selectNormal}>
                                            <option value="">Select Job Grade</option>
                                            {jobGrades.map(g => <option key={g.id} value={g.id.toString()}>{jobGradeLabel(g)}</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Career Track">
                                        <select value={form.careerTrack} onChange={e => update('careerTrack', e.target.value)} className={selectNormal}>
                                            <option value="">Select Career Track</option>
                                            {careerTracks.map(c => <option key={c.id} value={c.id.toString()}>{c.name || c.code}</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Employment Status">
                                        <select value={form.employmentStatus} onChange={e => update('employmentStatus', e.target.value)} className={selectNormal}>
                                            <option value="">Select Employment Status</option>
                                            {employmentStatuses.map(s => <option key={s.id} value={s.id.toString()}>{s.name || s.code}</option>)}
                                        </select>
                                    </Field>
                                    <Field label="Staff Type">
                                        <select value={form.staffType} onChange={e => update('staffType', e.target.value)} className={selectNormal}>
                                            <option value="">Select Staff Type</option>
                                            {staffTypesList.map(s => (
                                                <option key={s.id} value={s.id.toString()}>{s.code || s.name}</option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Station">
                                        <select value={form.station} onChange={e => update('station', e.target.value)} className={selectNormal}>
                                            <option value="">Select Station</option>
                                            {stations.map(s => (
                                                <option key={s.id} value={s.id.toString()}>{s.name ? `${s.code} - ${s.name}` : s.code}</option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Job Note">
                                        <input type="text" value={form.jobTitle} onChange={e => update('jobTitle', e.target.value)} placeholder="e.g. Senior Aircraft Mechanic" className={inputNormal} />
                                    </Field>
                                </div>
                            </SectionCard>

                            {/* ─── Section 4: Education ─── */}
                            <SectionCard
                                icon={<GraduationCap className="h-4 w-4" />}
                                iconBg="#eff6ff"
                                iconColor="#2563eb"
                                title={`Education${educations.length > 0 ? ` (${educations.length})` : ''}`}
                                description="Academic qualifications and certifications"
                                defaultOpen={false}
                            >
                                <div className="space-y-4">
                                    {educations.map((edu, i) => (
                                        <div key={i} className="relative border border-slate-200 rounded-xl p-5 bg-slate-50/50">
                                            <button
                                                type="button"
                                                onClick={() => setEducations(prev => prev.filter((_, idx) => idx !== i))}
                                                className="absolute top-3 right-3 w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer transition-colors border-none bg-transparent"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                            <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                                                <Field label="Degree" required>
                                                    <input
                                                        type="text"
                                                        value={edu.degree}
                                                        onChange={e => setEducations(prev => prev.map((item, idx) => idx === i ? { ...item, degree: e.target.value } : item))}
                                                        placeholder="e.g. Bachelor of Engineering"
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Institution" required>
                                                    <input
                                                        type="text"
                                                        value={edu.institution}
                                                        onChange={e => setEducations(prev => prev.map((item, idx) => idx === i ? { ...item, institution: e.target.value } : item))}
                                                        placeholder="e.g. Kasetsart University"
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Field of Study">
                                                    <input
                                                        type="text"
                                                        value={edu.field}
                                                        onChange={e => setEducations(prev => prev.map((item, idx) => idx === i ? { ...item, field: e.target.value } : item))}
                                                        placeholder="e.g. Aeronautical Engineering"
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Year (Start – End)" required>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            aria-label="Start year"
                                                            value={edu.startYear}
                                                            onChange={e => setEducations(prev => prev.map((item, idx) => idx === i ? { ...item, startYear: e.target.value.replace(/\D/g, '').slice(0, 4) } : item))}
                                                            placeholder="e.g. 2016"
                                                            className={inputNormal}
                                                        />
                                                        <span className="shrink-0 text-slate-400">–</span>
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            aria-label="End year"
                                                            value={edu.endYear}
                                                            onChange={e => setEducations(prev => prev.map((item, idx) => idx === i ? { ...item, endYear: e.target.value.replace(/\D/g, '').slice(0, 4) } : item))}
                                                            placeholder="e.g. 2020"
                                                            className={inputNormal}
                                                        />
                                                    </div>
                                                </Field>
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setEducations(prev => [...prev, { degree: '', institution: '', field: '', startYear: '', endYear: '' }])}
                                        className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-slate-200 rounded-xl text-sm font-semibold text-slate-400 hover:border-blue-300 hover:text-blue-500 hover:bg-blue-50/30 cursor-pointer transition-all bg-transparent"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Add Education
                                    </button>
                                </div>
                            </SectionCard>

                            {/* ─── Section 5: Work Experience ─── */}
                            <SectionCard
                                icon={<Briefcase className="h-4 w-4" />}
                                iconBg="#fef3c7"
                                iconColor="#d97706"
                                title={`Work Experience${experiences.length > 0 ? ` (${experiences.length})` : ''}`}
                                description="Previous employment and work history"
                                defaultOpen={false}
                            >
                                <div className="space-y-4">
                                    {experiences.map((exp, i) => (
                                        <div key={i} className="relative border border-slate-200 rounded-xl p-5 bg-slate-50/50">
                                            <button
                                                type="button"
                                                onClick={() => setExperiences(prev => prev.filter((_, idx) => idx !== i))}
                                                className="absolute top-3 right-3 w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer transition-colors border-none bg-transparent"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                            <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                                                <Field label="Job Title Note" required>
                                                    <input
                                                        type="text"
                                                        value={exp.title}
                                                        onChange={e => setExperiences(prev => prev.map((item, idx) => idx === i ? { ...item, title: e.target.value } : item))}
                                                        placeholder="e.g. Aircraft Mechanic"
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Company" required>
                                                    <input
                                                        type="text"
                                                        value={exp.company}
                                                        onChange={e => setExperiences(prev => prev.map((item, idx) => idx === i ? { ...item, company: e.target.value } : item))}
                                                        placeholder="e.g. Thai Airways"
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Period From" required>
                                                    <input
                                                        type="date"
                                                        value={exp.periodFrom}
                                                        onChange={e => setExperiences(prev => prev.map((item, idx) => idx === i ? { ...item, periodFrom: e.target.value } : item))}
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <Field label="Period To">
                                                    <input
                                                        type="date"
                                                        value={exp.periodTo}
                                                        onChange={e => setExperiences(prev => prev.map((item, idx) => idx === i ? { ...item, periodTo: e.target.value } : item))}
                                                        className={inputNormal}
                                                    />
                                                </Field>
                                                <div className="col-span-2">
                                                    <Field label="Description">
                                                        <textarea
                                                            value={exp.description}
                                                            onChange={e => setExperiences(prev => prev.map((item, idx) => idx === i ? { ...item, description: e.target.value } : item))}
                                                            placeholder="Job responsibilities and achievements"
                                                            rows={2}
                                                            className={`${inputNormal} resize-none`}
                                                        />
                                                    </Field>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setExperiences(prev => [...prev, { title: '', company: '', periodFrom: '', periodTo: '', description: '' }])}
                                        className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-slate-200 rounded-xl text-sm font-semibold text-slate-400 hover:border-amber-300 hover:text-amber-600 hover:bg-amber-50/30 cursor-pointer transition-all bg-transparent"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Add Work Experience
                                    </button>
                                </div>
                            </SectionCard>

                            {/* ─── Section 6: Documents ─── */}
                            <SectionCard
                                icon={<FileText className="h-4 w-4" />}
                                iconBg="#fce7f3"
                                iconColor="#db2777"
                                title={`Documents${documents.filter(d => d.filePath).length > 0 ? ` (${documents.filter(d => d.filePath).length}/${documents.length})` : ''}`}
                                description="Upload required documents and certificates"
                                defaultOpen={false}
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    {documents.map((doc) => (
                                        <div
                                            key={doc.key}
                                            className={`relative border rounded-xl p-4 transition-all duration-200 ${doc.filePath
                                                    ? 'border-green-200 bg-green-50/40'
                                                    : 'border-slate-200 bg-slate-50/50 hover:border-blue-200 hover:bg-blue-50/20'
                                                }`}
                                        >
                                            <input
                                                ref={(el) => { docInputRefs.current[doc.key] = el }}
                                                type="file"
                                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                                className="hidden"
                                                onChange={(e) => handleDocUpload(doc.key, e)}
                                            />
                                            <div className="flex items-start gap-3">
                                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${doc.filePath ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-400'
                                                    }`}>
                                                    {doc.uploading ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : doc.filePath ? (
                                                        <CheckCircle2 className="h-4 w-4" />
                                                    ) : (
                                                        <FileText className="h-4 w-4" />
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-xs font-semibold text-slate-700 leading-tight">{doc.label}</p>
                                                    {doc.subtitle && (
                                                        <p className="text-[10px] text-amber-500 font-medium mt-0.5">{doc.subtitle}</p>
                                                    )}
                                                    {doc.fileName ? (
                                                        <p className="text-[10px] text-slate-400 mt-1 truncate" title={doc.fileName}>{doc.fileName}</p>
                                                    ) : (
                                                        <p className="text-[10px] text-slate-300 mt-1">No file uploaded</p>
                                                    )}
                                                </div>
                                                {doc.filePath ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveDoc(doc.key)}
                                                        className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer transition-colors border-none bg-transparent shrink-0"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                ) : !doc.uploading ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => docInputRefs.current[doc.key]?.click()}
                                                        className="px-2.5 py-1 text-[10px] font-semibold text-blue-500 bg-blue-50 border border-blue-200 rounded-md cursor-pointer hover:bg-blue-100 transition-colors shrink-0"
                                                    >
                                                        <Upload className="h-3 w-3 inline mr-1" />
                                                        Upload
                                                    </button>
                                                ) : null}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </SectionCard>

                            {/* ─── Section 7: AMEL License ─── */}
                            <SectionCard
                                icon={<Award className="h-4 w-4" />}
                                iconBg="#fef3c7"
                                iconColor="#d97706"
                                title="AMEL License"
                                description="Aircraft Maintenance Engineer License details"
                                defaultOpen={false}
                            >
                                <div className="space-y-4">
                                    {/* Row 1: License Number + Category */}
                                    <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                                        <Field label="License Number">
                                            <input
                                                type="text"
                                                value={amelLicense.licenseNumber}
                                                onChange={e => setAmelLicense(prev => ({ ...prev, licenseNumber: e.target.value }))}
                                                placeholder="e.g. AMEL-TH-XXXX"
                                                className={inputNormal}
                                            />
                                        </Field>
                                        <Field label="Category">
                                            <select
                                                value={amelLicense.selectedCategories[0] || ''}
                                                onChange={e => setAmelLicense(prev => ({ ...prev, selectedCategories: e.target.value ? [e.target.value] : [] }))}
                                                className={selectNormal}
                                            >
                                                <option value="">Select Category</option>
                                                {amelCategories.map(cat => (
                                                    <option key={cat.id} value={cat.code}>
                                                        {formatAmelCategoryLabel(cat)}
                                                    </option>
                                                ))}
                                            </select>
                                        </Field>
                                    </div>

                                    {/* Row 2: Issued Date + Expiry Date */}
                                    <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                                        <Field label="Issued Date">
                                            <input
                                                type="date"
                                                value={amelLicense.issuedDate}
                                                onChange={e => setAmelLicense(prev => ({ ...prev, issuedDate: e.target.value }))}
                                                className={inputNormal}
                                            />
                                        </Field>
                                        <Field label="Expiry Date">
                                            <input
                                                type="date"
                                                value={amelLicense.expiryDate}
                                                onChange={e => setAmelLicense(prev => ({ ...prev, expiryDate: e.target.value }))}
                                                className={inputNormal}
                                            />
                                        </Field>
                                    </div>

                                    {/* Row 3: AMEL Endorsement */}
                                    <AmelEndorsementField
                                        value={amelLicense}
                                        onChange={v => {
                                            setAmelLicense(prev => ({ ...prev, ...v }))
                                            setAmelEndorsementError(null)
                                        }}
                                        error={amelEndorsementError}
                                    />

                                    {/* Row 4: Attachments */}
                                    <Field label="Attachments">
                                        <input
                                            ref={amelAttachmentRef}
                                            type="file"
                                            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                            className="hidden"
                                            onChange={async (e) => {
                                                const file = e.target.files?.[0]
                                                if (!file) return
                                                setAmelLicense(prev => ({ ...prev, attachmentFile: file, attachmentFileName: file.name, attachmentUploading: true }))
                                                const reader = new FileReader()
                                                reader.onload = () => {
                                                    const base64 = (reader.result as string).split(',')[1]
                                                    const ext = file.name.split('.').pop() || 'pdf'
                                                    const fname = file.name.replace(/\.[^/.]+$/, '')
                                                    uploadMutation.mutate(
                                                        { FileBase64: base64, FileType: 'amel_license', ExtensionFile: ext, FileName: fname },
                                                        {
                                                            onSuccess: (res) => {
                                                                setAmelLicense(prev => ({ ...prev, attachmentFilePath: res.responseData?.[0]?.filePath || '', attachmentUploading: false }))
                                                                toast.success('AMEL attachment uploaded')
                                                            },
                                                            onError: (err) => {
                                                                setAmelLicense(prev => ({ ...prev, attachmentFile: null, attachmentFileName: '', attachmentUploading: false }))
                                                                toast.error(err.message || 'Upload failed')
                                                            },
                                                        }
                                                    )
                                                }
                                                reader.readAsDataURL(file)
                                                if (amelAttachmentRef.current) amelAttachmentRef.current.value = ''
                                            }}
                                        />
                                        <div className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg border transition-all ${amelLicense.attachmentFilePath
                                                ? 'border-green-200 bg-green-50/40'
                                                : 'border-slate-200 bg-white'
                                            }`}>
                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${amelLicense.attachmentFilePath ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-400'
                                                }`}>
                                                {amelLicense.attachmentUploading ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : amelLicense.attachmentFilePath ? (
                                                    <CheckCircle2 className="h-4 w-4" />
                                                ) : (
                                                    <FileText className="h-4 w-4" />
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                {amelLicense.attachmentFileName ? (
                                                    <p className="text-xs text-slate-600 truncate">{amelLicense.attachmentFileName}</p>
                                                ) : (
                                                    <p className="text-xs text-slate-300">No file attached</p>
                                                )}
                                            </div>
                                            {amelLicense.attachmentFilePath ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setAmelLicense(prev => ({ ...prev, attachmentFile: null, attachmentFilePath: '', attachmentFileName: '' }))}
                                                    className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 cursor-pointer transition-colors border-none bg-transparent shrink-0"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            ) : !amelLicense.attachmentUploading ? (
                                                <button
                                                    type="button"
                                                    onClick={() => amelAttachmentRef.current?.click()}
                                                    className="px-2.5 py-1 text-[10px] font-semibold text-blue-500 bg-blue-50 border border-blue-200 rounded-md cursor-pointer hover:bg-blue-100 transition-colors shrink-0"
                                                >
                                                    <Upload className="h-3 w-3 inline mr-1" />
                                                    Upload
                                                </button>
                                            ) : null}
                                        </div>
                                    </Field>
                                </div>
                            </SectionCard>

                            {/* ─── Section 8: Aircraft License ─── */}
                            <div className="bg-white border border-[#e8ecf1] rounded-[14px] py-6 px-7">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: '#f0fdf4', color: '#16a34a' }}>
                                            <Shield className="h-4 w-4" />
                                        </div>
                                        <span className="text-base font-bold text-slate-800">
                                            Aircraft License
                                            {selectedLicenseIds.length > 0 && (
                                                <span className="text-slate-400 font-medium ml-1.5">({selectedLicenseIds.length})</span>
                                            )}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTempLicenseIds([...selectedLicenseIds])
                                            setLicenseSearch('')
                                            setShowLicenseModal(true)
                                        }}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all border-none bg-transparent"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </button>
                                </div>

                                {/* Selected license chips */}
                                {selectedLicenseIds.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                        {groupCombinationDisplayLabels(selectedLicenseIds, combinations).map(label => (
                                            <span
                                                key={label}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-lg text-xs font-medium"
                                            >
                                                <Plane className="h-3 w-3" />
                                                {label}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400">No aircraft licenses selected. Click the edit button to add.</p>
                                )}
                            </div>
                        </div>
                        <div className="col-span-4">
                            <div className="bg-white border border-[#e8ecf1] rounded-[14px] py-6 px-7 sticky top-8">
                                <div className="flex items-center gap-2.5 text-base font-bold text-slate-800 mb-5 pb-3.5 border-b border-slate-100">
                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-slate-100 text-slate-500">
                                        <UserPlus className="h-4 w-4" />
                                    </div>
                                    Preview
                                </div>

                                {/* Avatar Preview */}
                                <div className="flex flex-col items-center mb-5">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={handleImageUpload}
                                    />
                                    <div className="relative group mb-3">
                                        <div
                                            className="w-40 h-40 rounded-2xl bg-linear-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-xl font-bold overflow-hidden cursor-pointer relative"
                                            onClick={() => !isUploading && fileInputRef.current?.click()}
                                        >
                                            {profileImage ? (
                                                <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
                                            ) : form.nameEn ? (
                                                form.nameEn.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase()
                                            ) : (
                                                <User className="h-8 w-8 text-white/60" />
                                            )}
                                            {/* Uploading overlay */}
                                            {isUploading && (
                                                <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-2xl">
                                                    <Loader2 className="h-6 w-6 text-white animate-spin" />
                                                </div>
                                            )}
                                            {/* Hover overlay */}
                                            {!isUploading && (
                                                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 rounded-2xl">
                                                    <Camera className="h-5 w-5 text-white" />
                                                </div>
                                            )}
                                        </div>
                                        {profileImage && !isUploading && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); handleRemovePhoto() }}
                                                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center border-2 border-white cursor-pointer hover:bg-red-600 transition-colors"
                                            >
                                                <Trash2 className="h-2.5 w-2.5" />
                                            </button>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => !isUploading && fileInputRef.current?.click()}
                                        className="text-[11px] font-semibold text-blue-500 hover:text-blue-700 cursor-pointer bg-transparent border-none mb-2 transition-colors"
                                    >
                                        {isUploading ? 'Uploading...' : profileImage ? 'Change Photo' : 'Upload Photo'}
                                    </button>
                                    <span className="text-sm font-bold text-slate-800">
                                        {form.name || 'ชื่อ-นามสกุล'}
                                    </span>
                                    <span className="text-xs text-slate-400">
                                        {form.nameEn || 'Full Name'}
                                    </span>
                                </div>

                                {/* Info Preview */}
                                <div className="space-y-3">
                                    {[
                                        { label: 'Employee ID', value: form.empId },
                                        { label: 'Department', value: fieldLabel('department') },
                                        { label: 'Position', value: positionDisplay },
                                        { label: 'Phone', value: form.phone },
                                        { label: 'Email', value: form.email },
                                    ].map(item => (
                                        <div key={item.label} className="flex justify-between items-center py-1.5">
                                            <span className="text-xs font-medium text-slate-400">{item.label}</span>
                                            <span className={`text-xs font-medium ${item.value ? 'text-slate-700' : 'text-slate-300'}`}>
                                                {item.value || '—'}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Completion Progress */}
                                <div className="mt-5 pt-4 border-t border-slate-100">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-semibold text-slate-500">Completion</span>
                                        <span className="text-xs font-bold text-slate-700">{filled}/{total} fields</span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${pct === 100 ? 'bg-green-500' : pct > 50 ? 'bg-blue-500' : 'bg-amber-400'}`}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                    {!isComplete && (
                                        <p role="status" className="text-[10px] text-amber-500 mt-2 font-medium">
                                            ⚠ Missing: {missing.join(', ')}. Complete these to enable Save Register.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ─── Aircraft License Selection Modal ─── */}
            {showLicenseModal && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
                        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
                        onClick={() => setShowLicenseModal(false)}
                    />
                    {/* Modal panel */}
                    <div
                        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col"
                        style={{ maxHeight: '80vh', zIndex: 1 }}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-7 py-5 border-b border-slate-100 shrink-0">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-green-50 text-green-600">
                                    <Shield className="h-4 w-4" />
                                </div>
                                <span className="text-base font-bold text-slate-800">Aircraft License</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowLicenseModal(false)}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all border-none bg-transparent"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Body — scrollable */}
                        <div className="px-7 py-5 flex-1 overflow-y-auto min-h-0">
                            <div className="space-y-3">
                                {/* Search */}
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={licenseSearch}
                                        onChange={e => setLicenseSearch(e.target.value)}
                                        placeholder="Search combination..."
                                        className="w-full px-3.5 py-2.5 pl-9 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none transition-all duration-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 focus:bg-white placeholder:text-slate-400"
                                    />
                                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                </div>

                                {/* Selected count */}
                                {tempLicenseIds.length > 0 && (
                                    <p className="text-xs font-medium text-slate-500">
                                        Selected {tempLicenseIds.length} combination{tempLicenseIds.length !== 1 ? 's' : ''}
                                    </p>
                                )}

                                {/* Grouped checkbox list */}
                                <div className="border border-slate-200 rounded-xl overflow-hidden">
                                    {Object.keys(groupedCombinations).length === 0 ? (
                                        <div className="px-4 py-6 text-center text-xs text-slate-400">
                                            {licenseSearch ? 'No combinations found' : 'Loading combinations...'}
                                        </div>
                                    ) : (
                                        Object.entries(groupedCombinations).map(([familyCode, combos]) => (
                                            <div key={familyCode}>
                                                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 sticky top-0">
                                                    <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">{familyCode}</span>
                                                </div>
                                                {combos.map(combo => {
                                                    const isSelected = tempLicenseIds.includes(combo.id)
                                                    return (
                                                        <label
                                                            key={combo.id}
                                                            className={`flex items-center gap-3 px-4 py-2.5 border-b border-slate-50 cursor-pointer transition-colors select-none ${isSelected ? 'bg-green-50/60' : 'hover:bg-slate-50'
                                                                }`}
                                                        >
                                                            <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? 'border-slate-700 bg-slate-700' : 'border-slate-300 bg-white'
                                                                }`}>
                                                                {isSelected && (
                                                                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                                    </svg>
                                                                )}
                                                            </div>
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={(e) => {
                                                                    if (e.target.checked) {
                                                                        setTempLicenseIds(prev => [...prev, combo.id])
                                                                    } else {
                                                                        setTempLicenseIds(prev => prev.filter(id => id !== combo.id))
                                                                    }
                                                                }}
                                                                className="sr-only"
                                                            />
                                                            <span className="text-sm font-medium text-slate-700">{combo.displayLabel}</span>
                                                        </label>
                                                    )
                                                })}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer — always at bottom */}
                        <div className="flex items-center justify-end gap-3 px-7 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0 rounded-b-2xl">
                            <button
                                type="button"
                                onClick={() => setShowLicenseModal(false)}
                                className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer transition-all duration-200 hover:bg-slate-50 hover:border-slate-300"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedLicenseIds([...tempLicenseIds])
                                    setShowLicenseModal(false)
                                }}
                                className="px-5 py-2.5 text-sm font-semibold text-white bg-green-600 border border-green-600 rounded-lg cursor-pointer transition-all duration-200 hover:bg-green-700 hover:border-green-700 hover:shadow-md"
                            >
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}