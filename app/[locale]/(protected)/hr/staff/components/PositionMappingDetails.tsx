import { mappingRefName, type PositionMappingOption } from '@/lib/api/master/staff-department-mapping'

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-400">{label}</dt>
            <dd className="text-xs font-medium text-slate-700 break-words">{value || '-'}</dd>
        </div>
    )
}

/**
 * Position Level and the Part-145 (AMO) structure of the chosen mapping, laid out like the
 * profile's Employment section. Used where Unit, Division and Department are shown as their own fields.
 */
export function PositionMappingAmoDetails({ option }: { option: PositionMappingOption | null }) {
    if (!option) return null
    const m = option.mapping
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <dl className="grid grid-cols-3 gap-x-4 gap-y-3 max-sm:grid-cols-1">
                <Detail label="Position ID" value={option.positionId} />
                <Detail label="Position Level" value={mappingRefName(m.staffDepartmentPositionLevelObj)} />
            </dl>
            <div className="mt-3 pt-3 border-t border-slate-200">
                <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] font-semibold text-slate-500">Part-145 Approved Maintenance Organization (AMO)</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${m.isAmo145 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {m.isAmo145 ? 'Yes' : 'No'}
                    </span>
                </div>
                {m.isAmo145 && (
                    <dl className="grid grid-cols-3 gap-x-4 gap-y-3 max-sm:grid-cols-1">
                        <Detail label="AMO Department" value={mappingRefName(m.staffDepartmentAmo145Obj)} />
                        <Detail label="AMO Position" value={mappingRefName(m.staffDepartmentPositionAmo145Obj)} />
                        <Detail label="AMO Reports To" value={mappingRefName(m.staffDepartmentPositionAmo145IdReportToObj)} />
                    </dl>
                )}
            </div>
        </div>
    )
}
