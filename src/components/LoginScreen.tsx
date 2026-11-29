import React, { useState } from 'react';
import { Lock, Mail, ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import { auth, signInWithEmailAndPassword } from '../lib/firebase';

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    setError('');

    if (!cleanedEmail || !password) {
      setError('الرجاء إدخال البريد الإلكتروني وكلمة المرور');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, cleanedEmail, password);
      setPassword('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password'
      ) {
        setError('البريد الإلكتروني أو كلمة المرور غير صحيحة');
      } else if (code === 'auth/invalid-email') {
        setError('صيغة البريد الإلكتروني غير صحيحة');
      } else {
        setError('حدث خطأ أثناء تسجيل الدخول');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F8FA]">
      {/* Brand architectural panel */}
      <div className="relative hidden lg:flex lg:col-span-5 xl:col-span-6 bg-[#0C0D10] text-white flex-col justify-between p-12 overflow-hidden">
        {/* Subtle architectural grid lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-32 w-[460px] h-[460px] rounded-full bg-[#EAB308]/10 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#EAB308] text-[#0C0D10] flex items-center justify-center font-mono text-xl font-bold tracking-tight">
            V
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold tracking-wider text-white">
              VNDR
            </span>
            <span className="text-neutral-500 text-sm">/</span>
            <span className="text-sm font-medium text-neutral-300">
              لوحة الإدارة
            </span>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="text-3xl xl:text-4xl font-bold leading-snug tracking-tight text-white [text-wrap:balance]">
            إدارة عمليات فندر بدقة ووضوح في مكان واحد.
          </h1>
          <p className="text-[15px] leading-relaxed text-neutral-400">
            متابعة حسابات العملاء، تنسيق الشحنات ضمن السعة المعتمدة، وإدارة
            الطلبات والأسعار بتحديث مباشر.
          </p>

          <div className="pt-6 border-t border-white/10 grid grid-cols-3 gap-6">
            <div>
              <div className="text-xs text-neutral-400 mb-1">المستخدمون</div>
              <div className="text-sm font-medium text-neutral-200">
                أكواد وحسابات
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-400 mb-1">الشحنات</div>
              <div className="text-sm font-medium text-neutral-200">
                تتبع السعة 99
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-400 mb-1">الطلبات</div>
              <div className="text-sm font-medium text-neutral-200">
                حساب فوري د.ع
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-neutral-500 flex items-center gap-2">
          <span>فندر VNDR</span>
          <span aria-hidden="true">·</span>
          <span>بوابة الإدارة المعتمدة</span>
        </div>
      </div>

      {/* Sign-in form panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px]">
          {/* Mobile brand mark */}
          <div className="flex lg:hidden items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-[#0C0D10] text-[#EAB308] flex items-center justify-center font-mono text-lg font-bold">
              V
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-base font-bold text-[#0C0D10]">
                VNDR
              </span>
              <span className="text-neutral-400 text-xs">/</span>
              <span className="text-sm font-semibold text-neutral-600">
                لوحة الإدارة
              </span>
            </div>
          </div>

          <div className="bg-white border border-neutral-200/90 rounded-2xl p-7 sm:p-9">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-[#111318] tracking-tight mb-1.5">
                تسجيل الدخول
              </h2>
              <p className="text-sm text-neutral-500">
                أدخل بيانات حساب الإدارة للمتابعة إلى لوحة فندر.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="admin-email-input"
                  className="block text-[13px] font-semibold text-neutral-700 mb-2"
                >
                  البريد الإلكتروني
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-email-input"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@domain.com"
                    autoComplete="email"
                    className="w-full h-11 pr-10 pl-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-[#111318] placeholder:text-neutral-400 text-left focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/40 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block text-[13px] font-semibold text-neutral-700 mb-2"
                >
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password-input"
                    type="password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full h-11 pr-10 pl-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-[#111318] placeholder:text-neutral-400 text-left focus:outline-none focus:border-[#0C0D10] focus:ring-2 focus:ring-[#EAB308]/40 transition-colors"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[13px] font-medium"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#0C0D10] hover:bg-[#1E2028] disabled:opacity-60 text-[#EAB308] font-semibold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB308] focus-visible:ring-offset-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق...</span>
                  </>
                ) : (
                  <>
                    <span>تسجيل الدخول</span>
                    <ArrowLeft className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
