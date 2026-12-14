import { mappingRefName, type PositionMappingOption } from '@/lib/api/master/staff-department-mapping'

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] font-medium text-slate-400">{label}</dt>
            <dd className="text-xs font-medium text-slate-700 break-words">{value || '-'}</dd>
        </div>
    )
}

/** What the chosen Department Mapping sets on the staff member. Read-only: it is edited in Master Data. */
export function PositionMappingDetails({ option }: { option: PositionMappingOption | null }) {
    if (!option) return null
    const m = option.mapping
    return (
        <dl className="grid grid-cols-3 gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 max-sm:grid-cols-1">
            <Detail label="Unit" value={mappingRefName(m.staffUnitObj)} />
            <Detail label="Department" value={mappingRefName(m.staffDepartmentObj)} />
            <Detail label="Position Level" value={mappingRefName(m.staffDepartmentPositionLevelObj)} />
            {m.isAmo145 ? (
                <>
                    <Detail label="AMO Department" value={mappingRefName(m.staffDepartmentAmo145Obj)} />
                    <Detail label="AMO Position" value={mappingRefName(m.staffDepartmentPositionAmo145Obj)} />
                    <Detail label="AMO Reports To" value={mappingRefName(m.staffDepartmentPositionAmo145IdReportToObj)} />
                </>
            ) : (
                <Detail label="Part-145 (AMO)" value="No" />
            )}
        </dl>
    )
}
