"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Award, BadgeCheck, Boxes, Briefcase, Building2, GitBranch, Info, Layers, Network, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter, usePathname } from "@/i18n/routing";
import { usePermissionIndex } from "@/hooks/use-menu-permission";
import { getPermissionFlags } from "@/lib/permission-utils";
import { MENU, MENU_REF, type MenuCodeRef } from "@/lib/permission-codes";
import type { CodeNameMasterApi, CodeNameMasterItem } from "@/lib/api/master/code-name-master";
import {
  positionLevelAmo145Api,
  positionLevelApi,
  staffDivisionApi,
  staffJobTitleApi,
  staffUnitApi,
} from "@/lib/api/master/code-name-master";
import {
  amo145DepartmentApi,
  amo145PositionApi,
  companyDepartmentApi,
  companyPositionApi,
  countMappingsBy,
  MAPPING_FIELDS,
  type OrganizationKind,
} from "@/lib/api/master/organization-setup";
import { useStaffDepartmentMappings } from "@/lib/api/master/staff-department-mapping.hooks";
import CodeNameMasterPage from "../CodeNameMasterPage";
import DepartmentsPanel from "./DepartmentsPanel";

export type OrganizationTab = "departments" | "positions" | "jobTitles" | "levels" | "units" | "divisions";

type MasterTab = {
  tab: Exclude<OrganizationTab, "departments">;
  label: string;
  menuCode: MenuCodeRef;
  api: CodeNameMasterApi;
  entityLabel: string;
  title: string;
  subtitle: string;
  icon: typeof Briefcase;
  field: keyof typeof MAPPING_FIELDS.company;
  /** Kept in the config but not shown as a tab */
  hidden?: boolean;
};

type Config = {
  title: string;
  subtitle: string;
  departmentCode: MenuCodeRef;
  departmentApi: CodeNameMasterApi;
  tabs: MasterTab[];
};

const CONFIG: Record<OrganizationKind, Config> = {
  company: {
    title: "Company Organization",
    subtitle:
      "Departments, job titles, levels, units and divisions of the company. Put them together in the Organization Chart.",
    departmentCode: MENU.MASTER_DATA_DEPARTMENT,
    departmentApi: companyDepartmentApi,
    tabs: [
      {
        tab: "positions",
        label: "Positions",
        // Hidden for now: the mapping form no longer picks a Position (Job Title + Position Display instead)
        hidden: true,
        menuCode: MENU.MASTER_DATA_DEPARTMENT,
        api: companyPositionApi,
        entityLabel: "Position",
        title: "Positions",
        subtitle: "Positions of the company. The Organization Chart places them in departments.",
        icon: Briefcase,
        field: "position",
      },
      {
        tab: "jobTitles",
        label: "Job Titles",
        menuCode: MENU_REF.MASTER_DATA_STAFF_JOB_TITLE,
        api: staffJobTitleApi,
        entityLabel: "Job Title",
        title: "Job Titles",
        subtitle: "Names shown on documents and staff cards. A Position ID can show a job title that differs from its position.",
        icon: BadgeCheck,
        field: "jobTitle",
      },
      {
        tab: "levels",
        label: "Levels",
        menuCode: MENU.MASTER_DATA_POSITION_LEVEL,
        api: positionLevelApi,
        entityLabel: "Position Level",
        title: "Position Levels",
        subtitle: "Grades of company positions, e.g. Manager or Senior Specialist.",
        icon: Award,
        field: "level",
      },
      {
        tab: "units",
        label: "Units",
        menuCode: MENU.MASTER_DATA_STAFF_UNIT,
        api: staffUnitApi,
        entityLabel: "Staff Unit",
        title: "Staff Units",
        subtitle: "Business units at the top of the company, e.g. CTO. A unit holds divisions.",
        icon: Boxes,
        field: "unit",
      },
      {
        tab: "divisions",
        label: "Divisions",
        menuCode: MENU_REF.MASTER_DATA_STAFF_DIVISION,
        api: staffDivisionApi,
        entityLabel: "Division",
        title: "Divisions",
        subtitle: "Groups of departments inside a unit (Unit › Division › Department).",
        icon: GitBranch,
        field: "division",
      },
    ],
  },
  amo145: {
    title: "AMO145 Organization",
    subtitle: "Departments, positions and levels of the AMO145 organization. Put them together in the Organization Chart.",
    departmentCode: MENU.MASTER_DATA_DEPARTMENT_AMO145,
    departmentApi: amo145DepartmentApi,
    tabs: [
      {
        tab: "positions",
        label: "Positions",
        menuCode: MENU.MASTER_DATA_DEPARTMENT_AMO145,
        api: amo145PositionApi,
        entityLabel: "AMO145 Position",
        title: "AMO145 Positions",
        subtitle: "AMO145 job titles. The Organization Chart places them in AMO145 departments.",
        icon: Briefcase,
        field: "position",
      },
      {
        tab: "levels",
        label: "Levels",
        menuCode: MENU.MASTER_DATA_POSITION_LEVEL_AMO145,
        api: positionLevelAmo145Api,
        entityLabel: "AMO145 Position Level",
        title: "AMO145 Position Levels",
        subtitle: "Grades of AMO145 positions.",
        icon: Layers,
        field: "level",
      },
    ],
  },
};

