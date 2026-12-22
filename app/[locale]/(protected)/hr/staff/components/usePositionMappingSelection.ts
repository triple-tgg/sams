'use client'

import { useMemo, useState } from 'react'
import { usePositionMappingOptions } from '@/lib/api/master/staff-department-mapping.hooks'
import { positionDisplayName } from '@/lib/api/master/staff-department-mapping'
import { staffDivisionApi, staffJobTitleApi, staffUnitApi } from '@/lib/api/master/code-name-master'
import { useCodeNameMasterList } from '@/lib/api/master/code-name-master.hooks'
import { useStaffDepartments } from '@/lib/api/master/organization.hooks'
import {
    EMPTY_POSITION_MAPPING_SELECTION,
    POSITION_MAPPING_FIELDS,
    POSITION_MAPPING_FIELD_LABELS,
    hasPositionMappingSelection,
    masterFieldOptions,
    matchPositionMappings,
    positionMappingFieldOptions,
    resolvePositionMapping,
    selectionFromPositionMapping,
    type MasterPositionMappingField,
    type PositionMappingField,
    type PositionMappingSelection,
} from '@/lib/api/master/position-mapping-fields'

export type FieldOption = { value: string; label: string }

/** The staff record's own organisation ids, from the picked fields. */
export interface SelectionOrgIds {
    unitId: number | null
    divisionId: number | null
    departmentId: number | null
    jobTitleId: number | null
}

const idOf = (value: string) => Number(value) || null

export const selectionOrgIds = (selection: PositionMappingSelection): SelectionOrgIds => ({
    unitId: idOf(selection.unit),
    divisionId: idOf(selection.division),
    departmentId: idOf(selection.department),
    jobTitleId: idOf(selection.jobTitle),
})

/**
 * Position (Department Mapping) and its fields, shared by New Staff and Edit Employment.
 * Unit, Division, Department and Job Title list their master rows. Position Display is read-only:
 * it is the chosen Position's display and never narrows the match. Choosing a Position fills the
 * fields; picking fields that lead to one Position ID sets it. The caller keeps the mapping id.
 */
export function usePositionMappingSelection(mappingId: number | null, setMappingId: (id: number | null) => void) {
    const { options: mappingOptions, isLoading: mappingsLoading } = usePositionMappingOptions()
    const { data: unitData, isLoading: unitsLoading } = useCodeNameMasterList(staffUnitApi)
    const { data: divisionData, isLoading: divisionsLoading } = useCodeNameMasterList(staffDivisionApi)
    const { data: departmentData, isLoading: departmentsLoading } = useStaffDepartments()
    const { data: jobTitleData, isLoading: jobTitlesLoading } = useCodeNameMasterList(staffJobTitleApi)

    const [selection, setSelection] = useState<PositionMappingSelection>(EMPTY_POSITION_MAPPING_SELECTION)

    const selectedMapping = mappingOptions.find(o => o.id === mappingId) ?? null
    const hasSelection = hasPositionMappingSelection(selection)
    // Fields that lead to no single Position ID: the staff record can still store them itself
    const positionUnresolved = hasSelection && !selectedMapping
    const matchCount = useMemo(
        () => (positionUnresolved ? matchPositionMappings(mappingOptions, selection).length : 0),
        [positionUnresolved, mappingOptions, selection]
    )

    const fieldOptions = useMemo(() => {
        const masterRows: Record<MasterPositionMappingField, { id: number; code?: string | null; name?: string | null; isdelete?: boolean | null }[] | null | undefined> = {
            unit: unitData?.responseData,
            division: divisionData?.responseData,
            department: departmentData?.responseData,
            jobTitle: jobTitleData?.responseData,
        }
        return Object.fromEntries(POSITION_MAPPING_FIELDS.map(field => [field, [
            { value: '', label: `-- Select ${POSITION_MAPPING_FIELD_LABELS[field]} --` },
            ...(field === 'positionDisplay'
                ? positionMappingFieldOptions(mappingOptions, selection, field)
                : masterFieldOptions(masterRows[field], selection, mappingOptions, field)),
        ]])) as Record<PositionMappingField, FieldOption[]>
    }, [mappingOptions, selection, unitData, divisionData, departmentData, jobTitleData])

    const fieldLoading: Record<PositionMappingField, boolean> = {
        unit: mappingsLoading || unitsLoading,
        division: mappingsLoading || divisionsLoading,
        department: mappingsLoading || departmentsLoading,
        jobTitle: mappingsLoading || jobTitlesLoading,
        positionDisplay: mappingsLoading,
    }

    /** Label of the value picked in a field ('' when none). */
    const fieldLabel = (field: PositionMappingField): string =>
        selection[field] ? (fieldOptions[field].find(o => o.value === selection[field])?.label ?? '') : ''

    // Position shown by its Position Display (without the department); the Position ID (an import code for
    // many rows) stays searchable. A Display used by more than one Position ID gets the ID added.
    const positionComboOptions = useMemo(() => {
        const names = new Map(mappingOptions.map(o => [o.id, positionDisplayName(o)]))
        const count = new Map<string, number>()
        for (const name of names.values()) count.set(name, (count.get(name) ?? 0) + 1)
        return mappingOptions
            .map(o => {
                const name = names.get(o.id) ?? ''
                return {
                    id: o.id,
                    label: !name ? o.label : (count.get(name) ?? 0) > 1 && o.positionId ? `${name} (${o.positionId})` : name,
                    searchText: o.positionId,
                }
            })
            .sort((a, b) => a.label.localeCompare(b.label))
    }, [mappingOptions])

    const handlePositionChange = (id: number | null) => {
        setMappingId(id)
        setSelection(selectionFromPositionMapping(mappingOptions.find(o => o.id === id)))
    }

    const handleFieldChange = (field: PositionMappingField, value: string) => {
        // Position Display is not picked by hand, so it never narrows the match
        const next = { ...selection, positionDisplay: '', [field]: value }
        const resolved = resolvePositionMapping(mappingOptions, next, mappingId)
        // Once the choice leads to one Position ID, fill the other fields from it. Not while
        // clearing a field, or the value just removed would come straight back.
        setSelection(resolved && value ? selectionFromPositionMapping(resolved) : next)
        setMappingId(resolved?.id ?? null)
    }

    return {
        mappingOptions,
        mappingsLoading,
        selection,
        setSelection,
        selectedMapping,
        positionUnresolved,
        matchCount,
        fieldOptions,
        fieldLoading,
        fieldLabel,
        positionComboOptions,
        /** Position Display of the chosen Position, without the department. */
        positionDisplay: positionDisplayName(selectedMapping),
        handlePositionChange,
        handleFieldChange,
    }
}

/** Note shown in place of the Part-145 details when the fields match no single Position ID. */
export const unresolvedPositionNote = (matchCount: number, savedWithoutPosition: boolean): string =>
    matchCount === 0
        ? savedWithoutPosition
            ? 'No Position ID matches these fields. They are saved as they are, without a Position ID or Part-145 details.'
            : 'No Position ID matches these fields. Choose a Position, or change the fields.'
        : savedWithoutPosition
            ? `${matchCount} Position IDs match these fields. Choose a Position to set one, or save the fields without a Position ID.`
            : `${matchCount} Position IDs match these fields. Choose a Position to set one.`
