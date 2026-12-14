"use client";

/** Glossary (prototype 37): how numbers and words are defined, and what the colours mean. */
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { Card } from "../../schedule/_shared/common";
import { Tag, fullDay, useCodeLabel, type Tone } from "./common";

const COLORS: [Tone, string][] = [["green", "ok"], ["amber", "attention"], ["red", "problem"], ["blue", "info"], ["violet", "external"], ["grey", "neutral"]];

export function GlossaryPage() {
  const t = useTranslations("RosterPlatform.settings.glossary");
  const role = useCodeLabel("sync.team");
  const locale = useLocale();
  const q = useSettings(["glossary"], api.getGlossary);
  const [text, setText] = useState("");
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  const say = (x: Record<string, string>) => x[locale] ?? x.en;
  const find = text.trim().toLowerCase();
  const sections = q.data.sections.map((s) => ({ ...s, entries: s.entries.filter((e) => `${say(e.term)} ${say(e.definition)}`.toLowerCase().includes(find)) })).filter((s) => s.entries.length);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><input type="search" aria-label={t("search")} placeholder={t("search")} value={text} onChange={(e) => setText(e.target.value)} className={`${fieldClass} max-w-sm`} /><span className="text-sm text-muted-foreground">{t("owner", { owner: role(q.data.owner), date: fullDay(q.data.updatedAt.slice(0, 10)) })}</span></div>
      <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("sections")}>{sections.map((s) => <a key={s.key} href={`#section-${s.key}`} className="font-medium text-primary hover:underline">{say(s.title)}</a>)}</nav>
      {!sections.length && <EmptyState>{t("none")}</EmptyState>}
      {sections.map((s) => (
        <div key={s.key} id={`section-${s.key}`} className="scroll-mt-20"><Card title={say(s.title)}>
          <dl className="divide-y divide-border text-sm">{s.entries.map((e) => <div key={e.key} id={e.anchor} className="grid scroll-mt-20 gap-1 py-2 target:bg-amber-50 sm:grid-cols-[14rem_1fr]"><dt className="font-medium">{say(e.term)} {e.pending && <Tag tone="amber">{t("pending", { owner: role(e.pending.owner) })}</Tag>}</dt><dd>{say(e.definition)}</dd></div>)}</dl>
        </Card></div>
      ))}
      <Card title={t("colors")}><ul className="grid gap-2 text-sm sm:grid-cols-2">{COLORS.map(([tone, k]) => <li key={k} className="flex items-center gap-2"><Tag tone={tone}>{t(`color.${k}`)}</Tag>{t(`colorText.${k}`)}</li>)}</ul></Card>
    </div>
  );
}
