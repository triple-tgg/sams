'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { X, Briefcase } from 'lucide-react'
import { StaffData } from '../types'
import { careerTrackApi, employmentStatusApi, jobGradeApi, jobGradeLabel } from '@/lib/api/master/code-name-master'
import { useCodeNameMasterList } from '@/lib/api/master/code-name-master.hooks'
import OptionCombobox from '@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox'
import { PositionMappingAmoDetails } from '../../components/PositionMappingDetails'
import {
    POSITION_MAPPING_FIELD_LABELS,
    selectionFromPositionMapping,
    type PositionMappingField,
} from '@/lib/api/master/position-mapping-fields'
import { selectionOrgIds, unresolvedPositionNote, usePositionMappingSelection } from '../../components/usePositionMappingSelection'
import { useStaffsTypesAll } from '@/lib/api/hooks/useStaffsTypes'
import { useStations } from '@/lib/api/hooks/useStations'

export interface EmploymentFormData {
    empId: string
    mappingId: number | null
    jobGrade: string
    careerTrack: string
    employmentStatus: string
    startDate: string
    endWorkingDate: string
    jobNote: string
    staffType: string
    station: string
    /** The staff member's own organisation (sent as underCLevelId, staffDivisionId, staffDepartmentId, staffJobTitleId). */
    unitId: number | null
    divisionId: number | null
    departmentId: number | null
    jobTitleId: number | null
    /** Position and Position Level of the matched Position ID; null when none matches. */
    positionId: number | null
    positionLevelId: number | null
}

interface EditEmploymentModalProps {
    isOpen: boolean
    onClose: () => void
    staff: StaffData
    onSave: (data: EmploymentFormData) => void
}

function FormField({ label, name, value, onChange, type = 'text', placeholder }: {
    label: string
    name: string
    value: string
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    type?: string
    placeholder?: string
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={name} className="text-xs font-semibold text-slate-500 tracking-wide">
                {label}
            </label>
            <input
                id={name}
                name={name}
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none transition-all duration-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 focus:bg-white placeholder:text-slate-300"
            />
        </div>
    )
}

