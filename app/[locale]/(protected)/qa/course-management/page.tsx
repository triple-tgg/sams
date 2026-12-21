'use client'

import { useState, useMemo, useRef } from 'react'
import { Plus, Building2, Briefcase, Wrench, ShieldCheck, Upload, Download, FileSpreadsheet, Loader2, SlidersHorizontal, ChevronDown } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'

import { Course, CATEGORY_DOT } from './types'
import { CourseTable } from './components/CourseTable'
import { TrainingNeedsMatrix } from './components/TrainingNeedsMatrix'
import { CourseDetailPanel } from './components/CourseDetailModal'
import { AddCourseModal } from './components/AddCourseModal'
import { ImportCourseModal } from './components/ImportCourseModal'
import { exportCourses, getCoursesTemplate } from '@/lib/api/qa/import-courses'
import { useApiTemplateDownload } from '@/hooks/use-api-template-download'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getCourseList, getCourseCategories, getCourseDepartments, getCourseSummary, deleteCourse, DeleteCourseRequest, DeleteCourseResponse, CourseDepartmentItem, CourseData, CourseCategory } from '@/lib/api/qa/course'
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard"
import { useReduxAuth } from '@/lib/api/hooks/useReduxAuth'
import { toast } from 'sonner'
import { MENU } from "@/lib/permission-codes";

