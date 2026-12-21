/** Test-only helpers (imported by *.test.ts). */
import type { MenuPermissionItem } from "@/lib/api/permission/menuPermissions.interface";
import { buildPermissionIndex, type PermissionAction, type PermissionIndex } from "@/lib/permission-utils";

export function permIndex(grants: Record<string, readonly PermissionAction[]>): PermissionIndex {
    const items: MenuPermissionItem[] = Object.entries(grants).map(([menuCode, actions], i) => ({
        menuId: i + 1,
        menuCode,
        name: menuCode,
        icon: "",
        route: "",
        parentId: null,
        sortOrder: i,
        canView: actions.includes("canView"),
        canCreate: actions.includes("canCreate"),
        canEdit: actions.includes("canEdit"),
        canDelete: actions.includes("canDelete"),
        canExport: actions.includes("canExport"),
        children: null,
    }));
    return buildPermissionIndex(items);
}