function FormSelect({ label, name, value, onChange, options, disabled }: {
    label: string
    name: string
    value: string
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void
    options: { value: string; label: string }[]
    disabled?: boolean
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <label htmlFor={name} className="text-xs font-semibold text-slate-500 tracking-wide">
                {label}
            </label>
            <select
                id={name}
                name={name}
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none transition-all duration-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 focus:bg-white appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {options.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
            </select>
        </div>
    )
}

/** Grid spans for the 4-column form (2 columns below lg, 1 below sm). */
const WIDE = 'col-span-2 max-sm:col-span-1'
const FULL = 'col-span-4 max-lg:col-span-2 max-sm:col-span-1'

export function EditEmploymentModal({ isOpen, onClose, staff, onSave }: EditEmploymentModalProps) {
    const { data: jobGradeData } = useCodeNameMasterList(jobGradeApi)
    const { data: careerTrackData } = useCodeNameMasterList(careerTrackApi)
    const { data: employmentStatusData } = useCodeNameMasterList(employmentStatusApi)
    const { staffTypes: staffTypesList } = useStaffsTypesAll()
    const { data: stationsData } = useStations()

    const stations = useMemo(() => {
        return (stationsData?.responseData || []).filter(s => !s.isdelete)
    }, [stationsData])

    const [form, setForm] = useState<EmploymentFormData>({
        empId: '',
        mappingId: null,
        jobGrade: '',
        careerTrack: '',
        employmentStatus: '',
        startDate: '',
        endWorkingDate: '',
        jobNote: '',
        staffType: '',
        station: '',
        unitId: null,
        divisionId: null,
        departmentId: null,
        jobTitleId: null,
        positionId: null,
        positionLevelId: null,
    })

    // Bumped each time the form is (re)initialised, so the organisation fields follow it
    const [formVersion, setFormVersion] = useState(0)

    // Initialize form when modal opens
    useEffect(() => {
        if (!isOpen) return
        setFormVersion(v => v + 1)
        const matchedStaffType = staffTypesList.find(
            st => (staff.staffTypeId && st.id === staff.staffTypeId) ||
                  (staff.staffType && (st.code?.toLowerCase() === staff.staffType.toLowerCase() || st.name?.toLowerCase() === staff.staffType.toLowerCase()))
        )
        setForm({
            empId: staff.empId,
            mappingId: staff.mappingId ?? null,
            jobGrade: staff.jobGradeId ? staff.jobGradeId.toString() : '',
            careerTrack: staff.careerTrackId ? staff.careerTrackId.toString() : '',
            employmentStatus: staff.employmentStatusId ? staff.employmentStatusId.toString() : '',
            startDate: staff.startDate ?? '',
            endWorkingDate: staff.endDate ?? '',
            jobNote: staff.jobNote ?? '',
            staffType: matchedStaffType ? matchedStaffType.id.toString() : (staff.staffTypeId ? staff.staffTypeId.toString() : (staff.staffType ?? '')),
            station: staff.stationId ? staff.stationId.toString() : '',
            unitId: staff.orgUnitId ?? null,
            divisionId: staff.orgDivisionId ?? null,
            departmentId: staff.orgDepartmentId ?? null,
            jobTitleId: staff.orgJobTitleId ?? null,
            positionId: staff.orgPositionId ?? null,
            positionLevelId: staff.orgPositionLevelId ?? null,
        })
    }, [isOpen, staff, staffTypesList])

    // Unit, Division, Department, Job Title and Position Display: picked one by one to find the
    // Position ID, or filled in from the Position chosen. Saved as the staff record's own ids.
    const {
        mappingOptions, mappingsLoading, selection, setSelection, selectedMapping, positionUnresolved, matchCount,
        fieldOptions, fieldLoading, positionComboOptions, positionDisplay, handlePositionChange, handleFieldChange,
    } = usePositionMappingSelection(form.mappingId, mappingId => setForm(prev => ({ ...prev, mappingId })))
    // Version of the form the selection was filled for; refilled whenever the form is reset, never on a
    // background refetch of the mappings (that would undo what the user picked)
    const selectionVersion = useRef(-1)

    useEffect(() => {
        if (!isOpen || mappingsLoading || selectionVersion.current === formVersion) return
        selectionVersion.current = formVersion
        const fromMapping = selectionFromPositionMapping(mappingOptions.find(o => o.id === staff.mappingId))
        // The staff member's own Unit, Division, Department and Job Title win once any of them is stored
        const hasOwnOrg = !!(staff.orgUnitId || staff.orgDivisionId || staff.orgDepartmentId || staff.orgJobTitleId)
        const idText = (id?: number | null) => (id ? String(id) : '')
        setSelection(hasOwnOrg
            ? { ...fromMapping, unit: idText(staff.orgUnitId), division: idText(staff.orgDivisionId), department: idText(staff.orgDepartmentId), jobTitle: idText(staff.orgJobTitleId) }
            : fromMapping)
    }, [isOpen, formVersion, mappingsLoading, mappingOptions, staff.mappingId, staff.orgUnitId, staff.orgDivisionId, staff.orgDepartmentId, staff.orgJobTitleId])

    const mappingFieldSelect = (field: PositionMappingField) => (
        <FormSelect
            label={POSITION_MAPPING_FIELD_LABELS[field]}
            name={`mapping-${field}`}
            value={selection[field]}
            onChange={e => handleFieldChange(field, e.target.value)}
            options={fieldOptions[field]}
            disabled={fieldLoading[field]}
        />
    )

    const jobGradeOptions = useMemo(() => [
        { value: '', label: '-- Select Job Grade --' },
        ...(jobGradeData?.responseData ?? []).filter(g => !g.isdelete).map(g => ({ value: g.id.toString(), label: jobGradeLabel(g) })),
    ], [jobGradeData])

    const careerTrackOptions = useMemo(() => [
        { value: '', label: '-- Select Career Track --' },
        ...(careerTrackData?.responseData ?? []).filter(c => !c.isdelete).map(c => ({ value: c.id.toString(), label: c.name || c.code })),
    ], [careerTrackData])

    const employmentStatusOptions = useMemo(() => [
        { value: '', label: '-- Select Employment Status --' },
        ...(employmentStatusData?.responseData ?? []).filter(s => !s.isdelete).map(s => ({ value: s.id.toString(), label: s.name || s.code })),
    ], [employmentStatusData])

    const staffTypeOptions = useMemo(() => [
        { value: '', label: '-- Select Staff Type --' },
        ...staffTypesList.map(st => ({
            value: st.id.toString(),
            label: st.code || st.name || `Type ${st.id}`,
        })),
    ], [staffTypesList])

    const stationOptions = useMemo(() => [
        { value: '', label: '-- Select Station --' },
        ...stations.map(s => ({
            value: s.id.toString(),
            label: s.name ? `${s.code} - ${s.name}` : s.code,
        })),
    ], [stations])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target
        setForm(prev => ({ ...prev, [name]: value }))
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        onSave({
            ...form,
            ...selectionOrgIds(selection),
            positionId: selectedMapping?.mapping.staffDepartmentPositionId ?? null,
            positionLevelId: selectedMapping?.mapping.staffDepartmentPositionLevelId ?? null,
        })
        onClose()
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative bg-white rounded-2xl shadow-2xl w-[90%] md:max-w-[996px] max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="flex items-center justify-between px-7 py-5 border-b border-slate-100 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-amber-50 text-amber-600">
                            <Briefcase className="h-4 w-4" />
                        </div>
                        <span className="text-base font-bold text-slate-800">Edit Employment</span>
                    </div>
                    <button
                        onClick={onClose}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all duration-200 border-none bg-transparent"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
                    <div className="px-7 py-6 overflow-y-auto grid grid-cols-4 gap-x-5 gap-y-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
                        {/* Row 1: who and where */}
                        <FormField
                            label="Employee ID"
                            name="empId"
                            value={form.empId}
                            onChange={handleChange}
                            placeholder="EMP-XXXX"
                        />
                        <FormSelect
                            label="Staff Type"
                            name="staffType"
                            value={form.staffType}
                            onChange={handleChange}
                            options={staffTypeOptions}
                        />
                        <FormSelect
                            label="Employment Status"
                            name="employmentStatus"
                            value={form.employmentStatus}
                            onChange={handleChange}
                            options={employmentStatusOptions}
                        />
                        <FormSelect
                            label="Station"
                            name="station"
                            value={form.station}
                            onChange={handleChange}
                            options={stationOptions}
                        />

                        {/* Row 2: Position (Department Mapping, shown by its Position Display) */}
                        <div className={`${WIDE} flex flex-col gap-1.5`}>
                            <label htmlFor="mappingId" className="text-xs font-semibold text-slate-500 tracking-wide">Position</label>
                            <OptionCombobox
                                id="mappingId"
                                value={form.mappingId}
                                options={positionComboOptions}
                                placeholder="-- Select Position --"
                                isLoading={mappingsLoading}
                                substringSearch
                                onChange={handlePositionChange}
                            />
                        </div>
                        <div className={`${WIDE} flex flex-col gap-1.5`}>
                            <label htmlFor="positionDisplay" className="text-xs font-semibold text-slate-500 tracking-wide">Position Display</label>
                            <input
                                id="positionDisplay"
                                value={positionDisplay}
                                readOnly
                                tabIndex={-1}
                                placeholder="Set by the Position"
                                className="w-full px-3.5 py-2.5 text-sm text-slate-600 bg-slate-100 border border-slate-200 rounded-lg outline-none cursor-default placeholder:text-slate-400"
                            />
                        </div>

                        {/* Row 3: organisation */}
                        {(['unit', 'division', 'department', 'jobTitle'] as const).map(field => (
                            <div key={field}>{mappingFieldSelect(field)}</div>
                        ))}

                        {/* Row 4: what the matched Position ID sets */}
                        <div className={FULL}>
                            {positionUnresolved ? (
                                <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                                    {unresolvedPositionNote(matchCount, true)}
                                </p>
                            ) : (
                                <PositionMappingAmoDetails option={selectedMapping} />
                            )}
                        </div>

                        {/* Row 5: grade and dates */}
                        <FormSelect
                            label="Job Grade"
                            name="jobGrade"
                            value={form.jobGrade}
                            onChange={handleChange}
                            options={jobGradeOptions}
                        />
                        <FormSelect
                            label="Career Track"
                            name="careerTrack"
                            value={form.careerTrack}
                            onChange={handleChange}
                            options={careerTrackOptions}
                        />
                        <FormField
                            label="Start Date"
                            name="startDate"
                            value={form.startDate}
                            onChange={handleChange}
                            type="date"
                        />
                        <FormField
                            label="End Working Date"
                            name="endWorkingDate"
                            value={form.endWorkingDate}
                            onChange={handleChange}
                            type="date"
                        />

                        {/* Row 6 */}
                        <div className={FULL}>
                            <FormField
                                label="Job Note"
                                name="jobNote"
                                value={form.jobNote}
                                onChange={handleChange}
                                placeholder="e.g. Senior Aircraft Mechanic"
                            />
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-3 px-7 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer transition-all duration-200 hover:bg-slate-50 hover:border-slate-300"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 border border-blue-600 rounded-lg cursor-pointer transition-all duration-200 hover:bg-blue-700 hover:border-blue-700 hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none"
                        >
                            Save Changes
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