export default function CourseManagementPage() {
    const [activeTab, setActiveTab] = useState<'courses' | 'matrix'>('courses')
    const [selectedDept, setSelectedDept] = useState('all')
    const [selectedSubDept, setSelectedSubDept] = useState<number | null>(null)
    const [selectedCategory, setSelectedCategory] = useState('All')
    const [search, setSearch] = useState('')
    const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
    const [showAddModal, setShowAddModal] = useState(false)
    const [editingCourse, setEditingCourse] = useState<Course | null>(null)
    const [coursePendingDelete, setCoursePendingDelete] = useState<Course | null>(null)
    const [expandedDept, setExpandedDept] = useState<string | null>(null)
    const [showMobileFilters, setShowMobileFilters] = useState(false)
    const [importFile, setImportFile] = useState<File | null>(null)
    const { downloadTemplate, isDownloading: downloadingTemplate } = useApiTemplateDownload(getCoursesTemplate)
    const { downloadTemplate: downloadExport, isDownloading: exporting } = useApiTemplateDownload(exportCourses)
    const importFileInputRef = useRef<HTMLInputElement>(null)

    const { getUserName } = useReduxAuth()
    const queryClient = useQueryClient()

    const deleteCourseMutation = useMutation<DeleteCourseResponse, Error, DeleteCourseRequest>({
        mutationFn: (data) => deleteCourse(data),
        mutationKey: ['courseDelete'],
        onSuccess: (response) => {
            if (response.message === 'success') {
                toast.success('Course deleted successfully!')
                queryClient.invalidateQueries({ queryKey: ['course-list-management'] })
                queryClient.invalidateQueries({ queryKey: ['course-summary'] })
                queryClient.invalidateQueries({ queryKey: ['course-detail'] })
                setSelectedCourse(null)
                setCoursePendingDelete(null)
            } else {
                toast.error(response.error || 'Failed to delete course')
            }
        },
        onError: (error) => {
            toast.error(error.message || 'Failed to delete course')
        },
    })

    const { data: courseListResp, isLoading } = useQuery({
        queryKey: ['course-list-management', selectedSubDept],
        queryFn: () => getCourseList({
            categoryId: null,
            courseName: '',
            courseDepartmentRequirementId: selectedSubDept ?? null,
            page: 1,
            perPage: 999
        })
    })

    const { data: categoryListResp } = useQuery({
        queryKey: ['course-categories'],
        queryFn: getCourseCategories
    })
    const apiCategories = useMemo(() => categoryListResp?.responseData || [], [categoryListResp])

    const { data: deptListResp } = useQuery({
        queryKey: ['course-departments'],
        queryFn: getCourseDepartments
    })

    const { data: courseSummaryResp } = useQuery({
        queryKey: ['course-summary'],
        queryFn: getCourseSummary
    })

    const apiDepartments = useMemo(() => {
        const defaultAll = { id: 'all', name: 'All Departments', icon: <Building2 className="w-4 h-4" />, roles: [] };
        if (!deptListResp?.responseData) return [defaultAll];

        const mappedDepts = deptListResp.responseData.map((item: CourseDepartmentItem) => {
            let icon = <Building2 className="w-4 h-4" />;
            if (item.courseDepartment.name === 'Executive') icon = <Briefcase className="w-4 h-4" />;
            else if (item.courseDepartment.name === 'Maintenance') icon = <Wrench className="w-4 h-4" />;
            else if (item.courseDepartment.name === 'Compliance Monitoring') icon = <ShieldCheck className="w-4 h-4" />;

            return {
                id: item.courseDepartment.id.toString(),
                name: item.courseDepartment.name,
                icon,
                roles: item.courseDepartmentPositions.map(pos => ({ id: pos.id, name: pos.name }))
            };
        });

        return [defaultAll, ...mappedDepts];
    }, [deptListResp])

    const apiCourses = useMemo<Course[]>(() => {
        if (!courseListResp?.responseData) return []
        return courseListResp.responseData.map((c: CourseData) => ({
            id: c.id,
            code: c.courseCode,
            name: c.courseName,
            category: c.courseCategory?.name || 'Core', // default fallback
            recurrent: c.courseType === 'Recurrent',
            recurrentYears: c.recurrenceIntervalYears || undefined,
            note: c.additionalNote || undefined
        }))
    }, [courseListResp])

    const filtered = useMemo(() => {
        return apiCourses.filter(c => {
            const matchCat = selectedCategory === 'All' || c.category === selectedCategory
            const matchSearch = !search ||
                c.name.toLowerCase().includes(search.toLowerCase()) ||
                c.code.toLowerCase().includes(search.toLowerCase())
            return matchCat && matchSearch
        })
    }, [selectedCategory, search, apiCourses])

    const stats = useMemo(() => {
        if (courseSummaryResp?.responseData) {
            return {
                total: courseSummaryResp.responseData.totalCourses,
                recurrent: courseSummaryResp.responseData.recurrentCount,
                initial: courseSummaryResp.responseData.initialOnlyCount,
                categories: courseSummaryResp.responseData.categoriesCount
            }
        }
        return { total: 0, recurrent: 0, initial: 0, categories: 0 }
    }, [courseSummaryResp])

    return (
        <>
            <div className="w-full min-w-0 overflow-x-clip">
                <Card className="w-full min-w-0 overflow-x-clip">
                    <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4">
                        <CardTitle className="text-base sm:text-xl">Course Management</CardTitle>
                        <CardDescription className="text-xs sm:text-sm">
                            Manage training courses and requirements
                        </CardDescription>
                        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:ml-auto sm:pt-0" data-tour="qa.course-management.header-actions">
                            <PermissionActionGuard menuCode={MENU.QA_COURSE_MANAGEMENT} action="canExport">
                                <Button variant="outline" size="sm" className="sm:h-10 sm:px-4" onClick={downloadExport} disabled={exporting}>
                                    {exporting
                                        ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        : <FileSpreadsheet className="h-4 w-4 mr-2" />}
                                    Export
                                </Button>
                            </PermissionActionGuard>
                            <PermissionActionGuard menuCode={MENU.QA_COURSE_MANAGEMENT} action="canCreate">
                                <input
                                    ref={importFileInputRef}
                                    type="file"
                                    accept=".xlsx,.xls"
                                    className="hidden"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0]
                                        if (f) setImportFile(f)
                                        e.target.value = ''
                                    }}
                                />
                                <Button variant="outline" size="sm" className="sm:h-10 sm:px-4" onClick={downloadTemplate} disabled={downloadingTemplate}>
                                    {downloadingTemplate
                                        ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        : <Download className="h-4 w-4 mr-2" />}
                                    Template
                                </Button>
                                <Button variant="outline" size="sm" className="sm:h-10 sm:px-4" onClick={() => importFileInputRef.current?.click()}>
                                    <Upload className="h-4 w-4 mr-2" />
                                    Import
                                </Button>
                                <Button size="sm" className="sm:h-10 sm:px-4" onClick={() => setShowAddModal(true)} color="primary">
                                    <Plus className="h-4 w-4 mr-2" />
                                    Add Course
                                </Button>
                            </PermissionActionGuard>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 min-w-0">
                        <div className="flex flex-col gap-4 lg:flex-row lg:gap-6">
                            {/* ── Sidebar ── */}
                            <aside data-tour="qa.course-management.sidebar" className="w-full min-w-0 space-y-3 lg:w-52 lg:shrink-0 lg:space-y-4 lg:sticky lg:top-19 lg:self-start lg:max-h-[calc(100vh-5.75rem)] lg:overflow-y-auto">
                                {/* Tab Toggle */}
                                <div className="flex gap-1 bg-muted p-1 rounded-lg" data-tour="qa.course-management.view-toggle">
                                    {(['courses', 'matrix'] as const).map(tab => (
                                        <button
                                            key={tab}
                                            onClick={() => setActiveTab(tab)}
                                            className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-all cursor-pointer ${activeTab === tab
                                                    ? 'bg-card text-foreground shadow-sm'
                                                    : 'text-muted-foreground hover:text-foreground'
                                                }`}
                                        >
                                            {tab === 'courses' ? 'Courses' : 'Matrix'}
                                        </button>
                                    ))}
                                </div>

                                {/* Mobile filter toggle */}
                                <button
                                    type="button"
                                    onClick={() => setShowMobileFilters(v => !v)}
                                    aria-expanded={showMobileFilters}
                                    className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground lg:hidden"
                                >
                                    <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span className="min-w-0 flex-1 truncate text-left">
                                        {apiDepartments.find(d => d.id === selectedDept)?.name ?? 'All Departments'}
                                        {selectedCategory !== 'All' && ` · ${selectedCategory}`}
                                    </span>
                                    <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${showMobileFilters ? 'rotate-180' : ''}`} />
                                </button>

                                <div className={`${showMobileFilters ? 'block' : 'hidden'} space-y-4 rounded-lg border border-border p-3 lg:block lg:rounded-none lg:border-0 lg:p-0`}>
                                {/* Department Filter */}
                                <div>
                                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Departments (AMO145)</p>
                                    <div className="space-y-0.5">
                                        {apiDepartments.map(dept => {
                                            const isSelected = selectedDept === dept.id
                                            const isExpanded = expandedDept === dept.id
                                            const hasRoles = dept.roles.length > 0
                                            return (
                                                <div key={dept.id}>
                                                    <button
                                                        onClick={() => {
                                                            setSelectedDept(dept.id)
                                                            setSelectedSubDept(null)
                                                            setSelectedCourse(null)
                                                            setExpandedDept(isExpanded ? null : dept.id)
                                                        }}
                                                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-all text-sm cursor-pointer border-none bg-transparent ${isSelected ? 'bg-primary/10 text-primary' : 'text-foreground/70 hover:bg-muted'
                                                            }`}
                                                    >
                                                        <span className="text-sm leading-none">{dept.icon}</span>
                                                        <span className={`truncate flex-1 text-xs ${isSelected ? 'font-medium' : ''}`}>{dept.name}</span>
                                                        {hasRoles && (
                                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${isSelected ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                                                                }`}>
                                                                {dept.roles.length}
                                                            </span>
                                                        )}
                                                        {hasRoles && (
                                                            <svg
                                                                className={`w-3 h-3 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''} ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}
                                                                fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                                            >
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                            </svg>
                                                        )}
                                                    </button>

                                                    {/* Roles sub-list */}
                                                    {isExpanded && hasRoles && (
                                                        <div className="ml-3 mt-0.5 mb-1 border-l-2 border-primary/20 pl-3 space-y-0.5">
                                                            {dept.roles.map((role: { id: number; name: string }) => {
                                                                // Matrix tab filters by department only — positions are listed but not selectable
                                                                const positionLocked = activeTab === 'matrix'
                                                                const isSubSelected = !positionLocked && selectedSubDept === role.id
                                                                return (
                                                                    <div
                                                                        key={role.id}
                                                                        aria-disabled={positionLocked}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation()
                                                                            if (positionLocked) return
                                                                            setSelectedSubDept(isSubSelected ? null : role.id)
                                                                            setSelectedCourse(null)
                                                                        }}
                                                                        className={`flex items-center gap-2 py-1 px-2 rounded-md text-[11px] transition-colors ${
                                                                            positionLocked
                                                                                ? 'cursor-default text-foreground/40'
                                                                                : isSubSelected
                                                                                    ? 'cursor-pointer bg-primary/10 text-primary font-medium'
                                                                                    : 'cursor-pointer text-foreground/60 hover:bg-primary/5 hover:text-primary'
                                                                        }`}
                                                                    >
                                                                        <div className={`w-1 h-1 rounded-full shrink-0 ${isSubSelected ? 'bg-primary' : 'bg-primary/30'}`} />
                                                                        <span className="leading-snug">{role.name}</span>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>

                                {/* Category Filter */}
                                <div className="pt-3 border-t border-border">
                                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Category</p>
                                    <div className="space-y-0.5">
                                        {['All', ...apiCategories.map((c: CourseCategory) => c.name)].map(cat => (
                                            <button
                                                key={cat}
                                                onClick={() => setSelectedCategory(cat)}
                                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-all text-xs cursor-pointer border-none bg-transparent ${selectedCategory === cat
                                                        ? 'bg-primary/10 text-primary font-medium'
                                                        : 'text-foreground/70 hover:bg-muted'
                                                    }`}
                                            >
                                                {cat !== 'All' && (
                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_DOT[cat] || 'bg-muted-foreground'}`} />
                                                )}
                                                <span>{cat}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                </div>
                            </aside>

                            {/* ── Main Content ── */}
                            <div className="flex-1 min-w-0 flex gap-4">
                                <div className="flex-1 min-w-0 space-y-4">
                                    {activeTab === 'courses' ? (
                                        <>
                                            {/* Stats Row */}
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3" data-tour="qa.course-management.stats">
                                                <StatCard label="Total Courses" value={stats.total} color="hsl(var(--primary))" />
                                                <StatCard label="Recurrent" value={stats.recurrent} color="#0ea5e9" />
                                                <StatCard label="Initial" value={stats.initial} color="#6366f1" />
                                                <StatCard label="Categories" value={stats.categories} color="#f59e0b" />
                                            </div>




                                            {/* Course Table */}
                                            {isLoading ? (
                                                <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-2"></div>
                                                    Loading courses...
                                                </div>
                                            ) : (
                                                <CourseTable
                                                    courses={filtered}
                                                    search={search}
                                                    onSearchChange={setSearch}
                                                    onSelectCourse={() => {}}
                                                    onEditCourse={setEditingCourse}
                                                    onDeleteCourse={setCoursePendingDelete}
                                                    selectedCourseId={null}
                                                    deletingCourseId={deleteCourseMutation.isPending ? deleteCourseMutation.variables?.id : null}
                                                />
                                            )}
                                        </>
                                    ) : (
                                        <TrainingNeedsMatrix
                                            departmentId={selectedDept === 'all' ? 0 : Number(selectedDept) || 0}
                                            categoryId={selectedCategory === 'All' ? 0 : apiCategories.find((c: CourseCategory) => c.name === selectedCategory)?.id ?? 0}
                                        />
                                    )}
                                </div>

                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Add/Edit Course Modal */}
            {(showAddModal || editingCourse) && (
                <AddCourseModal
                    course={editingCourse || undefined}
                    onClose={() => {
                        setShowAddModal(false)
                        setEditingCourse(null)
                    }}
                />
            )}

            {/* Import Course Modal */}
            {importFile && (
                <ImportCourseModal file={importFile} onClose={() => setImportFile(null)} />
            )}

            <AlertDialog
                open={coursePendingDelete !== null}
                onOpenChange={(open) => {
                    if (!open && !deleteCourseMutation.isPending) setCoursePendingDelete(null)
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete course?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete{' '}
                            <strong className="font-semibold text-foreground">
                                {coursePendingDelete?.code} — {coursePendingDelete?.name}
                            </strong>
                            . This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteCourseMutation.isPending}>
                            Cancel
                        </AlertDialogCancel>
                        <button
                            type="button"
                            onClick={() => {
                                if (!coursePendingDelete || deleteCourseMutation.isPending) return
                                deleteCourseMutation.mutate({
                                    id: coursePendingDelete.id,
                                    userName: getUserName() || 'system',
                                })
                            }}
                            disabled={deleteCourseMutation.isPending}
                            className="inline-flex h-10 items-center justify-center rounded-md bg-destructive px-4 text-sm font-medium text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {deleteCourseMutation.isPending ? 'Deleting...' : 'Delete Course'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}

// ── Stat Card ──
function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
    return (
        <div className="min-w-0 bg-card rounded-xl border border-border p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-1 sm:mb-2">
                <p className="truncate text-[11px] sm:text-xs text-muted-foreground">{label}</p>
                <div className="w-2 h-2 shrink-0 rounded-full" style={{ background: color }} />
            </div>
            <p className="text-xl sm:text-2xl font-semibold" style={{ color }}>{value}</p>
        </div>
    )
}
