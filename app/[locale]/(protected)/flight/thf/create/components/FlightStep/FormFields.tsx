import type { ReactNode } from 'react'
import { Controller } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FieldError } from '@/components/ui/field-error'
import type { Option } from './types'
import { CustomDateInput } from '@/components/ui/input-date/CustomDateInput'
import { CustomTimeInput } from '@/components/ui/input-time/CustomTimeInput'
import { AlertTriangle } from 'lucide-react'

interface SelectFieldProps {
  name: string;
  control: any;
  label: string;
  placeholder: string;
  options: Option[];
  isLoading: boolean;
  error?: string;
  usingFallback?: boolean;
  errorMessage?: string;
  disabled?: boolean;
}

export const SelectField = ({
  name,
  control,
  label,
  placeholder,
  options,
  isLoading,
  error,
  usingFallback,
  errorMessage,
  disabled = false
}: SelectFieldProps) => (
  <div className="space-y-1" data-field-name={name}>
    <Label htmlFor={name}>{label}</Label>
    <Controller
      name={name}
      control={control}
      render={({ field }) => {
        console.log("field", name, field.value?.value)
        return (
          <Select
            value={field.value?.value}
            onValueChange={(value) => {
              // Radix Select inside a <form> re-fires onValueChange when the value is
              // set programmatically (reset()/setValue) — with the same value, or ""
              // when the item is not rendered yet. Forwarding that would mark the field
              // as user-changed (e.g. clearing A/C Type after the THF prefill).
              if (!value || value === field.value?.value) return
              const option = options.find(opt => opt.value === value);
              field.onChange(option || null);
            }}
            disabled={disabled || isLoading}
          >
            <SelectTrigger>
              <SelectValue placeholder={isLoading ? `Loading ${label.toLowerCase()}...` : placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
              {options.length === 0 && !isLoading && (
                <div className="py-2 px-3 text-sm text-gray-500 select-none">
                  {error ? `Failed to load ${label.toLowerCase()}` : `No ${label.toLowerCase()} found`}
                </div>
              )}
            </SelectContent>
          </Select>
        )
      }}
    />
    <FieldError msg={errorMessage} />
    {usingFallback && (
      <p className="text-sm text-amber-600">
        <AlertTriangle className="h-3.5 w-3.5 inline-block mr-1 -mt-0.5" /> Using offline {label.toLowerCase()} data due to API connection issue
      </p>
    )}
  </div>
);

interface StringSelectFieldProps {
  name: string;
  control: any;
  label: string;
  placeholder: string;
  options: Option[];
  isLoading: boolean;
  error?: string;
  usingFallback?: boolean;
  errorMessage?: string;
}

export const StringSelectField = ({
  name,
  control,
  label,
  placeholder,
  options,
  isLoading,
  error,
  usingFallback,
  errorMessage
}: StringSelectFieldProps) => (
  <div className="space-y-1" data-field-name={name}>
    <Label htmlFor={name}>{label}</Label>
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <Select
          value={field.value || ""}
          onValueChange={(value) => {
            field.onChange(value);
          }}
          disabled={isLoading}
        >
          <SelectTrigger>
            <SelectValue placeholder={isLoading ? `Loading ${label.toLowerCase()}...` : placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
            {options.length === 0 && !isLoading && (
              <div className="py-2 px-3 text-sm text-gray-500 select-none">
                {error ? `Failed to load ${label.toLowerCase()}` : `No ${label.toLowerCase()} found`}
              </div>
            )}
          </SelectContent>
        </Select>
      )}
    />
    <FieldError msg={errorMessage} />
    {usingFallback && (
      <p className="text-sm text-amber-600">
        <AlertTriangle className="h-3.5 w-3.5 inline-block mr-1 -mt-0.5" /> Using offline {label.toLowerCase()} data due to API connection issue
      </p>
    )}
  </div>
);

interface InputFieldProps {
  name: string;
  control: any;
  label: string;
  placeholder?: string;
  type?: string;
  errorMessage?: string;
}

export const InputField = ({
  name,
  control,
  label,
  placeholder,
  type = "text",
  errorMessage
}: InputFieldProps) => (
  <div className="space-y-1" data-field-name={name}>
    <Label htmlFor={name}>{label}</Label>
    <Controller
      name={name}
      control={control}
      render={({ field }) =>
        type === "time" ? (
          <CustomTimeInput
            value={field.value || ""}
            onChange={field.onChange}
            onBlur={field.onBlur}
            placeholder={placeholder || "HH:mm"}
          />
        ) : (
          <Input
            {...field}
            value={field.value || ""}
            placeholder={placeholder}
            type={type}
          />
        )
      }
    />
    <FieldError msg={errorMessage} />
  </div>
);

interface DateTimeFieldProps {
  label: ReactNode;
  dateName: string;
  timeName: string;
  control: any;
  dateError?: string;
  timeError?: string;
  /** The value is entered in UTC (otherwise local time) */
  utc?: boolean;
  /** Shown instead of the date input when the date is not entered by hand */
  dateContent?: ReactNode;
}

/** One date + time value, e.g. STA. Both parts are separate form fields. */
export const DateTimeField = ({
  label,
  dateName,
  timeName,
  control,
  dateError,
  timeError,
  utc,
  dateContent
}: DateTimeFieldProps) => (
  <div className="space-y-1">
    <Label htmlFor={dateName}>{label}</Label>
    <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2 items-start">
      <div className="space-y-1" data-field-name={dateName}>
        {dateContent ?? (
          <>
            <Controller
              name={dateName}
              control={control}
              render={({ field }) => (
                <CustomDateInput
                  value={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Select Date"
                  className={dateError ? "border-red-500" : undefined}
                />
              )}
            />
            <FieldError msg={dateError} />
          </>
        )}
      </div>
      <div className="space-y-1" data-field-name={timeName}>
        <Controller
          name={timeName}
          control={control}
          render={({ field }) => (
            <CustomTimeInput
              utc={utc}
              className={timeError ? "h-9 border-red-500 focus-visible:ring-red-500" : "h-9"}
              value={field.value || ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder="HH:mm"
            />
          )}
        />
        <FieldError msg={timeError} />
      </div>
    </div>
  </div>
);

interface TextareaFieldProps {
  register: any;
  name: string;
  label: string;
  placeholder?: string;
  errorMessage?: string;
}

export const TextareaField = ({
  register,
  name,
  label,
  placeholder,
  errorMessage
}: TextareaFieldProps) => (
  <div className="space-y-1" data-field-name={name}>
    <Label htmlFor={name}>{label}</Label>
    <Textarea {...register(name)} placeholder={placeholder} />
    <FieldError msg={errorMessage} />
  </div>
);

interface InputFieldDateProps {
  name: string;
  control: any;
  label: string;
  placeholder: string;
  error?: string;
  usingFallback?: boolean;
  errorMessage?: string;
}
export const InputFieldDate = (props: InputFieldDateProps) => {
  return (
    <div className="space-y-1" data-field-name={props.name}>
      <Label htmlFor={props.name}>Date</Label>
      <Controller
        name={props.name}
        control={props.control}
        render={({ field }) => (
          <CustomDateInput
            value={field.value}
            onChange={field.onChange}
            placeholder={props.placeholder}
          />
        )}
      />
      <FieldError msg={props.errorMessage} />
    </div>
  )
}