import { redirect } from "@/i18n/routing";

/** Position Level (AMO145) is now a tab of AMO145 (Master Data › Organization). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/master-data/department-amo145?tab=levels", locale });
}
