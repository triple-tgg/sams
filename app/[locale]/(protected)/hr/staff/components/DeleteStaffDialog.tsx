'use client'

import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useDeleteStaff } from '@/lib/api/hooks/useQAStaffManagement'
import { useReduxAuth } from '@/lib/api/hooks/useReduxAuth'
import { useMenuPermission } from '@/hooks/use-menu-permission'
import { MENU } from '@/lib/permission-codes'

export interface DeleteStaffTarget {
    id: number
    /** Employee ID shown before the name, when known. */
    code?: string | null
    name: string
}

interface DeleteStaffDialogProps {
    /** The staff member to delete; null keeps the dialog closed. */
    target: DeleteStaffTarget | null
    onClose: () => void
    /** Called after the API confirms the delete. */
    onDeleted?: () => void
}

/**
 * Confirm dialog that deletes a staff member (POST /master/staff-management/delete).
 * Needs HR_STAFF canDelete; without it the confirm does nothing.
 */
export function DeleteStaffDialog({ target, onClose, onDeleted }: DeleteStaffDialogProps) {
    const perm = useMenuPermission(MENU.HR_STAFF)
    const { getUserName } = useReduxAuth()
    const { mutate: deleteStaffMutation, isPending: isDeleting } = useDeleteStaff()

    const handleDelete = () => {
        if (!target || !perm.canDelete) return
        deleteStaffMutation(
            { id: target.id, userName: getUserName() || 'system' },
            {
                onSuccess: (res) => {
                    if (res?.error) {
                        toast.error(res.error || 'Failed to delete staff')
                        return
                    }
                    toast.success('Staff deleted successfully')
                    onClose()
                    onDeleted?.()
                },
                onError: (err) => {
                    toast.error(err.message || 'Failed to delete staff')
                },
            },
        )
    }

    return (
        <AlertDialog
            open={!!target}
            onOpenChange={(open) => {
                if (!open && !isDeleting) onClose()
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete Staff</AlertDialogTitle>
                    <AlertDialogDescription>
                        Are you sure you want to delete{' '}
                        <strong>
                            {target?.code ? `${target.code} · ` : ''}
                            {target?.name}
                        </strong>
                        ? This action cannot be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={(e) => {
                            e.preventDefault()
                            handleDelete()
                        }}
                        disabled={isDeleting}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                        {isDeleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        {isDeleting ? 'Deleting...' : 'Delete'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
