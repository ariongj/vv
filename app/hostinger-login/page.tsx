import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyHostingerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string }>;
}) {
  const params = await searchParams;
  const returnTo =
    params.return_to && params.return_to.startsWith("/") && !params.return_to.startsWith("//")
      ? params.return_to
      : "/login";
  redirect(`/login?return_to=${encodeURIComponent(returnTo)}`);
}
