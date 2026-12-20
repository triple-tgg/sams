'use client'

import { useState, useEffect, useMemo } from 'react'
import { X, Briefcase } from 'lucide-react'
import { StaffData } from '../types'
import { usePositionMappingOptions } from '@/lib/api/master/staff-department-mapping.hooks'
import { careerTrackApi, employmentStatusApi, jobGradeApi, jobGradeLabel } from '@/lib/api/master/code-name-master'
import { useCodeNameMasterList } from '@/lib/api/master/code-name-master.hooks'
import OptionCombobox from '@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox'
import { PositionMappingDetails } from '../../components/PositionMappingDetails'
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

export function EditEmploymentModal({ isOpen, onClose, staff, onSave }: EditEmploymentModalProps) {
    const { options: mappingOptions, isLoading: mappingsLoading } = usePositionMappingOptions()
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
    })

    // Initialize form when modal opens
    useEffect(() => {
        if (!isOpen) return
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
        })
    }, [isOpen, staff, staffTypesList])

    const selectedMapping = mappingOptions.find(o => o.id === form.mappingId) ?? null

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
        onSave(form)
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
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="flex items-center justify-between px-7 py-5 border-b border-slate-100">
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
                <form onSubmit={handleSubmit}>
                    <div className="px-7 py-6 grid grid-cols-2 gap-x-5 gap-y-4 max-sm:grid-cols-1">
                        {/* Row 1: Employee ID → Staff Type */}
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
                        {/* Row 2: Position (from Department Mapping) and what it sets */}
                        <div className="col-span-2 max-sm:col-span-1 flex flex-col gap-1.5">
                            <label htmlFor="mappingId" className="text-xs font-semibold text-slate-500 tracking-wide">Position</label>
                            <OptionCombobox
                                id="mappingId"
                                value={form.mappingId}
                                options={mappingOptions}
                                placeholder="-- Select Position --"
                                isLoading={mappingsLoading}
                                onChange={mappingId => setForm(prev => ({ ...prev, mappingId }))}
                            />
                            <PositionMappingDetails option={selectedMapping} />
                        </div>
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
                        <FormSelect
                            label="Employment Status"
                            name="employmentStatus"
                            value={form.employmentStatus}
                            onChange={handleChange}
                            options={employmentStatusOptions}
                        />
                        {/* Row 3: Start Date → End Working Date */}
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
                        {/* Row 4: Station → Job Note */}
                        <FormSelect
                            label="Station"
                            name="station"
                            value={form.station}
                            onChange={handleChange}
                            options={stationOptions}
                        />
                        <FormField
                            label="Job Note"
                            name="jobNote"
                            value={form.jobNote}
                            onChange={handleChange}
                            placeholder="e.g. Senior Aircraft Mechanic"
                        />
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-3 px-7 py-4 border-t border-slate-100 bg-slate-50/50">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer transition-all duration-200 hover:bg-slate-50 hover:border-slate-300"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 border border-blue-600 rounded-lg cursor-pointer transition-all duration-200 hover:bg-blue-700 hover:border-blue-700 hover:shadow-md"
                        >
                            Save Changes
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