const CHART_PATH = "/master-data/staff-department-mapping";

/**
 * Company / AMO145 setup: one page per organization, one tab per master.
 * Each tab is guarded by its own menu code, so a role keeps exactly the rights
 * it had on the old separate pages.
 */
export default function OrganizationSetupPage({ kind }: { kind: OrganizationKind }) {
  const config = CONFIG[kind];
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fields = MAPPING_FIELDS[kind];

  // Each tab is guarded by its own code (Departments by the page's code)
  const permissionIndex = usePermissionIndex();
  const canView = (tab: OrganizationTab) => {
    const code = tab === "departments" ? config.departmentCode : config.tabs.find((t) => t.tab === tab)?.menuCode;
    return !!code && getPermissionFlags(permissionIndex, code).canView;
  };

  const tabs: OrganizationTab[] = (
    ["departments", ...config.tabs.filter((t) => !t.hidden).map((t) => t.tab)] as OrganizationTab[]
  ).filter(canView);
  const requested = searchParams.get("tab") as OrganizationTab | null;
  const active: OrganizationTab | undefined = requested && tabs.includes(requested) ? requested : tabs[0];

  const setTab = (tab: string) => router.replace(`${pathname}?tab=${tab}`, { scroll: false });

  // One read of the Organization Chart gives every "used in" count on the page
  const { data: mappingData, isLoading: mappingsLoading, refetch: refetchMappings, isFetching } =
    useStaffDepartmentMappings();
  const mappings = mappingData?.responseData;
  const counts = useMemo(() => {
    const by = (field: keyof typeof fields) => {
      const key = fields[field];
      return key ? countMappingsBy(mappings, key) : new Map<number, number>();
    };
    return {
      department: by("department"),
      position: by("position"),
      level: by("level"),
      unit: by("unit"),
      division: by("division"),
      jobTitle: by("jobTitle"),
    };
  }, [mappings, fields]);

  const openChart = (field: string, item: CodeNameMasterItem) =>
    router.push(
      `${CHART_PATH}?field=${encodeURIComponent(field)}&id=${item.id}&label=${encodeURIComponent(
        `${item.code ? `${item.code} · ` : ""}${item.name ?? ""}`
      )}`
    );

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {config.title}
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">{config.subtitle}</p>
        </div>
        <div className="flex items-center gap-2" data-tour="master-data.organization.header-actions">
          <Button variant="outline" size="sm" onClick={() => refetchMappings()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push(CHART_PATH)}>
            <Network className="h-4 w-4 mr-2" />
            Organization Chart
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {!active ? (
          <p className="text-sm text-muted-foreground py-10 text-center">You do not have access to this page.</p>
        ) : (
          <Tabs value={active} onValueChange={setTab}>
            <TabsList className="mb-4" data-tour="master-data.organization.tabs">
              {tabs.map((tab) => (
                <TabsTrigger key={tab} value={tab}>
                  {tab === "departments" ? "Departments" : config.tabs.find((t) => t.tab === tab)?.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="mb-4 flex items-start gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground" data-tour="master-data.organization.note">
              <Info className="h-4 w-4 text-primary shrink-0 mt-px" />
              <span>
                Each list here is a master. Which position belongs to which department, its level, job title, unit
                and division are set per Position ID in the{" "}
                <button type="button" className="text-primary hover:underline" onClick={() => router.push(CHART_PATH)}>
                  Organization Chart
                </button>
                .
              </span>
            </div>

            <TabsContent value="departments">
              <DepartmentsPanel
                kind={kind}
                api={config.departmentApi}
                menuCode={config.departmentCode}
                positionCounts={counts.department}
                countsLoading={mappingsLoading}
                onOpenChart={(d) => openChart(fields.department, d)}
              />
            </TabsContent>

            {config.tabs
              .filter((t) => tabs.includes(t.tab))
              .map((t) => {
                const field = fields[t.field];
                const byId = counts[t.field];
                return (
                  <TabsContent key={t.tab} value={t.tab}>
                    <CodeNameMasterPage
                      embedded
                      menuCode={t.menuCode}
                      api={t.api}
                      entityLabel={t.entityLabel}
                      title={t.title}
                      subtitle={t.subtitle}
                      icon={t.icon}
                      usage={
                        field
                          ? {
                              header: "Used In",
                              count: (item) => byId.get(item.id) ?? 0,
                              label: (n) => `${n} Position ID${n === 1 ? "" : "s"}`,
                              blockedReason: (n) =>
                                `${n} Position ID${n === 1 ? " uses" : "s use"} it in the Organization Chart. Change them there first.`,
                              onOpen: (item) => openChart(field, item),
                              isLoading: mappingsLoading,
                            }
                          : undefined
                      }
                    />
                  </TabsContent>
                );
              })}
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
