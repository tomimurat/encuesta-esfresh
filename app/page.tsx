import { cookies } from "next/headers";
import { SurveyApp } from "@/components/SurveyApp";
import { participationFor } from "@/lib/surveys";
import { parseOrigin } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const origin = parseOrigin(typeof sp.o === "string" ? sp.o : undefined);
  const store = await cookies();
  const status = await participationFor(store.get("esf_dev")?.value);
  return <SurveyApp initialStatus={status} origin={origin} />;
}
