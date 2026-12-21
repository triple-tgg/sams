'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Clock, MapPin, Search, UserPlus, Trash2, Calendar as CalendarIcon, AlertCircle, Users, GraduationCap, Mail, Printer, Lock, MoreVertical, CheckCircle, FileEdit, Unlock, PlayCircle, Edit3, XCircle, Award, File, Video, Loader2, ChevronLeft, ChevronRight, UserRoundCog, Eye, FileText, CheckCircle2, Link2, BookOpen } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { PrintAttendanceModal } from '../components/PrintAttendanceModal'
import { EvidenceUploadModal } from '../components/EvidenceUploadModal'
import { CertificateModal } from '../components/CertificateModal'
import { CertificateAllModal } from '../components/CertificateAllModal'
import { EmailPreviewDialog } from '../components/EmailPreviewDialog'
import { STATUS_CONFIG, CAT_COLOR, formatDate } from '../types'
import type { Session } from '../types'
import { useSchedulerById, useUpdateSchedulerStatus } from '@/lib/api/qa/scheduler.hooks'
import { useTrainingDataStatuses } from '@/lib/api/master/trainingDataStatuses.hooks'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useStaffForEnrollment, useEnrolledStaffList, useEnrollStaff, useUnenrollStaff, useSendEmailList, useCompleteCertificate } from '@/lib/api/qa/enrollment.hooks'
import { useInvalidateEmailLogs, usePreviewEmailDepartment, useSendEmailDepartment, useEmailLogDepartmentList, usePreviewEmailInstructor, useSendEmailInstructor, useEmailLogInstructorList } from '@/lib/api/qa/email-log.hooks'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import type { StaffForEnrollmentItem } from '@/lib/api/qa/enrollment'
import { toast } from 'sonner'
import { groupAircraftEngineDisplayLabels } from '@/lib/utils/aircraftEngineDisplay'
import type { StaffAircraftLicenseItem } from '@/lib/api/qa/staff-management'
import { MENU } from "@/lib/permission-codes";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { staffTitleText } from "@/lib/api/master/staff-titles"

// Staff item shape used by this page
interface StaffItem {
    id: string
    enrollmentId?: number
    name: string
    code: string
    license: string
    dept: string
    date: string
    status: string
    result: string
    expireStatus?: string
    emailCount: number
}

