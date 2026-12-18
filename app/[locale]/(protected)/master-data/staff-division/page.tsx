import { redirect } from "@/i18n/routing";

/** Staff Division is a tab of Company (Master Data › Organization). */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/master-data/department?tab=divisions", locale });
}
