import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Wordmark } from "@/components/Wordmark";
import { LoginForm } from "@/components/panel/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const s = await getSession();
  if (s) redirect(s.role === "caja" ? "/panel/premios" : "/panel");
  return (
    <main className="grid min-h-dvh place-items-center bg-hoja-oscura px-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl">
        <Wordmark className="text-2xl" />
        <h1 className="mt-5 font-display text-2xl font-bold">Panel interno</h1>
        <p className="text-sm text-gris">Resultados de la encuesta y entrega de premios.</p>
        <LoginForm />
      </div>
    </main>
  );
}
