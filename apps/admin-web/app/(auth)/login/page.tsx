"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoginForm } from "@/features/auth/components/login-form";
import { useAuth } from "@/features/auth/store";

export default function LoginPage() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const restore = useAuth((s) => s.restore);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    restore().finally(() => setChecking(false));
  }, [restore]);
  useEffect(() => {
    if (user) router.replace("/dashboard");
  }, [user, router]);

  // While checking for a saved session, and once signed in until the dashboard opens, show progress, not the form.
  const busy = checking || !!user;

  return (
    <main className="min-h-screen grid place-items-center bg-background p-6">
      {busy ? (
        <p role="status" className="flex items-center gap-2 text-small text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {user ? "Opening dashboard…" : "Loading…"}
        </p>
      ) : (
        <LoginForm />
      )}
    </main>
  );
}
