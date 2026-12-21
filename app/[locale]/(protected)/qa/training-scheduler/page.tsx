'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Calendar, List, BarChart3, Search, ChevronsUpDown, Check } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

import { Session, SessionFormData, STATUS_CONFIG, STATUSES, BLANK_FORM, toYMD } from './types'
import { INITIAL_SESSIONS, COURSES_REF } from './data'
import { CalendarView } from './components/CalendarView'
import { ListView } from './components/ListView'
import { GanttView } from './components/GanttView'
import { SessionDetail } from './components/SessionDetail'
import { SessionFormModal } from './components/SessionFormModal'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSchedulerDashboardCalendar, getSchedulerCalendar, getSchedulerById, upsertScheduler, deleteScheduler, SchedulerSessionData } from '@/lib/api/qa/scheduler'
import { mapSchedulerDetailToSession } from '@/lib/api/qa/scheduler.hooks'
import { getCourseCategories, getCourseDepartments, getCourseList, CourseDepartmentItem, CourseData, CourseCategory } from '@/lib/api/qa/course'
import { useTrainingDataStatuses } from '@/lib/api/master/trainingDataStatuses.hooks'
import { useAttendanceTypes } from '@/lib/api/master/attendanceTypes.hooks'
import { TrainingDataStatus } from '@/lib/api/master/trainingDataStatuses'
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard"
import { useSelector } from 'react-redux'
import { RootState } from '@/store/rootReducer'
import { toast } from 'sonner'
import { MENU } from "@/lib/permission-codes";

const VIEW_OPTIONS = [
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'list', label: 'List', icon: List },
    { id: 'gantt', label: 'Timeline', icon: BarChart3 },
] as const

type ViewType = typeof VIEW_OPTIONS[number]['id']

