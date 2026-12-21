"use client";

/**
 * Header "Tutorials" menu: tutorials for this page, replay, resume and What's New.
 * Shows only tutorials the user's permissions allow (TutorialManager.items).
 */
import React from "react";
import { useTranslations } from "next-intl";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { useOptionalTutorials, type TutorialListItem } from "./tutorial-context";

export default function TutorialLauncher() {
    const manager = useOptionalTutorials();
    const t = useTranslations("Tutorials");
    if (!manager?.ready) return null;

    const { items, start, progress } = manager;
    const onPage = items.filter((i) => i.onThisPage);
    const others = items.filter((i) => !i.onThisPage);
    const hasNews = items.some(
        (i) => i.updateState === "whats-new" || i.updateState === "updated" || (i.tutorial.type === "whats-new" && i.updateState === "new"),
    );

    const run = (i: TutorialListItem) => {
        if (i.updateState === "whats-new") start(i.tutorial.id, { mode: "whats-new" });
        else start(i.tutorial.id, { resume: i.resumable });
    };

    const badgeFor = (i: TutorialListItem) => {
        if (i.updateState === "whats-new") return <Badge color="info">{t("ui.whatsNewBadge")}</Badge>;
        if (i.updateState === "updated") return <Badge color="warning">{t("ui.updatedBadge")}</Badge>;
        if (i.resumable) return <Badge color="secondary">{t("ui.inProgressBadge")}</Badge>;
        if (progress[i.tutorial.id]?.completedVersion) return <Badge color="success">{t("ui.completedBadge")}</Badge>;
        return <Badge color="primary">{t("ui.newBadge")}</Badge>;
    };

    const actionFor = (i: TutorialListItem) =>
        i.updateState === "whats-new"
            ? t("ui.whatsNewBadge")
            : i.resumable
                ? t("ui.resume")
                : progress[i.tutorial.id]?.completedVersion
                    ? t("ui.replay")
                    : t("ui.start");

    const renderItem = (i: TutorialListItem) => (
        <DropdownMenuItem key={i.tutorial.id} className="cursor-pointer items-start gap-3 py-2" onSelect={() => run(i)}>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-default-900">{t(`${i.tutorial.id}.title` as never)}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-default-500">{t(`${i.tutorial.id}.description` as never)}</p>
                <p className="mt-1 text-[11px] text-default-400">
                    {t(`ui.type.${i.tutorial.type}` as never)} · v{i.tutorial.version} · {actionFor(i)}
                </p>
            </div>
            {badgeFor(i)}
        </DropdownMenuItem>
    );

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    color="default"
                    className="relative h-8 w-8 focus-visible:inline-flex"
                    aria-label={t("ui.launcherAria")}
                    data-tour="app.header.tutorials"
                >
                    <Icon icon="heroicons-outline:academic-cap" className="h-5 w-5" />
                    {hasNews && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-info" aria-hidden="true" />}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-1">
                <DropdownMenuLabel className="text-sm">{t("ui.launcher")}</DropdownMenuLabel>
                {items.length === 0 && <p className="px-2 py-3 text-xs text-default-500">{t("ui.noTutorials")}</p>}
                {onPage.length > 0 && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs font-normal text-default-500">{t("ui.onThisPage")}</DropdownMenuLabel>
                        {onPage.map(renderItem)}
                    </>
                )}
                {others.length > 0 && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-xs font-normal text-default-500">{t("ui.otherTutorials")}</DropdownMenuLabel>
                        {others.map(renderItem)}
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
