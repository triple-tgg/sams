"use client";

/** Staff profile (plan step 5) · ?tab=overview|qualifications|schedule|hours|history */
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Contact } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { ProfileView } from "../_shared/ProfileView";

export default function StaffProfilePage() {
  const t = useTranslations("RosterPlatform.pages.staffProfile");
  const { staffId } = useParams<{ staffId: string }>();
  return (
    <RosterPageShell icon={<Contact className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} hideStation>
      <ProfileView key={staffId} id={Number(staffId) || 0} />
    </RosterPageShell>
  );
}
