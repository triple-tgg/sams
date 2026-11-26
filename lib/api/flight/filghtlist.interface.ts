
export interface Pagination {
  page: number
  perPage: number
  total: number
  totalAll?: number
}
export interface ResFlightItem extends Pagination {
  message: string
  error: string
  responseData: FlightItem[]
}


export interface FlightServiceListItem {
  code: string
  subTypes: string[]
}

export interface FlightItem {
  flightsId: number | null
  flightInfosId: number | null
  /** Service lines attached to the flight (null when none) */
  flightServiceLists?: FlightServiceListItem[] | null
  airlineObj: AirlineObj | null
  stationObj: StationObj | null
  acReg: string
  acType?: string
  acTypeObj: AcTypeObj | null
  acTypeId?: number | null
  series?: string | null
  engineCode?: string   // e.g. "CFM56" — returned by /flight/listdata
  arrivalFlightNo: string
  arrivalStaDate: string | null    // UTC datetime "YYYY-MM-DD HH:mm"
  arrivalAtaDate: string | null    // UTC datetime "YYYY-MM-DD HH:mm"
  departureFlightNo: string
  departureStdDate: string | null  // UTC datetime "YYYY-MM-DD HH:mm"
  departureAtdDate: string | null  // UTC datetime "YYYY-MM-DD HH:mm"
  bayNo: string
  statusObj: StatusObj | null
  note: string
  datasource: string
  isDelete: boolean
  createdDate: string
  createdBy: string
  updatedDate: string
  updatedBy: string
  thfNumber: string | null
  filePath: string | null
  isFiles: boolean
  isLlineMaintenances: boolean
  lineMaintenancesId?: number | null
  isMapping?: boolean
  state: string
  /** Legacy misspelling — current API returns `routeFrom` */
  routeForm?: string | null
  routeFrom?: string | null
  routeTo: string | null
  // csList and mechList can be array of IDs (number[]) or array of staff objects
  csList?: StaffItem[] | null
  mechList?: StaffItem[] | null
  // ETA fields
  etaDate?: string | null
  etaTime?: string | null
  // Maintenance status object
  maintenanceStatusObj?: MaintenanceStatusObj | null
  // Email success count
  emailSuccessCount?: number
  // THF Revision & Mapping lifecycle
  mappingStatus?: ThfMappingStatus | null
  revisionReason?: string | null
  revisionCategory?: string | null
  revisionRequestedAt?: string | null
  revisionRequestedBy?: string | null
  revisionCount?: number
  unlockReason?: string | null
  unlockRequestedAt?: string | null
}

export type ThfMappingStatus = 'NONE' | 'MAPPED' | 'REVISION_REQUESTED' | 'REVISED' | 'LOCKED';
export type ThfDocumentState = 'plan' | 'draft' | 'save' | 'submitted' | 'revision_required' | 'pending_unlock' | 'locked';

// Staff item (for csList and mechList when returned as objects)
export interface StaffItem {
  id: number
  code: string
  name: string
  staffstypeid: number
  isdelete: boolean | null
  createddate: string
  createdby: string
  updateddate: string
  updatedby: string
  displayName: string
}

// Legacy interfaces for backwards compatibility
export interface CSList extends StaffItem { }
export interface MechList extends StaffItem { }

// Maintenance status object
export interface MaintenanceStatusObj {
  id: number
  code: string
  name: string
  description?: string
  isdelete?: boolean
  createddate?: string
  createdby?: string
  updateddate?: string
  updatedby?: string
}

// Aircraft type object
export interface AcTypeObj {
  id: number
  code: string
  name: string
  modelName?: string
  modelSubName?: string
  classicOrNeo?: string
  familyCode?: string | null
  flagEnging1?: boolean
  flagEnging2?: boolean
  flagEnging3?: boolean
  flagEnging4?: boolean
  flagCsd1?: boolean
  flagCsd2?: boolean
  flagCsd3?: boolean
  flagCsd4?: boolean
  flagHydrolicGreen?: boolean
  flagHydrolicBlue?: boolean
  flagHydrolicYellow?: boolean
  flagApu?: boolean
  /** Display colors (hex) — null when not configured */
  colorForeground?: string | null
  colorBackground?: string | null
  isDelete?: boolean
  createdDate?: string
  createdBy?: string
  updatedDate?: string
  updatedBy?: string
}

export interface AirlineObj {
  id: number
  code: string
  colorBackground: string
  colorForeground: string
  name: string
  description: string
  isdelete: boolean
  createddate: string
  createdby: string
  updateddate: string
  updatedby: string
  emailTo?: string
  emailCc?: string
}

export interface StationObj {
  id: number
  code: string
  name: string
  description: string
  isdelete: boolean
  createddate: string
  createdby: string
  updateddate: string
  updatedby: string
}

export interface StatusObj {
  id: number
  code: string
  name: string
  description: string
  isdelete: boolean
  createddate: string
  createdby: string
  updateddate: string
  updatedby: string
}