export default function ScheduleDetailPage() {
    const perm = useMenuPermission(MENU.QA_TRAINING_SCHEDULER);
    const params = useParams()
    const router = useRouter()
    const sessionId = Number(params?.id)

    // ── API: Fetch session data (React Query) ─────────────────────
    const { data: session = null, isLoading, error: sessionError } = useSchedulerById(sessionId)
    const fetchError = sessionError?.message ?? null

    // ── Master: Training Data Statuses ────────────────────────────
    const { data: trainingStatusesResp } = useTrainingDataStatuses()
    const trainingStatuses = trainingStatusesResp?.responseData ?? []

    // ── Mutation: Update status via API ──────────────────────────
    const updateStatusMutation = useUpdateSchedulerStatus(sessionId)

    // ── Staff states ──────────────────────────────────────────────
    const [enrolledStaff, setEnrolledStaff] = useState<StaffItem[]>([])
    const [enrolledSearch, setEnrolledSearch] = useState('')
    const [enrolledPage, setEnrolledPage] = useState(1)
    const [enrolledTotal, setEnrolledTotal] = useState(0)
    const enrolledPerPage = 20

    // ── React Query: Available staff for enrollment ──────────────
    const { data: availableStaffRaw = [], isLoading: isLoadingStaff } = useStaffForEnrollment(sessionId)
    const availableStaff: StaffItem[] = availableStaffRaw.map((s: StaffForEnrollmentItem) => ({
        id: String(s.staffId),
        name: s.fullNameEn || `${staffTitleText(s)} ${s.name ?? ''}`.trim() || (s as any).employeeName || (s as any).staffName || '',
        code: s.code || s.employeeId || (s as any).staffCode || '',
        license: '',
        dept: s.departmentName || (s as any).department || '',
        expireStatus: s.status || 'Valid',
        date: '-',
        status: 'available',
        result: 'Pending',
        emailCount: 0,
    }))

    // ── React Query: Enrolled staff list ──────────────────────────
    const { data: enrolledData, isLoading: isLoadingEnrolled } = useEnrolledStaffList({
        scheduleId: sessionId,
        searchKeyword: enrolledSearch,
        page: enrolledPage,
        perPage: enrolledPerPage
    })

    useEffect(() => {
        if (enrolledData) {
            const mapped = enrolledData.list.map((s: any) => ({
                id: String(s.staffId),
                enrollmentId: s.enrollmentId,
                name: s.employeeName ?? '',
                code: s.employeeId ?? '',
                license: (() => {
                    const list = (s.aircraftEngineCombinationsObjList || []) as any[]
                    const labels = groupAircraftEngineDisplayLabels(
                        list.map((item: any) => ({ aircraftEngineObj: item })) as StaffAircraftLicenseItem[]
                    )
                    return labels.length > 0 ? labels.join('\n') : '-'
                })(),
                // Department column shows the AMO 145 department
                dept: s.staffDepartmentAmo145Name || '-',
                date: s.enrolledDate ? s.enrolledDate.split('T')[0] : '-',
                status: s.trainingEnrollmentStatus?.name ?? s.status ?? 'Enrolled',
                result: s.result ?? s.trainingEnrollmentActionStatus?.name ?? 'Pending',
                expireStatus: '',
                emailCount: s.emailCount ?? 0,
            }))
            setEnrolledStaff(mapped)
            setEnrolledTotal(enrolledData.total)
        }
    }, [enrolledData])

    const [staffSearch, setStaffSearch] = useState('')
    const filteredAvailableStaff = useMemo(() => {
        return availableStaff
            .filter(s =>
                s.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
                s.code.includes(staffSearch) ||
                s.dept.toLowerCase().includes(staffSearch.toLowerCase())
            )
            .sort((a, b) => {
                const order: Record<string, number> = { 'Expired': 0, 'Expiring Soon': 1, 'Require': 2 };
                return (order[a.expireStatus ?? ''] ?? 3) - (order[b.expireStatus ?? ''] ?? 3);
            })
    }, [availableStaff, staffSearch])
    const [selectedEnrolledIds, setSelectedEnrolledIds] = useState<Set<string>>(new Set())
    const [sessionStatus, setSessionStatus] = useState<string>('')

    useEffect(() => {
        if (session) {
            if (trainingStatuses.length > 0) {
                const matched = trainingStatuses.find((s: any) => s.id === session.trainingDataStatusesId)
                if (matched) {
                    setSessionStatus(matched.name)
                    return
                }
            }
            if (session.status) {
                setSessionStatus(session.status)
            }
        }
        // Load attachments from session data
        if (session && (session as any).attachments?.length > 0) {
            setEvidences((session as any).attachments.map((a: any) => ({
                id: a.id,
                fileName: a.fileName ?? '',
                filePath: a.filePath ?? '',
                fileType: a.fileType ?? '',
                fileSize: a.fileSize ?? 0,
            })))
        }
    }, [session, trainingStatuses])
    const [showPrintModal, setShowPrintModal] = useState(false)
    const [showEvidenceModal, setShowEvidenceModal] = useState(false)
    const [evidences, setEvidences] = useState<{ id?: number; fileName: string; filePath: string; fileType: string; fileSize: number }[]>([])
    const [showCertModal, setShowCertModal] = useState(false)
    const [certEnrollmentId, setCertEnrollmentId] = useState<number | null>(null)
    const [showCertAllModal, setShowCertAllModal] = useState(false)
    const [emailPreviewStaff, setEmailPreviewStaff] = useState<StaffItem | null>(null)
    const invalidateEmailLogs = useInvalidateEmailLogs()
    const [showManagerReport, setShowManagerReport] = useState(false)
    const [managerReportHtml, setManagerReportHtml] = useState('')
    const previewDeptMutation = usePreviewEmailDepartment()
    const sendDeptMutation = useSendEmailDepartment()
    const { data: deptEmailLogs, isLoading: isLoadingDeptEmailLogs } = useEmailLogDepartmentList(sessionId, undefined, showManagerReport)

    const [showInstructorReport, setShowInstructorReport] = useState(false)
    const [instructorReportHtml, setInstructorReportHtml] = useState('')
    const previewInstructorMutation = usePreviewEmailInstructor()
    const sendInstructorMutation = useSendEmailInstructor()
    const { data: instructorEmailLogs, isLoading: isLoadingInstructorEmailLogs } = useEmailLogInstructorList(sessionId, showInstructorReport)

    const handleManagerReport = async () => {
        if (!perm.canEdit) return
        try {
            const html = await previewDeptMutation.mutateAsync(sessionId)
            if (html) {
                setManagerReportHtml(html)
                setShowManagerReport(true)
            } else {
                toast.error('No report data returned from the server.')
            }
        } catch {
            toast.error('Failed to load Managers Report. Please try again.')
        }
    }

    const handleSendManagerReport = async () => {
        if (!perm.canEdit) return
        try {
            const res = await sendDeptMutation.mutateAsync({
                scheduleId: sessionId,
                subject: `Enrolled Staff ${session?.courseName ?? 'Training'}`,
                emailFrom: null,
                emailCc: null,
            })
            const { totalSent, totalFailed } = res.responseData ?? {}
            if (totalFailed > 0) {
                toast.warning(`Email sent: ${totalSent} success, ${totalFailed} failed.`)
            } else if (totalSent > 0) {
                toast.success(`Managers Report email sent successfully to ${totalSent} recipient(s).`)
            } else {
                toast.warning('No emails were sent. Check if department chiefs have email addresses configured.')
            }
            setShowManagerReport(false)
        } catch {
            toast.error('Failed to send Managers Report email. Please try again.')
        }
    }

    const handleInstructorReport = async () => {
        if (!perm.canEdit) return
        try {
            const html = await previewInstructorMutation.mutateAsync(sessionId)
            if (html) {
                setInstructorReportHtml(html)
                setShowInstructorReport(true)
            } else {
                toast.error('No report data returned from the server.')
            }
        } catch {
            toast.error('Failed to load Instructor Report. Please try again.')
        }
    }

    const handleSendInstructorReport = async () => {
        if (!perm.canEdit) return
        try {
            const res = await sendInstructorMutation.mutateAsync({
                scheduleId: sessionId,
                subject: `Instructor Assignment ${session?.courseName ?? 'Training'}`,
                emailFrom: null,
                emailCc: null,
            })
            const { totalSent, totalFailed } = res.responseData ?? {}
            if (totalFailed > 0) {
                toast.warning(`Email sent: ${totalSent} success, ${totalFailed} failed.`)
            } else if (totalSent > 0) {
                toast.success(`Instructor Report email sent successfully to ${totalSent} recipient(s).`)
            } else {
                toast.warning('No emails were sent. Check if instructors have email addresses configured.')
            }
            setShowInstructorReport(false)
        } catch {
            toast.error('Failed to send Instructor Report email. Please try again.')
        }
    }

    const handleStatusChange = async (status: any) => {
        if (!perm.canEdit) return
        if (status === 'Completed') {
            const ungradedStaff = enrolledStaff.filter(s => {
                const r = (s.result ?? '').toLowerCase()
                return r === 'pending' || r === ''
            })
            if (ungradedStaff.length > 0) {
                toast.warning(`There are ${ungradedStaff.length} staff member(s) without grading results. Please complete all grading before marking as Completed.`)
                return
            }
            if (evidences.length === 0) {
                setShowEvidenceModal(true)
                return
            }
        }

        // Find the status ID from master data
        const statusObj = trainingStatuses.find((s: any) => s.name === status)
        if (!statusObj) {
            toast.error('Status not found in master data.')
            return
        }

        try {
            await updateStatusMutation.mutateAsync({
                trainingScheduleId: sessionId,
                trainingDataStatusesId: statusObj.id,
            })
            setSessionStatus(status)
            toast.success(`Status updated to ${status}`)
        } catch {
            toast.error('Failed to update status. Please try again.')
        }
    }

    const handleUploadEvidence = (uploadedFiles: any[]) => {
        const mapped = uploadedFiles.map((f: any) => ({
            fileName: f.fileName ?? '',
            filePath: f.filePath ?? '',
            fileType: f.fileType ?? '',
            fileSize: f.fileSize ?? 0,
        }))
        setEvidences(prev => [...prev, ...mapped])
        setShowEvidenceModal(false)
        setSessionStatus('Completed')
    }

    const openCertificateModal = (staff?: StaffItem) => {
        if (!perm.canExport) return
        if (staff?.enrollmentId) {
            setCertEnrollmentId(staff.enrollmentId)
            setShowCertModal(true)
        } else {
            // Open "all certificates" modal
            setShowCertAllModal(true)
        }
    }

    const ALLOWED_NEXT_STATUS: Record<string, string[]> = {
        'Scheduled': ['Scheduled', 'Draft', 'Open Registration', 'Registration Closed', 'In Progress', 'Cancelled'],
        'Draft': ['Draft', 'Scheduled', 'Open Registration', 'Cancelled'],
        'Open Registration': ['Open Registration', 'Registration Closed', 'Cancelled'],
        'Registration Closed': ['Registration Closed', 'Open Registration', 'In Progress', 'Cancelled'],
        'In Progress': ['In Progress', 'Grading', 'Cancelled'],
        'Grading': ['Grading', 'Completed'],
        'Completed': ['Completed'],
        'Cancelled': ['Cancelled']
    }

    const isStatusDisabled = (targetStatus: string) => {
        if (!sessionStatus || !ALLOWED_NEXT_STATUS[sessionStatus]) return false;
        return !ALLOWED_NEXT_STATUS[sessionStatus].includes(targetStatus);
    }

    const cfg = STATUS_CONFIG[session?.status ?? 'Scheduled'] || STATUS_CONFIG.Scheduled
    const enrolledCount = enrolledTotal > 0 ? enrolledTotal : (session?.enrolled ?? 0)
    const pct = (session?.maxParticipants ?? 0) > 0 ? (enrolledCount / (session?.maxParticipants ?? 1)) * 100 : 0
    const slotsLeft = (session?.maxParticipants ?? 0) - enrolledCount
    const isFull = slotsLeft <= 0

    const getInitials = (name: string) => {
        const words = name.replace('Mr. ', '').replace('Ms. ', '').replace('Capt. ', '').replace('Eng. ', '').split(' ')
        return words[0] ? words[0][0] : '?'
    }

    // ── Mutations (React Query hooks) ────────────────────────────
    const enrollMutation = useEnrollStaff(sessionId)
    const unenrollMutation = useUnenrollStaff(sessionId)
    const sendEmailMutation = useSendEmailList(sessionId)
    const completeCertMutation = useCompleteCertificate(sessionId)

    const [enrollingId, setEnrollingId] = useState<string | null>(null)

    const handleEnroll = async (staff: StaffItem) => {
        if (!perm.canEdit) return
        if (isFull || sessionStatus !== 'Open Registration' || enrollingId) return;
        setEnrollingId(staff.id)

        try {
            await enrollMutation.mutateAsync({
                trainingScheduleId: sessionId,
                staffId: Number(staff.id),
                note: '',
                trainingEnrollmentActionStatusId: 1,
                trainingEnrollmentStatusId: 1,
            })
        } catch (err: any) {
            console.error('Enroll failed:', err)
            toast.error(err?.message || 'Failed to enroll staff')
        } finally {
            setEnrollingId(null)
        }
    }

    const [removingId, setRemovingId] = useState<string | null>(null)
    const [gradingId, setGradingId] = useState<string | null>(null)
    const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({})
    const [confirmRemoveStaff, setConfirmRemoveStaff] = useState<StaffItem | null>(null)

    const handleRemove = (staff: any) => {
        if (!perm.canEdit) return
        if (sessionStatus === 'Completed' || sessionStatus === 'Grading') return;
        setConfirmRemoveStaff(staff)
    }

    const confirmUnenroll = async () => {
        if (!perm.canEdit) return
        const staff = confirmRemoveStaff
        if (!staff) return
        setConfirmRemoveStaff(null)

        const enrollmentId = staff.enrollmentId
        if (!enrollmentId) {
            toast.error('Enrollment ID not found')
            return
        }

        setRemovingId(staff.id)
        try {
            await unenrollMutation.mutateAsync({ enrollmentId })
            setSelectedEnrolledIds(prev => {
                const next = new Set(prev)
                next.delete(staff.id)
                return next
            })
        } catch (err: any) {
            console.error('Unenroll failed:', err)
            toast.error(err?.message || 'Failed to remove staff')
        } finally {
            setRemovingId(null)
        }
    }

    const handleSubmitScore = async (staffId: string) => {
        if (!perm.canEdit) return
        const staff = enrolledStaff.find(s => s.id === staffId)
        if (!staff?.enrollmentId) return

        const rawScore = scoreInputs[staffId]
        if (rawScore === undefined || rawScore === '') {
            toast.error('Please enter a score before submitting.')
            return
        }
        const score = Number(rawScore)
        if (isNaN(score) || score < 0 || score > 100) {
            toast.error('Score must be between 0 and 100.')
            return
        }

        setGradingId(staffId)
        try {
            const res = await completeCertMutation.mutateAsync({
                enrollmentIds: [staff.enrollmentId],
                score,
            })
            if (!res.error) {
                toast.success(`Score ${score} submitted for ${staff.name || 'Staff'}`)
                // Clear the input after successful submission
                setScoreInputs(prev => {
                    const next = { ...prev }
                    delete next[staffId]
                    return next
                })
            } else {
                toast.error(res.error || 'Failed to submit score.')
            }
        } catch {
            toast.error('Failed to submit score. Please try again.')
        } finally {
            setGradingId(null)
        }
    }

    const handleSendAll = async () => {
        if (!perm.canEdit) return
        if (selectedEnrolledIds.size === 0) return
        const staffIdList = Array.from(selectedEnrolledIds).map(Number)

        try {
            const data = await sendEmailMutation.mutateAsync({
                scheduleId: sessionId,
                staffIdList,
                subject: `Confirmed Session - ${session?.courseName ?? 'Training Notification'}`,
                emailFrom: null,
                emailCc: null,
            })
            const sent = data?.totalSent ?? 0
            const failed = data?.totalFailed ?? 0
            if (failed > 0) {
                toast.warning(`Email sent: ${sent} success, ${failed} failed.`, {
                    description: data?.details?.filter((d) => !d.isSuccess).map((d) => d.errorMessage).join('\n') ?? ''
                })
            } else {
                toast.success(`Email sent successfully to ${sent} staff.`)
            }
            setSelectedEnrolledIds(new Set())
        } catch (err: any) {
            console.error('Send email failed:', err)
            toast.error(err?.message || 'Failed to send emails')
        }
    }

    const handleSendSingleEmail = async (staffId: number) => {
        try {
            const data = await sendEmailMutation.mutateAsync({
                scheduleId: sessionId,
                staffIdList: [staffId],
                subject: `Confirmed Session - ${session?.courseName ?? 'Training Notification'}`,
                emailFrom: null,
                emailCc: null,
            })
            const sent = data?.totalSent ?? 0
            const failed = data?.totalFailed ?? 0
            // Invalidate email log cache so the Log tab refreshes
            invalidateEmailLogs(sessionId, staffId)
            if (failed > 0) {
                toast.warning(`Email sent: ${sent} success, ${failed} failed.`)
            } else {
                toast.success(`Email sent successfully.`)
            }
        } catch (err: any) {
            console.error('Send single email failed:', err)
            toast.error(err?.message || 'Failed to send email')
        }
    }

    // ── Loading / Error states ──────────────────────────────────
    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                    <span className="text-sm text-muted-foreground">Loading session data...</span>
                </div>
            </div>
        )
    }

    if (fetchError || !session) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Card className="max-w-md w-full">
                    <CardContent className="flex flex-col items-center gap-3 py-8">
                        <AlertCircle className="w-10 h-10 text-red-500" />
                        <p className="text-sm font-semibold text-foreground">Failed to load session</p>
                        <p className="text-xs text-muted-foreground text-center">{fetchError || 'Session not found'}</p>
                        <button
                            onClick={() => router.back()}
                            className="mt-2 px-4 py-2 rounded-lg text-xs font-semibold text-primary border border-primary hover:bg-primary/5 transition-colors cursor-pointer"
                        >
                            Go Back
                        </button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="w-full min-w-0 overflow-x-clip">
            <Card className="w-full min-w-0 overflow-x-clip">
                <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <button
                            onClick={() => router.back()}
                            className="flex shrink-0 items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer border border-border bg-white"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span className="sm:hidden">Back</span>
                            <span className="hidden sm:inline">Back to Sessions</span>
                        </button>
                        <div className="hidden sm:block w-px h-6 bg-border" />
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-[10px] font-bold whitespace-nowrap text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                                {session.courseCode}
                            </span>
                            <span className={`text-[10px] font-bold whitespace-nowrap px-2 py-0.5 rounded-md ${sessionStatus === 'Completed' ? 'bg-emerald-100 text-emerald-700' :
                                sessionStatus === 'Cancelled' ? 'bg-red-100 text-red-700' :
                                    sessionStatus === 'Grading' ? 'bg-purple-100 text-purple-700' :
                                        sessionStatus === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                                            sessionStatus === 'Registration Closed' ? 'bg-amber-100 text-amber-700' :
                                                sessionStatus === 'Open Registration' ? 'bg-emerald-100 text-emerald-700' :
                                                    sessionStatus === 'Scheduled' ? 'bg-blue-100 text-blue-700' :
                                                        'bg-slate-100 text-slate-700'
                                }`}>
                                {sessionStatus}
                            </span>
                        </div>
                        <div className="flex w-full items-center gap-2 sm:w-auto sm:ml-auto" data-tour="qa.session.status-actions">
                            {sessionStatus === 'Completed' && (
                                (perm.canExport && (<button
                                    onClick={() => openCertificateModal()}
                                    className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary hover:bg-primary/5 transition-colors cursor-pointer bg-white"
                                >
                                    <Award className="w-3.5 h-3.5" />
                                    Issue Certificates
                                </button>))
                            )}
                            <div className="relative min-w-0 flex-1 sm:flex-none">
                                <select
                                    value={sessionStatus}
                                    onChange={(e) => handleStatusChange(e.target.value)}
                                    disabled={!perm.canEdit}
                                    className="w-full appearance-none pl-3 pr-8 py-1.5 rounded-lg text-xs font-semibold border border-border bg-white text-foreground transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
                                >
                                    {(() => {
                                        const defaultStatuses = [
                                            'Scheduled',
                                            'Draft',
                                            'Open Registration',
                                            'Registration Closed',
                                            'In Progress',
                                            'Grading',
                                            'Completed',
                                            'Cancelled',
                                        ]
                                        const options: string[] = trainingStatuses.length > 0
                                            ? trainingStatuses.map((s: any) => s.name)
                                            : [...defaultStatuses]
                                        if (sessionStatus && !options.includes(sessionStatus)) {
                                            options.unshift(sessionStatus)
                                        }
                                        return options.map((statusName) => (
                                            <option key={statusName} value={statusName} disabled={isStatusDisabled(statusName)}>
                                                {statusName}
                                            </option>
                                        ))
                                    })()}
                                </select>
                                <ChevronRight className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rotate-90 pointer-events-none text-current opacity-50" />
                            </div>
                        </div>
                    </div>
                    <CardTitle className="mt-2 text-base sm:text-xl leading-snug break-words">{session.courseName}</CardTitle>
                    <CardDescription className="text-xs sm:text-sm">Manage staff enrollment for this training session</CardDescription>
                </CardHeader>

                <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-4 sm:space-y-5 min-w-0">
                    <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-4 sm:gap-5">
                        {/* Left — Session Info */}
                        <div className="min-w-0 space-y-4">
                            {/* SessionInfoCard Replica */}
                            <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl border border-border p-4 sm:p-5 space-y-3 sm:space-y-4">
                                {/* Course Title & Status */}
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                                                {session.courseCode}
                                            </span>
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${sessionStatus === 'Completed' ? 'bg-emerald-100 text-emerald-700' :
                                                sessionStatus === 'Cancelled' ? 'bg-red-100 text-red-700' :
                                                    sessionStatus === 'Grading' ? 'bg-purple-100 text-purple-700' :
                                                        sessionStatus === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                                                            sessionStatus === 'Registration Closed' ? 'bg-amber-100 text-amber-700' :
                                                                sessionStatus === 'Open Registration' ? 'bg-emerald-100 text-emerald-700' :
                                                                    sessionStatus === 'Scheduled' ? 'bg-blue-100 text-blue-700' :
                                                                        'bg-slate-100 text-slate-700'
                                                }`}>
                                                {sessionStatus}
                                            </span>
                                        </div>
                                        <h3 className="text-sm font-bold text-foreground leading-snug">{session.courseName}</h3>
                                    </div>
                                </div>

                                {/* Info Grid */}
                                <div className="grid grid-cols-1 gap-3">
                                    <div className="flex items-center gap-2 text-xs">
                                        <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        <div>
                                            <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Date</span>
                                            <span className="text-foreground font-medium">
                                                {formatDate(session.dateStart)}
                                                {session.dateEnd !== session.dateStart && ` — ${formatDate(session.dateEnd)}`}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs">
                                        <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        <div>
                                            <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Time</span>
                                            <span className="text-foreground font-medium">{session.timeStart} – {session.timeEnd}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs">
                                        <GraduationCap className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        <div>
                                            <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Instructor</span>
                                            <span className="flex items-center gap-2 text-foreground font-medium">
                                                {session.instructor || <span className="text-muted-foreground italic">Not assigned</span>}
                                                {session.instructor && (
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                {perm.canEdit && (<button
                                                                    onClick={handleInstructorReport}
                                                                    disabled={previewInstructorMutation.isPending}
                                                                    className="p-1 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors border-none cursor-pointer flex items-center justify-center"
                                                                >
                                                                    {previewInstructorMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                                                                </button>)}
                                                            </TooltipTrigger>
                                                            <TooltipContent><p>Preview & Send Email to Instructor</p></TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                )}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Training Duration Info */}
                                    {(() => {
                                        const [sh, sm] = (session.timeStart || '09:00').split(':').map(Number)
                                        const [eh, em] = (session.timeEnd || '17:00').split(':').map(Number)
                                        const hoursPerDay = Math.max(0, Math.round(((eh + em / 60) - (sh + sm / 60)) * 100) / 100)
                                        let days = 1
                                        if (session.dateStart && session.dateEnd) {
                                            const s = new Date(session.dateStart)
                                            const e = new Date(session.dateEnd)
                                            days = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1)
                                        }
                                        const totalHours = Math.round(hoursPerDay * days * 100) / 100
                                        return (
                                            <div className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50">
                                                <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                                                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-blue-700 dark:text-blue-300">
                                                    <span><span className="font-semibold">{days}</span> training day{days !== 1 ? 's' : ''}</span>
                                                    <span><span className="font-semibold">{hoursPerDay}</span> hrs/day</span>
                                                    <span>Total: <span className="font-semibold">{session.totalHours || totalHours}</span> hrs</span>
                                                </div>
                                            </div>
                                        )
                                    })()}

                                    <div className="flex items-center gap-2 text-xs">
                                        {session.attendanceTypeName?.toLowerCase().includes('online') ? (
                                            <Video className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        ) : (
                                            <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        )}
                                        <div>
                                            <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Attendance Type</span>
                                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-md mt-0.5 ${session.attendanceTypeName?.toLowerCase().includes('online') ? 'bg-violet-50 text-violet-600' : 'bg-sky-50 text-sky-600'}`}>
                                                {session.attendanceTypeName || 'Onsite'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Venue */}
                                <div className="flex items-start gap-2 text-xs mt-1 overflow-hidden">
                                    <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                                    <div className="min-w-0 flex-1">
                                        <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Venue</span>
                                        <span className="text-foreground font-medium">{session.venue || '-'}</span>
                                    </div>
                                </div>

                                {/* Link URL */}
                                <div className="flex items-start gap-2 text-xs mt-1 overflow-hidden">
                                    <Link2 className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                                    <div className="min-w-0 flex-1">
                                        <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Link URL</span>
                                        {session.linkUrl ? (
                                            <a href={session.linkUrl} target="_blank" rel="noopener noreferrer"
                                                className="text-primary font-medium hover:underline block truncate">
                                                {session.linkUrl}
                                            </a>
                                        ) : (
                                            <span className="text-muted-foreground font-medium">-</span>
                                        )}
                                    </div>
                                </div>

                                {/* Link Materials */}
                                <div className="flex items-start gap-2 text-xs mt-1 overflow-hidden">
                                    <BookOpen className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                                    <div className="min-w-0 flex-1">
                                        <span className="text-muted-foreground/60 text-[9px] font-semibold uppercase block">Link Materials</span>
                                        {session.linkMaterials ? (
                                            <a href={session.linkMaterials} target="_blank" rel="noopener noreferrer"
                                                className="text-primary font-medium hover:underline block truncate">
                                                {session.linkMaterials}
                                            </a>
                                        ) : (
                                            <span className="text-muted-foreground font-medium">-</span>
                                        )}
                                    </div>
                                </div>

                                {/* Capacity Bar */}
                                <div className="space-y-2 pt-1" data-tour="qa.session.capacity">
                                    <div className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-1.5">
                                            <Users className="w-3.5 h-3.5 text-muted-foreground" />
                                            <span className="font-semibold text-foreground">Enrollment Capacity</span>
                                        </div>
                                        <span className={`text-xs font-bold ${isFull ? 'text-red-600' : slotsLeft <= 3 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                            {enrolledCount}/{session.maxParticipants}
                                            <span className="text-muted-foreground font-medium ml-1">
                                                ({isFull ? 'Full' : `${slotsLeft} slots left`})
                                            </span>
                                        </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-500 ${isFull ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                                                }`}
                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                        />
                                    </div>
                                </div>

                                {/* Course Objective */}
                                <div className="pt-2">
                                    <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Course Objective</h4>
                                    <div className="bg-blue-50/50 rounded-xl p-3 text-xs text-slate-600 leading-relaxed border border-blue-100 min-w-0 wrap-anywhere">
                                        {session.objective ? (
                                            <p className="whitespace-pre-line">{session.objective}</p>
                                        ) : (
                                            <p className="text-muted-foreground italic">No course objective specified</p>
                                        )}
                                    </div>
                                </div>

                                {/* Additional Note */}
                                <div className="pt-2">
                                    <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Additional Note <span className="normal-case font-normal text-muted-foreground">(optional)</span></h4>
                                    <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600 leading-relaxed border border-slate-100 [&_ul]:list-disc [&_ul]:ml-4 [&_ol]:list-decimal [&_ol]:ml-4 min-w-0 overflow-hidden wrap-anywhere **:max-w-full [&_pre]:whitespace-pre-wrap [&_img]:h-auto [&_table]:block [&_table]:overflow-x-auto">
                                        {session.note ? (
                                            <div dangerouslySetInnerHTML={{ __html: session.note }} />
                                        ) : (
                                            <p className="text-muted-foreground italic">No additional note</p>
                                        )}
                                    </div>
                                </div>

                                {/* Uploaded Evidence */}
                                {evidences.length > 0 && (
                                    <div className="pt-2">
                                        <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Attached Evidence</h4>
                                        <div className="space-y-2">
                                            {evidences.map((file, idx) => (
                                                <a
                                                    key={idx}
                                                    href={file.filePath}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.03)] group hover:shadow-md transition-shadow cursor-pointer no-underline"
                                                >
                                                    <div className="flex items-center gap-2.5 overflow-hidden">
                                                        <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                                                            <File className="w-4 h-4 text-primary" />
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-[11px] font-bold text-slate-700 truncate">{file.fileName}</span>
                                                            <span className="text-[9px] text-slate-400">{file.fileType}</span>
                                                        </div>
                                                    </div>
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Add Staff Panel */}
                            {sessionStatus === 'Open Registration' ? (
                                <div className="bg-white rounded-xl border border-border overflow-hidden">
                                    <div className="p-3 bg-slate-50/80 border-b border-border flex items-center gap-2" data-tour="qa.session.add-staff">
                                        <UserPlus className="w-4 h-4 text-primary" />
                                        <span className="text-xs font-bold text-foreground">Add Staff</span>
                                        <span className="text-[10px] text-muted-foreground ml-auto">
                                            {availableStaff.length} available
                                        </span>
                                    </div>

                                    {/* Search */}
                                    <div className="p-3 border-b border-border">
                                        <div className="relative">
                                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                            <input
                                                type="text"
                                                value={staffSearch}
                                                onChange={e => setStaffSearch(e.target.value)}
                                                placeholder="Search by name, ID or department..."
                                                disabled={isFull}
                                                className="w-full pl-8 pr-3 py-2 rounded-lg border border-border bg-white text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all disabled:opacity-60 disabled:bg-muted/30"
                                            />
                                        </div>
                                    </div>

                                    {/* Full Warning */}
                                    {isFull ? (
                                        <div className="mx-3 mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200">
                                            <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                            <span className="text-[11px] font-semibold text-red-700">Session is full. Cannot add more.</span>
                                        </div>
                                    ) : (
                                        <div className="max-h-[340px] overflow-y-auto">
                                            {isLoadingStaff ? (
                                                <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                                                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                                    <span>Loading available staff...</span>
                                                </div>
                                            ) : availableStaff.length === 0 ? (
                                                <div className="py-8 text-center text-xs text-muted-foreground">
                                                    No available staff found
                                                </div>
                                            ) : filteredAvailableStaff.length === 0 ? (
                                                <div className="py-8 text-center text-xs text-muted-foreground">
                                                    No staff found matching &quot;{staffSearch}&quot;
                                                </div>
                                            ) : (
                                                filteredAvailableStaff.map(staff => (
                                                    <div key={staff.id} className="flex items-center gap-3 px-3 py-2.5 border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors group">
                                                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-200 text-slate-600 text-[10px] font-bold shrink-0">
                                                            {getInitials(staff.name)}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <p className="text-xs font-semibold text-foreground truncate">{staff.name}</p>
                                                                {staff.expireStatus === 'Expired' && <span className="text-[9px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded-sm">Expired</span>}
                                                                {staff.expireStatus === 'Expiring Soon' && <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-sm">Expiring Soon</span>}
                                                                {staff.expireStatus === 'Require' && <span className="text-[9px] font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded-sm">Require</span>}
                                                            </div>
                                                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                                                                <span className="font-bold">{staff.code}</span>
                                                                {/* <span>·</span>
                                                                <span>{staff.license}</span> */}
                                                                {/* <span>·</span> */}
                                                                {/* <span className="truncate">{staff.dept}</span> */}
                                                            </div>
                                                        </div>
                                                        {perm.canEdit && (<button
                                                            onClick={() => handleEnroll(staff)}
                                                            disabled={enrollingId === staff.id}
                                                            className={`shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${enrollingId === staff.id ? 'bg-muted text-muted-foreground cursor-wait' : 'bg-primary/10 text-primary hover:bg-primary hover:text-white'}`}
                                                        >
                                                            {enrollingId === staff.id ? (
                                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <UserPlus className="w-3 h-3" />
                                                            )}
                                                            {enrollingId === staff.id ? 'Enrolling...' : 'Enroll'}
                                                        </button>)}
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="bg-slate-50 rounded-xl border border-border p-6 sm:p-8 text-center flex flex-col items-center justify-center h-[220px] sm:h-[300px]" data-tour="qa.session.add-staff">
                                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center border border-border mb-3 shadow-sm">
                                        <Lock className="w-5 h-5 text-muted-foreground" />
                                    </div>
                                    <p className="text-sm font-semibold text-foreground">{sessionStatus || 'Registration Closed'}</p>
                                    <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">Status must be "Open Registration" to add new staff members.</p>
                                </div>
                            )}
                        </div>

                        {/* Right — Enrolled Staff List */}
                        <div className="min-w-0 bg-white rounded-xl border border-border overflow-hidden">
                            <div className="p-3 sm:p-4 bg-slate-50/80 border-b border-border flex flex-col gap-3" data-tour="qa.session.enrolled-toolbar">
                                <div className="flex items-center gap-3">
                                    <Users className="w-4 h-4 text-primary shrink-0" />
                                    <span className="text-sm font-bold text-foreground whitespace-nowrap">Enrolled Staff</span>
                                    <span className="text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full shrink-0">
                                        {enrolledCount}
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="relative w-full sm:w-48">
                                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                                        <input
                                            type="text"
                                            value={enrolledSearch}
                                            onChange={e => setEnrolledSearch(e.target.value)}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter') {
                                                    setEnrolledPage(1)
                                                }
                                            }}
                                            placeholder="Search enrolled..."
                                            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-border bg-white text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all"
                                        />
                                    </div>
                                    <div className="ml-auto flex gap-1 items-center">
                                        {/* Send email notification */}
                                        {selectedEnrolledIds.size > 0 && (
                                            <TooltipProvider>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        {perm.canEdit && (<Button size="icon" className="relative" onClick={handleSendAll} disabled={sendEmailMutation.isPending}>
                                                            {sendEmailMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserRoundCog className="w-4 h-4" />}
                                                            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm border border-white">
                                                                {selectedEnrolledIds.size}
                                                            </span>
                                                        </Button>)}
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>Send Registration Reminder</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        )}
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    {perm.canEdit && (<Button size="icon" color="primary" onClick={handleManagerReport} disabled={previewDeptMutation.isPending} className="cursor-pointer">
                                                        {previewDeptMutation.isPending ? (
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                        ) : (
                                                            <Mail className="w-4 h-4" />
                                                        )}
                                                        {/* Managers Report */}
                                                    </Button>)}
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Send Report to Managers</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    {perm.canExport && (<Button size="icon" color="secondary" onClick={() => setShowPrintModal(true)} className='cursor-pointer transition-all duration-200 hover:scale-120'>
                                                        <Printer className="w-4 h-4" />
                                                    </Button>)}
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p>Print Attendance Form</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                </div>
                            </div>

                            <div className="max-h-[500px] overflow-auto">
                                <table className="w-full border-collapse" style={{ minWidth: 780 }}>
                                    <thead data-tour="qa.session.enrolled-table">
                                        <tr className="bg-slate-50 text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border sticky top-0 z-20">
                                            <th className="sticky left-0 z-30 bg-slate-50 w-[48px] min-w-[48px] px-0 py-2.5 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={enrolledStaff.length > 0 && selectedEnrolledIds.size === enrolledStaff.length}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setSelectedEnrolledIds(new Set(enrolledStaff.map(s => s.id)))
                                                        } else {
                                                            setSelectedEnrolledIds(new Set())
                                                        }
                                                    }}
                                                    className="w-3.5 h-3.5 rounded border-border cursor-pointer accent-primary"
                                                />
                                            </th>
                                            <th className="sticky left-[48px] z-30 bg-slate-50 px-2 py-2.5 text-left min-w-[120px] sm:min-w-[150px]">Employee Name</th>
                                            <th className="px-2 py-2.5 text-left w-[120px]">License</th>
                                            <th className="px-2 py-2.5 text-left w-[130px]">Department</th>
                                            <th className="px-2 py-2.5 text-left w-[110px]">Status</th>
                                            <th className="px-2 py-2.5 text-left w-[100px]">Result</th>
                                            <th className="px-2 py-2.5 text-center w-[70px]">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {isLoadingEnrolled ? (
                                            <tr>
                                                <td colSpan={7} className="p-12 text-center">
                                                    <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto mb-2" />
                                                    <p className="text-xs text-muted-foreground">Loading enrolled staff...</p>
                                                </td>
                                            </tr>
                                        ) : enrolledStaff.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} className="p-12 text-center">
                                                    <Users className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                                                    <p className="text-xs text-muted-foreground">
                                                        {enrolledSearch ? 'No matching enrolled staff' : 'No staff enrolled yet. Add staff from the left panel.'}
                                                    </p>
                                                </td>
                                            </tr>
                                        ) : (
                                            enrolledStaff.map((staff, idx) => (
                                                <tr
                                                    key={staff.id + '-' + idx}
                                                    className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-muted/10'}`}
                                                >
                                                    <td className="sticky left-0 z-10 bg-white w-[48px] min-w-[48px] px-0 py-3 text-center align-middle">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedEnrolledIds.has(staff.id)}
                                                            onChange={(e) => {
                                                                setSelectedEnrolledIds(prev => {
                                                                    const next = new Set(prev)
                                                                    if (e.target.checked) {
                                                                        next.add(staff.id)
                                                                    } else {
                                                                        next.delete(staff.id)
                                                                    }
                                                                    return next
                                                                })
                                                            }}
                                                            className="w-3.5 h-3.5 rounded border-border cursor-pointer accent-primary"
                                                        />
                                                    </td>
                                                    <td className="sticky left-[48px] z-10 bg-white px-2 py-3 align-middle">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <button type="button" title={`${staff.name} (${staff.code})`} className="min-w-0 text-left w-full bg-transparent border-none p-0 cursor-default outline-none">
                                                                        <p className="text-xs font-semibold text-foreground truncate">{staff.name}</p>
                                                                        <p className="text-[10px] text-slate-400 font-bold truncate">{staff.code}</p>
                                                                    </button>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top">
                                                                    <p>{staff.name}</p>
                                                                    <p className="text-muted-foreground">{staff.code}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </td>
                                                    <td className="px-2 py-3 align-middle">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <button type="button" title={staff.license} className="w-full text-left bg-transparent border-none p-0 cursor-default outline-none text-xs font-semibold text-foreground block">
                                                                        {staff.license.split('\n').map((line, i) => (
                                                                            <span key={i} className="block truncate">{line}</span>
                                                                        ))}
                                                                    </button>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top">
                                                                    {staff.license.split('\n').map((line, i) => (
                                                                        <p key={i}>{line}</p>
                                                                    ))}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </td>
                                                    <td className="px-2 py-3 align-middle">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <button type="button" title={staff.dept} className="w-full text-left bg-transparent border-none p-0 cursor-default outline-none text-[11px] text-muted-foreground font-medium truncate block">
                                                                        {staff.dept}
                                                                    </button>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top">
                                                                    <p>{staff.dept}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </td>
                                                    <td className="px-2 py-3 align-middle">
                                                        <span
                                                            className="inline-flex items-center gap-1 w-fit px-1.5 py-0.5 rounded text-[9px] font-bold capitalize"
                                                            style={{ background: '#dbeafe', color: '#1e40af' }}
                                                        >
                                                            <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#3b82f6' }} />
                                                            {staff.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-2 py-3 align-middle">
                                                        {sessionStatus === 'Grading' ? (
                                                            gradingId === staff.id ? (
                                                                <div className="flex items-center justify-center w-full">
                                                                    <Loader2 className="w-4 h-4 text-primary animate-spin" />
                                                                </div>
                                                            ) : staff.result === 'Pending' ? (
                                                                <div className="flex items-center gap-1">
                                                                    <input
                                                                        type="number"
                                                                        min={0}
                                                                        max={100}
                                                                        step="any"
                                                                        placeholder="Score"
                                                                        value={scoreInputs[staff.id] ?? ''}
                                                                        onChange={(e) => {
                                                                            const val = e.target.value
                                                                            if (val === '' || (Number(val) >= 0 && Number(val) <= 100)) {
                                                                                setScoreInputs(prev => ({ ...prev, [staff.id]: val }))
                                                                            }
                                                                        }}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter') {
                                                                                handleSubmitScore(staff.id)
                                                                            }
                                                                        }}
                                                                        disabled={gradingId !== null}
                                                                        className={`w-[60px] px-1.5 py-1 text-[11px] font-semibold text-center rounded-md border border-border bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${gradingId !== null ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                    />
                                                                    {perm.canEdit && (<button
                                                                        onClick={() => handleSubmitScore(staff.id)}
                                                                        disabled={gradingId !== null || !scoreInputs[staff.id]}
                                                                        className={`p-1 rounded-md transition-colors border-none cursor-pointer ${gradingId !== null || !scoreInputs[staff.id] ? 'text-slate-300 bg-transparent cursor-not-allowed' : 'text-emerald-600 hover:bg-emerald-50 bg-transparent'}`}
                                                                        title="Submit Score"
                                                                    >
                                                                        <CheckCircle className="w-4 h-4" />
                                                                    </button>)}
                                                                </div>
                                                            ) : (
                                                                <span className={`px-2 py-1 text-[10px] font-bold rounded-md ${staff.result === 'Pass' || staff.result === 'Passed' ? 'bg-emerald-100 text-emerald-700' : staff.result === 'Fail' || staff.result === 'Failed' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                    {staff.result}
                                                                </span>
                                                            )
                                                        ) : sessionStatus === 'Completed' ? (
                                                            <span className={`px-2 py-1 text-[10px] font-bold rounded-md ${staff.result === 'Pass' || staff.result === 'Passed' ? 'bg-emerald-100 text-emerald-700' : staff.result === 'Fail' || staff.result === 'Failed' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                {staff.result}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] text-muted-foreground italic px-2 py-1 bg-slate-100 rounded-md border border-border" title="Score can be entered during Grading">
                                                                {staff.result === 'Pending' ? 'Pending' : staff.result}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-2 py-3 align-middle">
                                                        <div className="flex items-center justify-center gap-1">
                                                            {sessionStatus === 'Completed' && (staff.result === 'Pass' || staff.result === 'Passed') && (
                                                                (perm.canExport && (<button
                                                                    onClick={() => openCertificateModal(staff)}
                                                                    className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer border-none bg-transparent"
                                                                    title="Issue Certificate"
                                                                >
                                                                    <Award className="w-4 h-4" />
                                                                </button>))
                                                            )}
                                                            {perm.canEdit && (<button
                                                                className="relative p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer border-none bg-transparent"
                                                                title="Send Email"
                                                                onClick={() => {
                                                                    setEmailPreviewStaff(staff)
                                                                }}
                                                            >
                                                                <Mail className="w-4 h-4" />
                                                                {staff.emailCount > 0 && (
                                                                    <Badge color="primary" className="absolute -top-2 -right-2 h-4 w-4 p-0 flex items-center justify-center rounded-full text-[10px]">
                                                                        {staff.emailCount}
                                                                    </Badge>
                                                                )}
                                                            </button>)}
                                                            {perm.canEdit && (<button
                                                                onClick={() => handleRemove(staff)}
                                                                disabled={staff.status !== 'Draft' || removingId === staff.id}
                                                                className={`p-1.5 rounded-lg transition-colors border-none bg-transparent ${staff.status !== 'Draft' || removingId === staff.id ? 'text-slate-300 cursor-not-allowed' : 'text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer'}`}
                                                                title={staff.status !== 'Draft' ? 'Can only remove staff with Draft status' : 'Remove Staff'}
                                                            >
                                                                {removingId === staff.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                                            </button>)}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination */}
                            {enrolledTotal > enrolledPerPage && (
                                <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-slate-50/50">
                                    <span className="text-[11px] text-muted-foreground">
                                        Showing {((enrolledPage - 1) * enrolledPerPage) + 1}–{Math.min(enrolledPage * enrolledPerPage, enrolledTotal)} of {enrolledTotal}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => setEnrolledPage(p => Math.max(1, p - 1))}
                                            disabled={enrolledPage <= 1}
                                            className={`p-1.5 rounded-lg text-xs font-semibold transition-colors border-none ${enrolledPage <= 1 ? 'text-slate-300 cursor-not-allowed bg-transparent' : 'text-foreground hover:bg-muted cursor-pointer bg-transparent'}`}
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                        <span className="text-[11px] font-bold text-foreground px-2">
                                            {enrolledPage} / {Math.ceil(enrolledTotal / enrolledPerPage)}
                                        </span>
                                        <button
                                            onClick={() => setEnrolledPage(p => Math.min(Math.ceil(enrolledTotal / enrolledPerPage), p + 1))}
                                            disabled={enrolledPage >= Math.ceil(enrolledTotal / enrolledPerPage)}
                                            className={`p-1.5 rounded-lg text-xs font-semibold transition-colors border-none ${enrolledPage >= Math.ceil(enrolledTotal / enrolledPerPage) ? 'text-slate-300 cursor-not-allowed bg-transparent' : 'text-foreground hover:bg-muted cursor-pointer bg-transparent'}`}
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <PrintAttendanceModal
                isOpen={showPrintModal}
                onClose={() => setShowPrintModal(false)}
                scheduleId={sessionId}
                dateStart={session?.dateStart}
                dateEnd={session?.dateEnd}
                timeStart={session?.timeStart}
                timeEnd={session?.timeEnd}
            />
            <EvidenceUploadModal
                isOpen={showEvidenceModal}
                onClose={() => setShowEvidenceModal(false)}
                scheduleId={sessionId}
                completedStatusId={trainingStatuses.find((s: any) => s.name === 'Completed')?.id ?? null}
                onUploadSuccess={handleUploadEvidence}
            />
            <CertificateModal
                isOpen={showCertModal}
                onClose={() => { setShowCertModal(false); setCertEnrollmentId(null) }}
                enrollmentId={certEnrollmentId}
                instructorName={session?.instructor ?? ''}
            />
            <CertificateAllModal
                isOpen={showCertAllModal}
                onClose={() => setShowCertAllModal(false)}
                enrollmentIds={enrolledStaff.filter(s => s.enrollmentId).map(s => s.enrollmentId!)}
                instructorName={session?.instructor ?? ''}
            />

            {/* Unenroll Confirmation Modal */}
            <AlertDialog open={!!confirmRemoveStaff} onOpenChange={(open) => { if (!open) setConfirmRemoveStaff(null) }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove Staff</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to remove <span className="font-semibold text-foreground">{confirmRemoveStaff?.name}</span> from this training session? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmUnenroll} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Remove
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Email Preview Dialog */}
            {emailPreviewStaff && (
                <EmailPreviewDialog
                    isOpen={!!emailPreviewStaff}
                    onClose={() => setEmailPreviewStaff(null)}
                    staff={emailPreviewStaff}
                    scheduleId={sessionId}
                    onSend={handleSendSingleEmail}
                    isSending={sendEmailMutation.isPending}
                    sessionStatus={sessionStatus}
                />
            )}

            {/* Managers Report Preview Dialog */}
            <Dialog open={showManagerReport} onOpenChange={(open) => { if (!open) setShowManagerReport(false) }}>
                <DialogContent size="lg" className="p-0 gap-0 overflow-hidden min-h-[90vh] max-h-[90vh] flex flex-col">
                    <DialogHeader className="px-6 pt-5 pb-4 border-b border-border">
                        <DialogTitle className="flex items-center gap-2 text-base">
                            <Mail className="w-4 h-4 text-primary" />
                            Managers Report Preview
                        </DialogTitle>
                    </DialogHeader>
                    <div className="flex-1 min-h-0 px-6 pt-2 pb-6 flex flex-col">
                        <Tabs defaultValue="preview" className="flex-1 flex flex-col min-h-0">
                            <TabsList className="mb-4 w-fit bg-slate-100/50 p-1">
                                <TabsTrigger value="preview" className="text-xs flex items-center gap-1.5 rounded-md px-3">
                                    <Eye className="w-3.5 h-3.5" />
                                    Preview
                                </TabsTrigger>
                                <TabsTrigger value="log" className="text-xs flex items-center gap-1.5 rounded-md px-3">
                                    <FileText className="w-3.5 h-3.5" />
                                    Log
                                    {deptEmailLogs && deptEmailLogs.length > 0 && (
                                        <span className="ml-0.5 bg-slate-200/70 text-slate-600 px-1.5 py-0.5 rounded-full text-[10px] font-semibold">{deptEmailLogs.length}</span>
                                    )}
                                </TabsTrigger>
                            </TabsList>
                            <TabsContent value="preview" className="flex-1 min-h-0 m-0 data-[state=active]:flex flex-col">
                                <iframe
                                    srcDoc={managerReportHtml}
                                    className="flex-1 w-full border border-border rounded-xl bg-white"
                                    sandbox="allow-same-origin"
                                    title="Managers Report Preview"
                                />
                            </TabsContent>
                            <TabsContent value="log" className="flex-1 min-h-0 m-0 data-[state=active]:flex flex-col overflow-auto bg-white border border-border rounded-xl p-4">
                                {isLoadingDeptEmailLogs ? (
                                    <div className="flex flex-col items-center justify-center p-8">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                                        <p className="text-xs text-muted-foreground">Loading logs...</p>
                                    </div>
                                ) : !deptEmailLogs || deptEmailLogs.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center p-8">
                                        <p className="text-xs text-muted-foreground">No email logs found.</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {deptEmailLogs.map((log) => (
                                            <div key={log.id} className={`border rounded-xl p-4 flex flex-col gap-2 relative ${log.isSuccess ? 'bg-emerald-50/30 border-emerald-100' : 'bg-red-50/30 border-red-100'}`}>
                                                <div className="flex justify-between items-start">
                                                    <div className={`flex items-center gap-2 font-semibold text-sm ${log.isSuccess ? 'text-emerald-600' : 'text-red-600'}`}>
                                                        {log.isSuccess ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                                        {log.isSuccess ? 'Sent Successfully' : 'Failed'}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground font-medium mt-0.5">
                                                        {new Date(log.sentDate).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                    </div>
                                                </div>
                                                <div className="text-xs flex flex-col gap-1 mt-1 text-slate-600">
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">To:</span> <span className="text-slate-700">{log.emailTo || '-'}</span></div>
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">From:</span> <span className="text-slate-700">{log.emailFrom || 'mcc@sams.aero'}</span></div>
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">Subject:</span> <span className="text-slate-700">{log.subject}</span></div>
                                                </div>
                                                {!log.isSuccess && log.errorMessage && (
                                                    <div className="mt-2 text-[11px] text-red-600 bg-red-100/50 p-2.5 rounded-lg border border-red-100">
                                                        <span className="font-semibold block mb-0.5">Error message:</span>
                                                        <span className="whitespace-pre-wrap">{log.errorMessage}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </TabsContent>
                        </Tabs>
                    </div>
                    <div className="px-6 py-4 border-t border-border bg-slate-50/50 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setShowManagerReport(false)} className="text-xs">
                            Close
                        </Button>
                        <Button size="sm" onClick={handleSendManagerReport} disabled={sendDeptMutation.isPending} className="text-xs gap-1.5">
                            {sendDeptMutation.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Mail className="w-3.5 h-3.5" />
                            )}
                            {sendDeptMutation.isPending ? 'Sending...' : 'Send Report'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Instructor Report Preview Dialog */}
            <Dialog open={showInstructorReport} onOpenChange={(open) => { if (!open) setShowInstructorReport(false) }}>
                <DialogContent size="lg" className="p-0 gap-0 overflow-hidden min-h-[90vh] max-h-[90vh] flex flex-col">
                    <DialogHeader className="px-6 pt-5 pb-4 border-b border-border">
                        <DialogTitle className="flex items-center gap-2 text-base">
                            <Mail className="w-4 h-4 text-primary" />
                            Instructor Notification Preview
                        </DialogTitle>
                    </DialogHeader>
                    <div className="flex-1 min-h-0 px-6 pt-2 pb-6 flex flex-col">
                        <Tabs defaultValue="preview" className="flex-1 flex flex-col min-h-0">
                            <TabsList className="mb-4 w-fit bg-slate-100/50 p-1">
                                <TabsTrigger value="preview" className="text-xs flex items-center gap-1.5 rounded-md px-3">
                                    <Eye className="w-3.5 h-3.5" />
                                    Preview
                                </TabsTrigger>
                                <TabsTrigger value="log" className="text-xs flex items-center gap-1.5 rounded-md px-3">
                                    <FileText className="w-3.5 h-3.5" />
                                    Log
                                    {instructorEmailLogs && instructorEmailLogs.length > 0 && (
                                        <span className="ml-0.5 bg-slate-200/70 text-slate-600 px-1.5 py-0.5 rounded-full text-[10px] font-semibold">{instructorEmailLogs.length}</span>
                                    )}
                                </TabsTrigger>
                            </TabsList>
                            <TabsContent value="preview" className="flex-1 min-h-0 m-0 data-[state=active]:flex flex-col">
                                <iframe
                                    srcDoc={instructorReportHtml}
                                    className="flex-1 w-full border border-border rounded-xl bg-white"
                                    sandbox="allow-same-origin"
                                    title="Instructor Notification Preview"
                                />
                            </TabsContent>
                            <TabsContent value="log" className="flex-1 min-h-0 m-0 data-[state=active]:flex flex-col overflow-auto bg-white border border-border rounded-xl p-4">
                                {isLoadingInstructorEmailLogs ? (
                                    <div className="flex flex-col items-center justify-center p-8">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                                        <p className="text-xs text-muted-foreground">Loading logs...</p>
                                    </div>
                                ) : !instructorEmailLogs || instructorEmailLogs.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center p-8">
                                        <p className="text-xs text-muted-foreground">No email logs found.</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {instructorEmailLogs.map((log) => (
                                            <div key={log.id} className={`border rounded-xl p-4 flex flex-col gap-2 relative ${log.isSuccess ? 'bg-emerald-50/30 border-emerald-100' : 'bg-red-50/30 border-red-100'}`}>
                                                <div className="flex justify-between items-start">
                                                    <div className={`flex items-center gap-2 font-semibold text-sm ${log.isSuccess ? 'text-emerald-600' : 'text-red-600'}`}>
                                                        {log.isSuccess ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                                        {log.isSuccess ? 'Sent Successfully' : 'Failed'}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground font-medium mt-0.5">
                                                        {new Date(log.sentDate).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                    </div>
                                                </div>
                                                <div className="text-xs flex flex-col gap-1 mt-1 text-slate-600">
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">To:</span> <span className="text-slate-700">{log.emailTo || '-'}</span></div>
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">From:</span> <span className="text-slate-700">{log.emailFrom || 'mcc@sams.aero'}</span></div>
                                                    <div><span className="font-medium text-slate-400 w-[60px] inline-block">Subject:</span> <span className="text-slate-700">{log.subject}</span></div>
                                                </div>
                                                {!log.isSuccess && log.errorMessage && (
                                                    <div className="mt-2 text-[11px] text-red-600 bg-red-100/50 p-2.5 rounded-lg border border-red-100">
                                                        <span className="font-semibold block mb-0.5">Error message:</span>
                                                        <span className="whitespace-pre-wrap">{log.errorMessage}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </TabsContent>
                        </Tabs>
                    </div>
                    <div className="px-6 py-4 border-t border-border bg-slate-50/50 flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setShowInstructorReport(false)} className="text-xs">
                            Close
                        </Button>
                        <Button size="sm" onClick={handleSendInstructorReport} disabled={sendInstructorMutation.isPending} className="text-xs gap-1.5">
                            {sendInstructorMutation.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Mail className="w-3.5 h-3.5" />
                            )}
                            {sendInstructorMutation.isPending ? 'Sending...' : 'Send Notification'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
