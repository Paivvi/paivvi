"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ChartNoAxesColumn,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Button, Field } from "@/components/ui";
import { isValidEmail, isValidResetCode, nameProblem, normalizeResetCode, passwordProblem } from "@/lib/validation";

type Mode = "login" | "register" | "forgot" | "reset";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] font-medium text-rose-600">{message}</p>;
}

function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <div className="relative">
        <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className={`input pl-9 pr-10 ${error ? "border-rose-300" : ""}`}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <FieldError message={error} />
    </div>
  );
}

export function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function changeMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setFieldErrors({});
    setPassword("");
    setConfirmPassword("");
    setCode("");
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (!isValidEmail(email)) errors.email = "Digite um e-mail válido.";

    if (mode === "login") {
      if (!password) errors.password = "Informe sua senha.";
    }

    if (mode === "register") {
      const nameError = nameProblem(name);
      if (nameError) errors.name = nameError;
      const passwordError = passwordProblem(password);
      if (passwordError) errors.password = passwordError;
      if (confirmPassword !== password) errors.confirmPassword = "As senhas não conferem.";
    }

    if (mode === "reset") {
      if (!isValidResetCode(code)) errors.code = "Digite o código de 6 dígitos enviado ao seu e-mail.";
      const passwordError = passwordProblem(password);
      if (passwordError) errors.password = passwordError;
      if (confirmPassword !== password) errors.confirmPassword = "As senhas não conferem.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function submit(payload?: { email: string; password: string }) {
    setError(null);
    setNotice(null);
    if (!payload && !validate()) return;

    setLoading(true);
    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
        if (!res.ok) {
          setError(data.error ?? "Não foi possível enviar o código.");
          return;
        }
        setNotice(
          data.message ??
            "Se existir uma conta com esse e-mail, enviamos um código de recuperação."
        );
        setMode("reset");
        return;
      }

      const loginEmail = payload?.email ?? email;
      const loginPassword = payload?.password ?? password;
      const endpoint = mode === "register" ? "register" : mode === "reset" ? "reset-password" : "login";
      const body =
        mode === "register"
          ? { name, email: loginEmail, password: loginPassword }
          : mode === "reset"
            ? { email: loginEmail, code: normalizeResetCode(code), password: loginPassword }
            : { email: loginEmail, password: loginPassword };

      const res = await fetch(`/api/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível concluir. Tente novamente.");
        return;
      }
      window.location.href = "/";
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  function demoLogin() {
    changeMode("login");
    setEmail("demo@local");
    setPassword("demo1234");
    void submit({ email: "demo@local", password: "demo1234" });
  }

  const title =
    mode === "login"
      ? "Bem-vindo de volta"
      : mode === "register"
        ? "Crie sua conta"
        : mode === "forgot"
          ? "Recuperar senha"
          : "Criar nova senha";
  const subtitle =
    mode === "login"
      ? "Entre para acessar seus lançamentos e dashboards."
      : mode === "register"
        ? "Leva menos de um minuto. Seus dados ficam separados dos de outros usuários."
        : mode === "forgot"
          ? "Informe seu e-mail e enviaremos um código de recuperação."
          : "Digite o código que chegou no seu e-mail e escolha uma nova senha.";

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 shadow-lg shadow-brand-500/30">
            <ChartNoAxesColumn className="h-6 w-6" />
          </div>
          <div>
            <p className="text-base font-semibold">Finanças</p>
            <p className="text-xs text-slate-400">controle pessoal</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">
            Suas finanças em um só lugar, do iPhone ao computador.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Um painel feito para o seu jeito de controlar o dinheiro: lançamentos rápidos,
            categorias, contas e dashboards — sem depender de planilha no celular.
          </p>

          <ul className="mt-8 space-y-4 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" />
              <span>Cada pessoa tem seu próprio banco de dados, isolado por usuário.</span>
            </li>
            <li className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" />
              <span>Instale como app no iPhone e no Windows (PWA), sem App Store.</span>
            </li>
            <li className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" />
              <span>Captura em segundos e dados prontos para dashboards.</span>
            </li>
          </ul>
        </div>

        <p className="relative text-[11px] text-slate-500">
          Rodando com Next.js + SQLite. Pronto para migrar para Postgres na nuvem.
        </p>
      </div>

      <div className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white">
              <ChartNoAxesColumn className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">Finanças</p>
              <p className="text-[11px] text-slate-500">controle pessoal</p>
            </div>
          </div>

          <div className="card p-6 sm:p-8">
            {mode === "login" || mode === "register" ? (
              <div className="mb-6 flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => changeMode("login")}
                  className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                    mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => changeMode("register")}
                  className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                    mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
                  }`}
                >
                  Criar conta
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => changeMode("login")}
                className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Voltar para entrar
              </button>
            )}

            <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>

            <form
              className="mt-6 space-y-4"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              {mode === "register" ? (
                <Field label="Seu nome">
                  <input
                    className={`input ${fieldErrors.name ? "border-rose-300" : ""}`}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setFieldErrors((current) => ({ ...current, name: "" }));
                    }}
                    placeholder="Maria Silva"
                    autoComplete="name"
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  <FieldError message={fieldErrors.name} />
                </Field>
              ) : null}

              <Field label="E-mail">
                <div className="relative">
                  {(mode === "forgot" || mode === "reset") && (
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  )}
                  <input
                    className={`input ${mode === "forgot" || mode === "reset" ? "pl-9" : ""} ${
                      fieldErrors.email ? "border-rose-300" : ""
                    }`}
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setFieldErrors((current) => ({ ...current, email: "" }));
                    }}
                    placeholder="voce@email.com"
                    autoComplete="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    readOnly={mode === "reset"}
                  />
                </div>
                <FieldError message={fieldErrors.email} />
              </Field>

              {mode === "reset" ? (
                <Field label="Código recebido por e-mail">
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className={`input pl-9 font-mono tracking-[0.28em] ${fieldErrors.code ? "border-rose-300" : ""}`}
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                        setFieldErrors((current) => ({ ...current, code: "" }));
                      }}
                      placeholder="000000"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      aria-invalid={Boolean(fieldErrors.code)}
                    />
                  </div>
                  <FieldError message={fieldErrors.code} />
                </Field>
              ) : null}

              {mode !== "forgot" ? (
                <Field label={mode === "reset" ? "Nova senha" : "Senha"}>
                  <PasswordInput
                    value={password}
                    onChange={(value) => {
                      setPassword(value);
                      setFieldErrors((current) => ({ ...current, password: "" }));
                    }}
                    placeholder={mode === "login" ? "Sua senha" : "Mínimo 8 caracteres, com letras e números"}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    error={fieldErrors.password}
                  />
                </Field>
              ) : null}

              {mode === "login" ? (
                <div className="-mt-1 text-right">
                  <button
                    type="button"
                    onClick={() => changeMode("forgot")}
                    className="text-[11px] font-semibold text-brand-700 hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              ) : null}

              {mode === "register" || mode === "reset" ? (
                <Field label="Confirmar senha">
                  <PasswordInput
                    value={confirmPassword}
                    onChange={(value) => {
                      setConfirmPassword(value);
                      setFieldErrors((current) => ({ ...current, confirmPassword: "" }));
                    }}
                    placeholder="Repita a senha"
                    autoComplete="new-password"
                    error={fieldErrors.confirmPassword}
                  />
                </Field>
              ) : null}

              {notice ? (
                <div className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
                  {notice}
                </div>
              ) : null}

              {error ? (
                <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                  {error}
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {mode === "login"
                  ? "Entrar"
                  : mode === "register"
                    ? "Criar conta"
                    : mode === "forgot"
                      ? "Enviar código"
                      : "Salvar nova senha"}
              </Button>
            </form>

            {mode === "reset" ? (
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setNotice(null);
                  setError(null);
                }}
                className="mt-4 w-full text-center text-[11px] font-semibold text-brand-700 hover:underline"
              >
                Não recebeu? Enviar outro código
              </button>
            ) : null}

            {mode === "login" ? (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">ou</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <Button variant="secondary" className="w-full" onClick={demoLogin} disabled={loading}>
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  Entrar com os dados da planilha
                </Button>
                <p className="mt-2 text-center text-[11px] text-slate-400">
                  demo@local · demo1234 — já com 1.397 lançamentos importados
                </p>
              </>
            ) : null}

            {mode === "forgot" ? (
              <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
                O código vale por 15 minutos. Se não chegar, confira o spam.
              </p>
            ) : null}
          </div>

          <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
            Dica: no iPhone, abra no Safari e use “Adicionar à Tela de Início” para virar app.
          </p>
        </div>
      </div>
    </div>
  );
}
