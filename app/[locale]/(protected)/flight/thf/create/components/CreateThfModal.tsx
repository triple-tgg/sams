'use client'

import React, { useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import ModalStepWrapper from './modal-step-wrapper'
import FlightStep from './FlightStep'
import ServicesStep from './ServicesStep'
import PartsAndToolsStep from './PartsAndToolsStep'
import AttachFileStep from './AttachFile'
import PreviewStep from './PreviewStep'
import EquipmentStep from './EquipmentStep'
import { useCreateThfModalController } from './useCreateThfModalController'
import { getThfRevisionRequest, rememberThfRevisionRequest, type RememberedThfRevisionRequest } from '@/lib/utils/thfStatus'
import type { FlightItem } from '@/lib/api/flight/filghtlist.interface'

const steps = [
    { label: 'Flight Info', step: 1, description: 'Flight Details' },
    { label: 'Services', step: 2, description: 'Service Recording' },
    { label: 'Equipment', step: 3, description: 'Equipment Usage' },
    { label: 'Parts & Tools', step: 4, description: 'Parts & Tools Management' },
    { label: 'Preview', step: 5, description: 'Review your entries' },
    { label: 'Attach File', step: 6, description: 'Supporting Documents' },
]

interface CreateThfModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    flightInfosId: number | null
    /** The Flight List row the form was opened from. Its revision workflow fields are used until the flight detail has loaded. */
    listRow?: FlightItem
    onClose?: () => void
}

const CreateThfModal: React.FC<CreateThfModalProps> = ({
    open,
    onOpenChange,
    flightInfosId,
    listRow,
    onClose
}) => {
    // Separation of Concerns: Logic extracted to hook
    const { flightDataState, options } = useCreateThfModalController({ flightInfosId, open })

    // Determine if this is an Edit (existing THF) vs New (no THF yet)
    // We use isInitialCreationMode to prevent the modal from switching to 'Edit' mode
    // midway through the process if step 1 is saved and lineMaintenanceData is created.
    const isEdit = flightDataState.isInitialCreationMode !== true &&
        (flightDataState.isInitialCreationMode === false || (flightDataState.rawFlightData ? flightDataState.rawFlightData.state !== 'plan' : false))
    const title = isEdit ? 'Edit THF' : 'New THF'
    const currentRevisionRequest = getThfRevisionRequest(
        flightDataState.lineMaintenanceData,
        listRow ?? flightDataState.rawFlightData,
    )
    // The request stays on the form until it closes, even after a save has ended it on the server
    const [rememberedRevision, setRememberedRevision] = useState<RememberedThfRevisionRequest | null>(null)
    const nextRememberedRevision = rememberThfRevisionRequest(rememberedRevision, {
        isOpen: open,
        flightInfosId,
        isDetailLoaded: !!flightDataState.rawFlightData,
        request: currentRevisionRequest,
    })
    if (nextRememberedRevision !== rememberedRevision) setRememberedRevision(nextRememberedRevision)
    const revisionRequest = currentRevisionRequest ?? nextRememberedRevision?.request ?? null
    const status = revisionRequest ? 'revision required' : flightDataState.rawFlightData?.state ?? undefined
    const canNavigate = isEdit

    // Used by the close button and by Escape: onClose drops the flight id, so the next open reloads the THF
    const handleClose = () => {
        onOpenChange(false)
        onClose?.()
    }

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : handleClose())}>
            <DialogContent
                hideClose
                size="full"
                className="w-full h-dvh max-w-none max-h-dvh rounded-none p-0 border-0 bg-transparent shadow-none gap-0"
                onInteractOutside={(e) => {
                    e.preventDefault()
                }}
            >
                <DialogTitle className="sr-only">{title}</DialogTitle>
                <ModalStepWrapper
                    steps={steps}
                    title={title}
                    status={status}
                    onClose={handleClose}
                    canNavigate={canNavigate}
                    revisionRequest={revisionRequest}
                >
                    {/* Step 1: Flight */}
                    <FlightStep
                        flightInfosId={flightInfosId}
                        flightData={flightDataState.rawFlightData}
                        formData={flightDataState.data}
                        loading={flightDataState.loading}
                        flightError={flightDataState.error}
                    />

                    {/* Step 2: Services */}
                    <ServicesStep
                        flightInfosId={flightInfosId}
                        flightError={flightDataState.error}
                        loading={flightDataState.loading}
                        formData={flightDataState.data}
                        initialData={flightDataState.fullData}
                        thfNumber={flightDataState.lineMaintenanceData?.thfNumber || ''}
                        lineMaintenanceId={flightDataState.lineMaintenanceData?.id || null}
                        isInitialCreationMode={flightDataState.isInitialCreationMode || false}
                    />

                    {/* Step 3: Equipment */}
                    <EquipmentStep
                        flightInfosId={flightInfosId}
                        lineMaintenanceId={flightDataState.lineMaintenanceData?.id || null}
                        initialData={flightDataState.equipmentData}
                        infoData={flightDataState.data}
                    />

                    {/* Step 4: Parts & Tools */}
                    <PartsAndToolsStep
                        flightError={flightDataState.error}
                        loading={flightDataState.loading}
                        flightInfosId={flightInfosId}
                        lineMaintenanceId={flightDataState.lineMaintenanceData?.id || null}
                        initialData={flightDataState.fullData}
                        infoData={flightDataState.data}
                    />

                    {/* Step 5: Preview */}
                    <PreviewStep
                        flightInfosId={flightInfosId}
                    />

                    {/* Step 6: Attach File */}
                    <AttachFileStep
                        thfNumber={flightDataState.lineMaintenanceData?.thfNumber || ''}
                        lineMaintenanceId={flightDataState.lineMaintenanceData?.id || null}
                        flightInfosId={flightInfosId}
                        flightError={flightDataState.error}
                        loading={flightDataState.loading}
                        initialData={flightDataState.fullData}
                        isRevision={!!revisionRequest}
                    />
                </ModalStepWrapper>
            </DialogContent>
        </Dialog>
    )
}

export default CreateThfModal