export default function TrainingSchedulerPage() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { users } = useSelector((state: RootState) => state.auth)
    const today = new Date()
    const [view, setView] = useState<ViewType>('calendar')
    const [calYear, setCalYear] = useState(today.getFullYear())
    const [calMonth, setCalMonth] = useState(today.getMonth())
    const [sessions, setSessions] = useState<Session[]>(INITIAL_SESSIONS)
    const [filterStatus, setFilterStatus] = useState('All')
    const [filterDept, setFilterDept] = useState('All Departments')
    const [filterCat, setFilterCat] = useState('All')
    const [search, setSearch] = useState('')
    const [selectedSession, setSelectedSession] = useState<Session | null>(null)
    const [showForm, setShowForm] = useState(false)
    const [editSession, setEditSession] = useState<Session | null>(null)
    const [form, setForm] = useState<SessionFormData>(BLANK_FORM)
    const [listYear, setListYear] = useState(today.getFullYear())
    const [deptOpen, setDeptOpen] = useState(false)
    const [courseOpen, setCourseOpen] = useState(false)
    const [filterCourseId, setFilterCourseId] = useState<number | null>(null)

    // Calendar API — monthly, refetch when month/year changes
    const { data: calendarResp } = useQuery({
        queryKey: ['scheduler-calendar', calMonth + 1, calYear],
        queryFn: () => getSchedulerCalendar({ month: calMonth + 1, year: calYear })
    })

    // List API — full year, month: null
    const { data: listResp } = useQuery({
        queryKey: ['scheduler-list', listYear],
        queryFn: () => getSchedulerCalendar({ month: null, year: listYear })
    })

    // Fetch Training Data Statuses
    const { data: trainingDataStatusesResp } = useTrainingDataStatuses()
    const statusOptions = useMemo(() => (trainingDataStatusesResp?.responseData || []) as TrainingDataStatus[], [trainingDataStatusesResp])

    // Fetch Attendance Types
    const { data: attendanceTypesResp } = useAttendanceTypes()
    const attendanceTypes = attendanceTypesResp?.responseData || []

    function mapSessions(data: typeof calendarResp): Session[] {
        if (!data?.responseData) return []
        return data.responseData.map((s: SchedulerSessionData) => {
            // Read calendar datetime directly — no UTC conversion
            const dateStart = s.startDate?.split('T')[0] ?? ''
            const dateEnd = s.endDate?.split('T')[0] ?? ''
            const timeStart = s.startDate?.split('T')[1]?.substring(0, 5) ?? ''
            const timeEnd = s.endDate?.split('T')[1]?.substring(0, 5) ?? ''
            const matchedStatus = statusOptions.find(st => st.id === s.trainingDataStatusesId)

            return {
                id: s.id,
                courseId: s.courseId,
                courseCode: s.courseCode,
                courseName: s.courseName,
                category: 'Core',
                type: 'Initial',
                dateStart,
                dateEnd,
                timeStart,
                timeEnd,
                instructor: s.instructorName,
                courseInstructorId: s.courseInstructorId ?? 0,
                venue: s.venueName ?? '',
                venueId: s.venueId ?? null,
                status: matchedStatus?.name || s.statusName || 'Scheduled',
                trainingDataStatusesId: s.trainingDataStatusesId,
                enrolled: s.enrolledCount,
                maxParticipants: s.maxParticipants,
                dept: s.targetDepartmentName,
                note: s.note || '',
                trainingAttendanceTypeId: s.trainingAttendanceTypeId,
            }
        })
    }

    const apiSessions = useMemo<Session[]>(() => mapSessions(calendarResp), [calendarResp, statusOptions])
    const listSessions = useMemo<Session[]>(() => mapSessions(listResp), [listResp, statusOptions])

    // Calendar/Gantt use monthly data; List uses yearly data
    const activeSessions = view === 'list' ? listSessions : (calendarResp ? apiSessions : sessions)

    // Course list for filter combobox — from /training/course/listdata
    const { data: courseListResp } = useQuery({
        queryKey: ['course-list-all'],
        queryFn: () => getCourseList({ categoryId: null, courseName: '', courseDepartmentRequirementId: null, page: 1, perPage: 9999 })
    })
    const listCourses = useMemo(() => (courseListResp?.responseData || []) as CourseData[], [courseListResp])

    // Filtered
    const filtered = useMemo(() => activeSessions.filter(s => {
        if (filterStatus !== 'All' && s.status !== filterStatus) return false
        if (filterDept !== 'All Departments' && s.dept !== filterDept && s.dept !== 'All Departments') return false
        if (filterCat !== 'All' && s.category !== filterCat) return false
        if (filterCourseId !== null && s.courseId !== filterCourseId) return false
        if (search && !s.courseName.toLowerCase().includes(search.toLowerCase()) && !s.courseCode.toLowerCase().includes(search.toLowerCase())) return false
        return true
    }), [activeSessions, filterStatus, filterDept, filterCat, filterCourseId, search])

    // Course Categories from API
    const { data: categoriesResp } = useQuery({
        queryKey: ['course-categories-scheduler'],
        queryFn: getCourseCategories
    })
    const apiCategories = useMemo<CourseCategory[]>(() => categoriesResp?.responseData || [], [categoriesResp])

    // Course Departments from API
    const { data: deptsResp } = useQuery({
        queryKey: ['course-departments-scheduler'],
        queryFn: getCourseDepartments
    })
    const apiDepts = useMemo<CourseDepartmentItem[]>(() => deptsResp?.responseData || [], [deptsResp])

    // API Dashboard Stats
    const { data: dashboardResponse } = useQuery({
        queryKey: ['scheduler-dashboard-calendar', today.getFullYear()],
        queryFn: () => getSchedulerDashboardCalendar({ month: null, year: today.getFullYear() })
    })
    const apiStats = dashboardResponse?.responseData

    // Stats
    const stats = useMemo(() => ({
        total: apiStats?.totalSessions ?? activeSessions.length,
        scheduled: apiStats?.scheduled ?? activeSessions.filter(s => s.status === 'Scheduled').length,
        completed: apiStats?.completed ?? activeSessions.filter(s => s.status === 'Completed').length,
        full: apiStats?.full ?? activeSessions.filter(s => s.status === 'Full').length,
        upcoming: apiStats?.upcoming ?? activeSessions.filter(s => s.dateStart >= toYMD(today) && s.status === 'Scheduled').length,
    }), [apiStats, activeSessions, today])

    // Handlers
    function openAdd() { setEditSession(null); setForm(BLANK_FORM); setShowForm(true) }
    async function openEdit(s: Session) {
        try {
            // Fetch full detail by ID for accurate data
            const res = await getSchedulerById(s.id)
            const detail = mapSchedulerDetailToSession(res.responseData)
            // Map status from detail
            const statusObj = statusOptions.find(st => st.id === res.responseData.trainingDataStatusesId)
            const detailWithStatus = { ...detail, status: statusObj?.name || s.status }
            setEditSession(detailWithStatus)
            setForm({ ...detailWithStatus, note: res.responseData.note || '' })
        } catch {
            // Fallback to list data if API fails
            setEditSession(s)
            setForm({ ...s })
        }
        setShowForm(true)
        setSelectedSession(null)
    }
    async function handleSave() {
        if (!form.dateStart || !form.courseId || !form.courseInstructorId) {
            toast.error('Please fill in all required fields (Course, Start Date, Instructor)')
            return
        }

        try {
            const statusObj = statusOptions.find(s => s.name === form.status || s.code === form.status)
            const resolvedStatusId = statusObj ? statusObj.id : 1

            // Send calendar datetime directly — no UTC conversion
            const reqData = {
                trainingScheduleId: editSession ? editSession.id : 0,
                courseId: parseInt(String(form.courseId)),
                startDate: `${form.dateStart}T${form.timeStart}:00`,
                endDate: `${form.dateEnd || form.dateStart}T${form.timeEnd}:00`,
                totalHours: form.totalHours || 0,
                courseInstructorId: form.courseInstructorId,
                courseObjective: form.objective || '',
                linkUrl: form.linkUrl || '',
                linkMaterials: form.linkMaterials || '',
                venueId: form.venueId || null,
                targetDepartmentId: 0,
                trainingDataStatusesId: resolvedStatusId,
                maxParticipants: form.maxParticipants,
                note: form.note || '',
                trainingAttendanceTypeId: form.trainingAttendanceTypeId || 1
            }

            const res = await upsertScheduler(reqData)
            const newId = res.responseData?.[0]?.scheduleId

            await queryClient.invalidateQueries({ queryKey: ['scheduler-list'] })
            await queryClient.invalidateQueries({ queryKey: ['scheduler-calendar'] })
            await queryClient.invalidateQueries({ queryKey: ['scheduler-dashboard-calendar'] })
            await queryClient.invalidateQueries({ queryKey: ['scheduler'] })
            if (editSession) {
                await queryClient.invalidateQueries({ queryKey: ['scheduler-session-detail', editSession.id] })
            }

            setShowForm(false)
            // Optional: navigate to the manage enrollment page for new sessions
            // if (!editSession && newId) {
            //     router.push(`/en/qa/training-scheduler/${newId}`)
            // }
        } catch (error) {
            console.error("Failed to save session:", error)
            toast.error("Failed to save training session")
        }
    }
    const handleDelete = async (id: number) => {
        try {
            await deleteScheduler({ id });
            await queryClient.invalidateQueries({ queryKey: ['scheduler-list'] })
            await queryClient.invalidateQueries({ queryKey: ['scheduler-calendar'] });
            await queryClient.invalidateQueries({ queryKey: ['scheduler-dashboard-calendar'] });
            setSelectedSession(null);
        } catch (error) {
            console.error("Failed to delete session:", error);
            toast.error("Failed to delete training session");
        }
    }
    function handleCourseSelect(cid: string) {
        const c = COURSES_REF.find(x => x.id === parseInt(cid))
        if (c) setForm(f => ({ ...f, courseId: c.id as number | string, courseName: c.name, courseCode: c.code, category: c.category, type: c.recurrent ? 'Recurrent' : 'Initial' }))
        else setForm(f => ({ ...f, courseId: cid as number | string }))
    }
    const prevMonth = () => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y - 1) } else setCalMonth(m => m - 1) }
    const nextMonth = () => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y + 1) } else setCalMonth(m => m + 1) }

    const courseFilterSlot = (
        <Popover open={courseOpen} onOpenChange={setCourseOpen}>
            <PopoverTrigger asChild>
                <button type="button" role="combobox" aria-expanded={courseOpen}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer w-full sm:w-[240px] min-w-0 justify-between">
                    <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className={cn('truncate flex-1 text-left', !filterCourseId && 'text-muted-foreground')}>
                        {filterCourseId
                            ? listCourses.find(c => c.id === filterCourseId)?.courseCode + ' — ' + listCourses.find(c => c.id === filterCourseId)?.courseName
                            : 'All Courses'}
                    </span>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                </button>
            </PopoverTrigger>
            <PopoverContent className="p-0 w-[min(340px,calc(100vw-2rem))]" align="start">
                <Command>
                    <CommandInput placeholder="Search course..." className="text-xs" />
                    <CommandList className="max-h-[280px] overflow-y-auto" data-vaul-no-drag>
                        <CommandEmpty>No course found.</CommandEmpty>
                        <CommandItem value="All Courses" onSelect={() => { setFilterCourseId(null); setCourseOpen(false) }}>
                            <Check className={cn('mr-2 w-3.5 h-3.5', !filterCourseId ? 'opacity-100' : 'opacity-0')} />
                            All Courses
                        </CommandItem>
                        {listCourses.map(c => (
                            <CommandItem key={c.id} value={`${c.courseCode} ${c.courseName}`}
                                onSelect={() => { setFilterCourseId(c.id); setCourseOpen(false) }}>
                                <Check className={cn('mr-2 w-3.5 h-3.5', filterCourseId === c.id ? 'opacity-100' : 'opacity-0')} />
                                <div className="flex flex-col items-start gap-1 w-full">
                                    <span className="font-medium text-primary text-xs">{c.courseCode}</span>
                                    <span className="text-sm text-muted-foreground">{c.courseName}</span>
                                </div>
                            </CommandItem>
                        ))}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )

    return (
        <>
            <div className="w-full min-w-0 overflow-x-clip">
                <Card className="w-full min-w-0 overflow-x-clip">
                    <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4 flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                        <div className="min-w-0 w-full">
                            <CardTitle className="text-base sm:text-xl">Training Scheduler</CardTitle>
                            <CardDescription className="text-xs sm:text-sm">Schedule and manage training sessions</CardDescription>

                            {/* Stat Strip */}
                            <div className="grid grid-cols-2 gap-2 mt-3 sm:flex sm:items-center sm:gap-6 sm:overflow-x-auto sm:mt-5 no-scrollbar" data-tour="qa.training-scheduler.stats">
                                {[
                                    { label: 'Total Sessions', val: stats.total, color: '#1a56db' },
                                    { label: 'Scheduled', val: stats.scheduled, color: '#3b82f6' },
                                    { label: 'Upcoming (30d)', val: stats.upcoming, color: '#8b5cf6' },
                                    { label: 'Completed', val: stats.completed, color: '#10b981' },
                                    { label: 'Full', val: stats.full, color: '#f59e0b' },
                                ].map(({ label, val, color }) => (
                                    <div key={label} className="flex items-center gap-2 sm:gap-2.5 min-w-0 sm:shrink-0">
                                        <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-lg flex items-center justify-center" style={{ background: color + '18' }}>
                                            <span className="text-sm font-semibold" style={{ color }}>{val}</span>
                                        </div>
                                        <span className="truncate text-[11px] sm:text-xs text-muted-foreground">{label}</span>
                                        <div className="hidden sm:block w-px h-5 bg-border ml-3" />
                                    </div>
                                ))}
                            </div>
                        </div>


                    </CardHeader>

                    <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-3 sm:space-y-4 min-w-0">
                        <div className="flex items-center justify-between gap-2 xl:ml-auto border-t border-border pt-3 sm:pt-4" data-tour="qa.training-scheduler.toolbar">
                            {/* View Switcher */}
                            <div className="flex flex-1 sm:flex-none min-w-0 items-center bg-muted rounded-lg p-1 gap-0.5">
                                {VIEW_OPTIONS.map(({ id, label, icon: Icon }) => (
                                    <button key={id} onClick={() => setView(id)}
                                        className={`flex flex-1 sm:flex-none items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-md text-xs whitespace-nowrap transition-all cursor-pointer border-none ${view === id ? 'bg-card text-foreground shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground bg-transparent'
                                            }`}>
                                        <Icon className="w-3.5 h-3.5" />
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <PermissionActionGuard menuCode={MENU.QA_TRAINING_SCHEDULER} action="canCreate">
                                <Button onClick={openAdd} color="primary" size="sm" className="shrink-0 px-2.5 sm:h-10 sm:px-4" aria-label="New Session">
                                    <Plus className="h-4 w-4 sm:mr-2" />
                                    <span className="hidden sm:inline">New Session</span>
                                </Button>
                            </PermissionActionGuard>
                        </div>
                        {/* Filter Bar */}
                        {view === 'list' && (
                            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3 sm:flex-wrap">
                                <div className="col-span-2 min-w-0 sm:col-span-1">{courseFilterSlot}</div>
                                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                                    className="w-full min-w-0 sm:w-auto text-xs border border-border rounded-lg px-3 py-1.5 bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer">
                                    {STATUSES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Status' : s}</option>)}
                                </select>

                                <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
                                    className="w-full min-w-0 sm:w-auto text-xs border border-border rounded-lg px-3 py-1.5 bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer">
                                    <option value="All">All Categories</option>
                                    {apiCategories.map(c => (
                                        <option key={c.id} value={c.name}>{c.name}</option>
                                    ))}
                                </select>
                                {/* Departments filter — searchable combobox */}
                                <Popover open={deptOpen} onOpenChange={setDeptOpen}>
                                    <PopoverTrigger asChild>
                                        <button
                                            type="button"
                                            role="combobox"
                                            aria-expanded={deptOpen}
                                            className="flex items-center gap-2 px-3 py-1.5 text-xs border border-border rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer w-full min-w-0 sm:w-auto sm:min-w-[160px] justify-between"
                                        >
                                            <span className={cn('truncate', filterDept === 'All Departments' && 'text-muted-foreground')}>
                                                {filterDept}
                                            </span>
                                            <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="p-0 w-[min(260px,calc(100vw-2rem))]" align="start">
                                        <Command>
                                            <CommandInput placeholder="Search department..." className="text-xs" />
                                            <CommandList className="max-h-[260px] overflow-y-auto" data-vaul-no-drag>
                                                <CommandEmpty>No department found.</CommandEmpty>
                                                <CommandItem
                                                    value="All Departments"
                                                    onSelect={() => { setFilterDept('All Departments'); setDeptOpen(false) }}
                                                >
                                                    <Check className={cn('mr-2 w-3.5 h-3.5', filterDept === 'All Departments' ? 'opacity-100' : 'opacity-0')} />
                                                    All Departments
                                                </CommandItem>
                                                {apiDepts.map(d => (
                                                    <CommandGroup key={d.courseDepartment.id} heading={d.courseDepartment.name}>
                                                        {d.courseDepartmentPositions.map(pos => (
                                                            <CommandItem
                                                                key={pos.id}
                                                                value={`${d.courseDepartment.name} ${pos.name}`}
                                                                onSelect={() => { setFilterDept(pos.name); setDeptOpen(false) }}
                                                            >
                                                                <Check className={cn('mr-2 w-3.5 h-3.5', filterDept === pos.name ? 'opacity-100' : 'opacity-0')} />
                                                                {pos.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                ))}
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>

                                {/* Year filter for List tab — styled like Timeline */}
                                <Select value={listYear.toString()} onValueChange={v => setListYear(parseInt(v))}>
                                    <SelectTrigger className="w-full sm:w-[110px] h-8 text-xs font-semibold border-border">
                                        <SelectValue placeholder="Year" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Array.from({ length: 11 }, (_, i) => today.getFullYear() - 5 + i).map(y => (
                                            <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <span className="col-span-2 text-right sm:ml-auto text-xs text-muted-foreground">{filtered.length} session{filtered.length !== 1 ? 's' : ''}</span>
                            </div>
                        )}

                        {/* Main Content */}
                        <div className="flex gap-4">
                            <div className="flex-1 min-w-0">
                                {view === 'calendar' && (
                                    <CalendarView
                                        calYear={calYear} calMonth={calMonth}
                                        prevMonth={prevMonth} nextMonth={nextMonth}
                                        sessions={filtered}
                                        today={today}
                                        onSelect={setSelectedSession}
                                        selectedSession={selectedSession}
                                        filterSlot={courseFilterSlot}
                                    />
                                )}
                                {view === 'list' && (
                                    <ListView sessions={filtered} onSelect={setSelectedSession} selectedSession={selectedSession} />
                                )}
                                {view === 'gantt' && (
                                    <GanttView sessions={filtered} calYear={calYear} calMonth={calMonth}
                                        setCalYear={setCalYear} setCalMonth={setCalMonth}
                                        prevMonth={prevMonth} nextMonth={nextMonth} today={today} onSelect={setSelectedSession}
                                        filterSlot={courseFilterSlot} />
                                )}
                            </div>

                            {/* Detail Panel */}
                            {selectedSession && (
                                <SessionDetail
                                    session={selectedSession}
                                    onClose={() => setSelectedSession(null)}
                                    onEdit={() => openEdit(selectedSession)}
                                    onDelete={() => handleDelete(selectedSession.id)}
                                />
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Session Form Modal */}
            {showForm && (
                <SessionFormModal
                    form={form} setForm={setForm}
                    isEdit={!!editSession}
                    onSave={handleSave}
                    onClose={() => setShowForm(false)}
                    onCourseSelect={handleCourseSelect}
                    statusOptions={statusOptions}
                    attendanceTypes={attendanceTypes}
                />
            )}
        </>
    )
}
