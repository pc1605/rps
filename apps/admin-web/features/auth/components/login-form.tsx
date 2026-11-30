"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/store";

export function LoginForm() {
  const { error, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [missing, setMissing] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    // Read the fields themselves: a saved password filled in by the browser may not have reached React state.
    const data = new FormData(e.currentTarget);
    const em = String(data.get("email") ?? "").trim();
    const pw = String(data.get("password") ?? "");
    if (!em || !pw) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setSubmitting(true);
    // On success stay "Signing in…": the login page opens the dashboard as soon as the user is set.
    if (!(await login(em, pw))) setSubmitting(false);
  };

  const message = missing ? "Enter your email and password." : error;

  return (
    <Card className="w-full max-w-md p-8">
      <div className="mb-8">
        <div className="text-caption font-medium text-brand">Ambika Enterprise · Riddhi</div>
        <h1 className="mt-1 text-h1">RPS Admin</h1>
        <p className="mt-1 text-small text-muted-foreground">Sign in to the Riddhi Production System.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset disabled={submitting} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@ambika.local"
              aria-invalid={message ? true : undefined}
              aria-describedby={message ? "login-error" : undefined}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="login-password">Password</Label>
            <div className="relative">
              <Input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="pr-11"
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? "login-error" : undefined}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0.5 top-1/2 -translate-y-1/2"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          {message && (
            <p
              id="login-error"
              role="alert"
              className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-small text-danger"
            >
              {message}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full">
            {submitting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}
