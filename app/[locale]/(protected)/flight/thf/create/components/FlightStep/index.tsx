'use client'

import { useForm, FieldErrors, Controller } from 'react-hook-form'
import { useEffect, useRef, useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouteStationCheck } from "@/hooks/use-route-station-check";
import { useFlightDateTimeFields } from '@/hooks/use-flight-datetime-fields'
import { getOrderErrorField } from '@/lib/flight-datetime-validation'

import { useStep } from '../step-context'
import { Separator } from '@/components/ui/separator'
import { FormActions } from '../shared'

// Local imports
import type { Step1FormInputs } from './types'
import { flightFormSchema } from './schema'
import { getDefaultValues, sanitizeFormData, sendTime } from './utils'
import { SelectField, InputField, TextareaField, DateTimeField } from './FormFields'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CreatableRouteSelect } from '@/components/ui/creatable-route-select'
import { FlightFormData } from '@/lib/api/hooks/uselineMaintenancesQueryThfByFlightId'
import { Flight } from '@/lib/api/lineMaintenances/flight/getlineMaintenancesThfByFlightId'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select as ShadSelect,
  SelectContent as ShadSelectContent,
  SelectItem as ShadSelectItem,
  SelectTrigger as ShadSelectTrigger,
  SelectValue as ShadSelectValue,
} from '@/components/ui/select'

// Hooks
import { useAirlineOptions } from '@/lib/api/hooks/useAirlines'
import { useStationsOptions } from '@/lib/api/hooks/useStations'
import { useAircraftTypes } from '@/lib/api/hooks/useAircraftTypes'
import { useStatusOptions } from '@/lib/api/hooks/useStatus'
import { usePushThf } from '@/lib/api/hooks/usePushThf'
import { PushThfRequest } from '@/lib/api/lineMaintenances/flight-thf/pushThf'
import { combineToUtcDatetime } from '@/lib/utils/flightDatetime'
import { convertDateToBackend } from '@/lib/utils/formatPicker'
import { useCombinations } from '@/lib/api/master/aircraft-engine/aircraftEngine.hooks'
import { useFlightAircraftTypeOptions } from '@/lib/api/hooks/useFlightAircraftTypeOptions'
import type { AircraftEngineCombination } from '@/lib/api/master/aircraft-engine/aircraftEngine.types'

interface FlightStepProps {
  flightInfosId: number | null;
  flightData: Flight | null;
  formData: FlightFormData | null;
  loading: boolean;
  flightError: Error | null;
}

const FlightStep = (props: FlightStepProps) => {
  const router = useRouter()
  const { goNext, onSave, isModal, closeModal, setSubmitHandler, setIsSubmitting, fixTargets, setFixTargets } = useStep()

  // Data Hooks
  const { options: customerOptions, isLoading: loadingAirlines, error: airlinesError, usingFallback: airlinesUsingFallback } = useAirlineOptions()
  const { options: stationOptions, isLoading: loadingStations, error: stationsError, usingFallback: stationsUsingFallback } = useStationsOptions()
  const { options: aircraftOptions, isLoading: isLoadingAircraft, error: acTypeCodeError, usingFallback: acTypeCodeUsingFallback } = useAircraftTypes()
  const { options: statusOptions, isLoading: loadingStatus, error: statusError, usingFallback: statusUsingFallback } = useStatusOptions()

  // Aircraft Engine Combinations
  const { data: combinationsData } = useCombinations()

  // Mutation Hook
  const pushThfMutation = usePushThf()

  // Form setup — use existing data for defaults so remount on back-navigation is pre-populated
  const {
    handleSubmit,
    register,
    control,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    getFieldState,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<Step1FormInputs>({
    resolver: zodResolver(flightFormSchema),
    defaultValues: props.formData ? sanitizeFormData(props.formData) : getDefaultValues(),
  })
  // Live check: Station must differ from Route From / Route To
  useRouteStationCheck({ watch, setError, clearErrors, getFieldState })
  useFlightDateTimeFields({ watch, setValue, trigger, isSubmitted })

  // A/C Type options: POST /flight/aircraftTypes-listdata filtered by selected airline + station
  const watchedCustomer = watch('customer')
  const watchedStation = watch('station')
  const selectedAirlineId =
    customerOptions.find(o => o.value === watchedCustomer?.value)?.id ?? (watchedCustomer as any)?.id ?? 0
  const {
    options: flightAcTypeOptions,
    isLoading: isLoadingFamilyCode,
    enabled: acTypeQueryEnabled,
  } = useFlightAircraftTypeOptions(selectedAirlineId, watchedStation?.value)

  // Watch acTypeCode for combo filtering
  const selectedAcType = watch('acTypeCode')

  // Keep the THF's saved A/C Type selectable even if the API no longer returns it
  const familyCodeOptions = useMemo(() => {
    const current = selectedAcType?.value
    if (!current || flightAcTypeOptions.some(o => o.value === current)) return flightAcTypeOptions
    return [{ value: current, label: selectedAcType?.label || current }, ...flightAcTypeOptions]
  }, [flightAcTypeOptions, selectedAcType])

  // Clear A/C Type when the user switches airline or station (options depend on both).
  // Only user edits (type === "change") — not the reset() that loads the THF.
  // Compare with the previous value so a same-value change event never wipes it.
  const prevAirlineStationRef = useRef({ customer: watch('customer')?.value, station: watch('station')?.value })
  useEffect(() => {
    const sub = watch((values, { name, type }) => {
      // name is undefined for reset() — just remember the loaded values
      if (name && name !== 'customer' && name !== 'station') return
      const prev = prevAirlineStationRef.current
      const next = { customer: values.customer?.value, station: values.station?.value }
      prevAirlineStationRef.current = next
      if (!name) return
      if (type === 'change' && prev[name] !== next[name]) {
        setValue('acTypeCode', null)
      }
    })
    return () => sub.unsubscribe()
  }, [watch, setValue])
  const selectedSeries = watch('series')
  const selectedEngineCode = watch('engineCode')

  // A/C Type value is now familyCode directly
  const mappedFamilyCode = selectedAcType?.value || ''

  // ── Combination mode toggle ──
  const [comboMode, setComboMode] = useState<'combination' | 'manual'>('combination')
  const [selectedComboId, setSelectedComboId] = useState<string>('')

  // Build combination options filtered by selected A/C Type (familyCode)
  const combinationOptions = useMemo(() => {
    if (!combinationsData || !mappedFamilyCode) return []
    return combinationsData
      .filter((c: AircraftEngineCombination) => c.familyCode === mappedFamilyCode)
      .map((c: AircraftEngineCombination) => ({
        value: String(c.id),
        label: c.displayLabel,
        combo: c,
      }))
  }, [combinationsData, mappedFamilyCode])

  // When user selects a combination, auto-fill series & engineCode
  const handleComboSelect = (comboId: string) => {
    setSelectedComboId(comboId)
    const found = combinationOptions.find(o => o.value === comboId)
    if (found) {
      setValue('series', found.combo.series || '')
      setValue('engineCode', found.combo.engineCode || '')
    }
  }

  // Reset combo selection when A/C Type changes
  const prevAcTypeRef = useRef(selectedAcType?.value)
  useEffect(() => {
    if (prevAcTypeRef.current !== selectedAcType?.value) {
      setValue('series', '')
      setValue('engineCode', '')
      setSelectedComboId('')
      prevAcTypeRef.current = selectedAcType?.value
    }
  }, [selectedAcType, setValue])

  // Reset fields when switching mode
  const handleModeChange = (mode: 'combination' | 'manual') => {
    setComboMode(mode)
    setValue('series', '')
    setValue('engineCode', '')
    setSelectedComboId('')
  }

  // Focus the first error field: scroll into view and focus the input/button/textarea
  const focusFirstError = useCallback((fieldErrors: FieldErrors<Step1FormInputs>) => {
    const errorKeys = Object.keys(fieldErrors)
    if (errorKeys.length === 0) return

    // Use a small delay to ensure the DOM has updated with error styles
    setTimeout(() => {
      for (const key of errorKeys) {
        const fieldEl = document.querySelector(`[data-field-name="${key}"]`)
        if (fieldEl) {
          // Scroll the field into view
          fieldEl.scrollIntoView({ behavior: 'smooth', block: 'center' })

          // Focus the first focusable element inside the field wrapper
          const focusable = fieldEl.querySelector<HTMLElement>(
            'input, textarea, button[role="combobox"], select'
          )
          if (focusable) {
            // Delay focus slightly so scroll finishes
            setTimeout(() => focusable.focus(), 300)
          }
          break // Only focus the first error field
        }
      }
    }, 50)
  }, [])

  // Reset form when formData is loaded from API
  useEffect(() => {
    if (props.formData) {
      console.log('Resetting form with data:', props.formData)
      reset(sanitizeFormData(props.formData))
    }
  }, [props.formData, reset])

  // "Fix" from a failed THF validation (Attach File step): show the message under each field and focus the first.
  // Runs after the reset above (same commit) so the loaded data doesn't wipe these errors.
  useEffect(() => {
    if (!fixTargets?.length || props.loading) return
    const fixErrors: FieldErrors<Step1FormInputs> = {}
    fixTargets.forEach(({ name, message }) => {
      setError(name as keyof Step1FormInputs, { type: 'server', message })
      ;(fixErrors as Record<string, unknown>)[name] = { type: 'server', message }
    })
    focusFirstError(fixErrors)
    setFixTargets?.(null)
  }, [fixTargets, props.formData, props.loading, setError, focusFirstError, setFixTargets])

  // Clear a "Fix" error as soon as the user edits that field
  useEffect(() => {
    const sub = watch((_, { name, type }) => {
      if (!name || type !== 'change') return
      if (getFieldState(name).error?.type === 'server') clearErrors(name)
      // An STD / ATD order error also goes away when any other date or time is corrected
      ;(['std', 'atd'] as const).forEach((field) => {
        const error = getFieldState(field).error
        if (error?.type === 'server' && getOrderErrorField(error.message ?? '')) clearErrors(field)
      })
    })
    return () => sub.unsubscribe()
  }, [watch, getFieldState, clearErrors])

  // Submit handler
  const onSubmit = async (data: Step1FormInputs) => {
    try {
      // Map form data to API payload
      const payload: PushThfRequest = {
        flightsId: props.flightData?.flightsId || 0,
        flightInfosId: props.flightInfosId || 0,
        airlinesCode: data.customer?.value || '',
        stationsCode: data.station?.value || '',
        acReg: data.acReg || '',
        acTypeCode: data.acTypeCode?.value || '',
        arrivalFlightNo: data.flightArrival,
        arrivalStaDate: combineToUtcDatetime(convertDateToBackend(data.arrivalDate), data.sta),
        arrivalAtaDate: combineToUtcDatetime(convertDateToBackend(data.ataDate), data.ata),
        departureFlightNo: data.flightDeparture,
        departureStdDate: data.departureDate && data.std ? combineToUtcDatetime(convertDateToBackend(data.departureDate), data.std) : "",
        departureAtdDate: combineToUtcDatetime(convertDateToBackend(data.atdDate), data.atd),
        bayNo: data.bay || '',
        statusCode: data.status?.value || "Normal",
        note: data.note || '',
        thfNo: data.thfNumber,
        routeFrom: data.routeFrom?.value || '',
        routeTo: data.routeTo?.value || '',
        aircraftEngineCode: mappedFamilyCode,
        familyCode: mappedFamilyCode,
        series: data.series || '',
        engineCode: data.engineCode || '',
      }

      await pushThfMutation.mutateAsync(payload)

      // Save data to step context
      onSave(data)

      // Go to next step
      goNext()
    } catch (error) {
      console.error('Failed to submit flight step:', error)
    }
  }

  const isPending = pushThfMutation.isPending

  // Sync submission state with step context
  useEffect(() => {
    if (setIsSubmitting) {
      setIsSubmitting(isPending)
    }
  }, [isPending, setIsSubmitting])

  // Register submit handler for Modal Footer
  const onSubmitRef = useRef(onSubmit)
  onSubmitRef.current = onSubmit

  useEffect(() => {
    if (isModal && setSubmitHandler) {
      // Pass a function that will be called when "Next Step" is clicked
      setSubmitHandler(() => {
        handleSubmit(
          (data) => onSubmitRef.current(data),
          (errors) => {
            console.log("Form Validation Errors:", errors)
            focusFirstError(errors)
          }
        )()
      })
    }
  }, [isModal, setSubmitHandler, handleSubmit, focusFirstError])

  return (
    <>
      {/* Loading State */}
      {props.loading && (
        <div className="flex items-center justify-center p-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading flight data...</span>
        </div>
      )}

      {/* Error State */}
      {props.flightError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <p className="font-medium">Error loading flight data</p>
          <p className="text-sm">{props.flightError.message}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit, focusFirstError)} className="space-y-6 mt-6">
        {/* Airlines Info Section */}
        <Card className='border border-blue-200' data-tour="flight.thf-form.airlines-info">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Airlines Info</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Row 1: Customer/Airlines & Station */}
              <div className="grid md:grid-cols-2 gap-4 md:gap-6">
                <SelectField
                  name="customer"
                  control={control}
                  label="Customer / Airlines *"
                  placeholder="Select Customer/Airlines"
                  options={customerOptions}
                  isLoading={loadingAirlines}
                  error={airlinesError?.message}
                  usingFallback={!!airlinesUsingFallback}
                  errorMessage={errors.customer?.message}
                />
                <SelectField
                  name="station"
                  control={control}
                  label="Station *"
                  placeholder="Select Station"
                  options={stationOptions}
                  isLoading={loadingStations}
                  error={stationsError?.message}
                  usingFallback={!!stationsUsingFallback}
                  errorMessage={errors.station?.message}
                />
              </div>

              {/* Row 2: A/C Reg & A/C Type */}
              <div className="grid md:grid-cols-2 gap-4 md:gap-6">
                <InputField
                  name="acReg"
                  control={control}
                  label="A/C Reg"
                  placeholder="Enter A/C Registration"
                  errorMessage={errors.acReg?.message}
                />
                <SelectField
                  name="acTypeCode"
                  control={control}
                  label="A/C Type *"
                  placeholder={acTypeQueryEnabled ? "Select A/C Type" : "Select Customer and Station first"}
                  disabled={!acTypeQueryEnabled}
                  options={familyCodeOptions}
                  isLoading={isLoadingFamilyCode}
                  errorMessage={errors.acTypeCode?.message}
                />
              </div>

              {/* Row 3: Route From & Route To */}
              <div className="grid md:grid-cols-2 gap-4 md:gap-6">
                <CreatableRouteSelect
                  name="routeFrom"
                  control={control}
                  label="Route From"
                  placeholder="Select Route From"
                  errorMessage={errors.routeFrom?.message}
                />
                <CreatableRouteSelect
                  name="routeTo"
                  control={control}
                  label="Route To"
                  placeholder="Select Route To"
                  errorMessage={errors.routeTo?.message}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Aircraft-Engine Section */}
        <Card className='border border-blue-200' data-tour="flight.thf-form.aircraft-engine">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Aircraft-Engine</CardTitle>
            <div className="flex items-center gap-2 shrink-0">
              <Switch
                checked={comboMode === 'combination'}
                onCheckedChange={(checked) => handleModeChange(checked ? 'combination' : 'manual')}
                color="primary"
                size="sm"
              />
              <span className="text-sm text-slate-600">Select Combination</span>
            </div>
          </CardHeader>
          <CardContent>
            {comboMode === 'combination' ? (
              /* ── Combination mode ── */
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="sm:col-span-3 lg:col-span-2 space-y-1">
                  <Label>Combination</Label>
                  <ShadSelect
                    value={selectedComboId || undefined}
                    onValueChange={handleComboSelect}
                    disabled={!selectedAcType?.value}
                  >
                    <ShadSelectTrigger>
                      <ShadSelectValue placeholder={selectedAcType?.value ? "Select Combination" : "Select A/C Type first"} />
                    </ShadSelectTrigger>
                    <ShadSelectContent>
                      {combinationOptions.map((opt) => (
                        <ShadSelectItem key={opt.value} value={opt.value}>{opt.label}</ShadSelectItem>
                      ))}
                    </ShadSelectContent>
                  </ShadSelect>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Family Code</Label>
                  <Input value={mappedFamilyCode || ''} readOnly disabled className="bg-slate-50" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Series</Label>
                  <Input value={selectedSeries || ''} readOnly disabled className="bg-slate-50" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Engine Code</Label>
                  <Input value={selectedEngineCode || ''} readOnly disabled className="bg-slate-50" />
                </div>
              </div>
            ) : (
              /* ── Manual mode ── */
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label>Family Code</Label>
                  <Input value={mappedFamilyCode || ''} readOnly disabled placeholder="Select A/C Type first" className="bg-slate-50" />
                </div>
                <div className="space-y-1">
                  <Label>Series</Label>
                  <Controller
                    name="series"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        placeholder="e.g. NEO"
                        disabled={!selectedAcType?.value}
                      />
                    )}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Engine Code</Label>
                  <Controller
                    name="engineCode"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        placeholder="e.g. LEAP-1A"
                        disabled={!selectedAcType?.value}
                      />
                    )}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Separator className='mt-6 mb-6' />

        {/* Arrival & Departure Section */}
        <div className="grid lg:grid-cols-2 gap-4" data-tour="flight.thf-form.schedule">
          {/* Arrival Section */}
          <Card className='border border-blue-200'>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>Arrival (UTC)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <InputField
                  name="flightArrival"
                  control={control}
                  label="Flight No *"
                  placeholder="Enter Flight No"
                  errorMessage={errors.flightArrival?.message}
                />
                <DateTimeField
                  label="STA (UTC) *"
                  utc
                  dateName="arrivalDate"
                  timeName="sta"
                  control={control}
                  dateError={errors.arrivalDate?.message}
                  timeError={errors.sta?.message}
                />
                <DateTimeField
                  label="ATA (UTC)"
                  utc
                  dateName="ataDate"
                  timeName="ata"
                  control={control}
                  dateError={errors.ataDate?.message}
                  timeError={errors.ata?.message}
                />
              </div>
            </CardContent>
          </Card>

          {/* Departure Section */}
          <Card className='border border-blue-200'>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle>Departure (UTC)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <InputField
                  name="flightDeparture"
                  control={control}
                  label="Flight No *"
                  placeholder="Enter Flight No"
                  errorMessage={errors.flightDeparture?.message}
                />
                <DateTimeField
                  label="STD (UTC) *"
                  utc
                  dateName="departureDate"
                  timeName="std"
                  control={control}
                  dateError={errors.departureDate?.message}
                  timeError={errors.std?.message}
                />
                <DateTimeField
                  label="ATD (UTC)"
                  utc
                  dateName="atdDate"
                  timeName="atd"
                  control={control}
                  dateError={errors.atdDate?.message}
                  timeError={errors.atd?.message}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <Separator className='mt-6 mb-6' />

        {/* THF Document Info Section */}
        <Card className='border border-blue-200' data-tour="flight.thf-form.document-info">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>THF Document Info</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4 md:gap-6">
              <div className="space-y-4">
                <InputField
                  name="thfNumber"
                  control={control}
                  label="THF Number *"
                  placeholder="Enter THF Number"
                  errorMessage={errors.thfNumber?.message}
                />
                <div className="grid md:grid-cols-2 gap-4 md:gap-6">
                  <InputField
                    name="bay"
                    control={control}
                    label="Bay"
                    placeholder="Enter Bay"
                    errorMessage={errors.bay?.message}
                  />
                  <SelectField
                    name="status"
                    control={control}
                    label="Status"
                    placeholder="Select Status"
                    options={statusOptions}
                    isLoading={loadingStatus}
                    error={statusError?.message}
                    usingFallback={!!statusUsingFallback}
                    errorMessage={errors.status?.message}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <TextareaField
                  register={register}
                  name="note"
                  label="Note"
                  placeholder="Enter notes..."
                  errorMessage={errors.note?.message}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Form Actions - Hidden in Modal */}
        {!isModal && (
          <FormActions
            onBack={() => {
              if (isModal && closeModal) {
                closeModal()
              } else {
                router.back()
              }
            }}
            onSubmit={() => handleSubmit(onSubmit, focusFirstError)()}
            submitText={isPending ? 'Saving...' : 'Next Step →'}
            backText="Cancel"
            isSubmitting={isPending}
            disableSubmit={isPending}
            showReset={false}
          />
        )}
      </form>
    </>
  )
}

export default FlightStep
