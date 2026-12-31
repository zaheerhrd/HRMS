import React, { useState } from 'react';
import {
  Building2,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Clock,
  CheckCircle2,
  Users,
  CalendarCheck,
  FileSpreadsheet,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

interface LoginPageProps {
  sessionExpired?: boolean;
}

export const LoginPage: React.FC<LoginPageProps> = ({ sessionExpired = false }) => {
  const { login, networkError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    sessionExpired ? 'Your session has expired due to inactivity. Please sign in again.' : null
  );
  const [lockoutMinutes, setLockoutMinutes] = useState<number | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLockoutMinutes(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your corporate email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your account password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(trimmedEmail, password);
      if (!result.success) {
        setErrorMessage(result.error || 'Invalid email or password.');
        if (result.remainingMinutes) {
          setLockoutMinutes(result.remainingMinutes);
        }
      }
    } catch {
      setErrorMessage('Unable to communicate with authentication service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Subtle Gradient Blobs */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center z-10">
        {/* Left Branding & Highlights Column (Desktop) */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between text-white pr-6 space-y-8">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                <Building2 className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white leading-tight">Continental Plastic Industries (Pvt) Ltd.</h2>
                <p className="text-xs text-indigo-300 font-medium">Enterprise Human Resource Management System</p>
              </div>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-white leading-snug">
              Secure, unified workforce and operational management.
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Consolidated enterprise portal for personnel records, ZKTeco biometric attendance, statutory payroll,
              leave workflows, and organizational compliance.
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-800 text-xs">
            <div className="flex items-start gap-3">
              <div className="p-1 rounded-md bg-indigo-500/20 text-indigo-400 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-slate-200">Role-Based Access & Data Isolation</span>
                <p className="text-slate-400">Strict multi-company, location, and departmental data scoping.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-1 rounded-md bg-blue-500/20 text-blue-400 mt-0.5">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-slate-200">30-Minute Idle & 8-Hour Absolute Session Security</span>
                <p className="text-slate-400">Automated session lifecycle protection and activity sliding renewal.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-1 rounded-md bg-emerald-500/20 text-emerald-400 mt-0.5">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-slate-200">Centralized Audit & Failed Lockout Defense</span>
                <p className="text-slate-400">5-attempt lockout policy with 15-minute cool-down protection.</p>
              </div>
            </div>
          </div>

          <div className="pt-2 text-[11px] text-slate-400">
            © {new Date().getFullYear()} Continental Plastic Industries (Pvt) Ltd. All rights reserved. Authorized employee access only.
          </div>
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-6 w-full">
          <div className="bg-white rounded-2xl shadow-2xl p-8 sm:p-10 border border-slate-100">
            {/* Mobile Branding Header */}
            <div className="lg:hidden flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
              <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 leading-tight">Continental Plastic Industries (Pvt) Ltd.</h2>
                <p className="text-xs text-indigo-600 font-medium">Enterprise HRMS Portal</p>
              </div>
            </div>

            <div className="mb-6">
              <h3 className="text-xl font-bold text-slate-900">Sign in to your account</h3>
              <p className="text-xs text-slate-500 mt-1">Enter your corporate credentials to access your HRMS workspace.</p>
            </div>

            {/* Error & Warning Banners */}
            {networkError && (
              <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold block">Server Connection Issue</span>
                  {networkError}
                </div>
              </div>
            )}

            {errorMessage && (
              <div className={`mb-4 p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
                lockoutMinutes
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                {lockoutMinutes ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold block">
                    {lockoutMinutes ? 'Account Temporarily Locked' : 'Authentication Notice'}
                  </span>
                  {errorMessage}
                  {lockoutMinutes && (
                    <span className="block mt-1 font-medium text-rose-700">
                      Remaining cool-down: {lockoutMinutes} minute(s).
                    </span>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="email-input">
                  Corporate Email
                </label>
                <div className="relative rounded-lg shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    id="email-input"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    disabled={isSubmitting}
                    className="block w-full pl-9 pr-3 py-2.5 text-xs text-slate-900 bg-slate-50/50 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="password-input">
                    Password
                  </label>
                  <span className="text-[11px] text-slate-400">Standard or first-login key</span>
                </div>
                <div className="relative rounded-lg shadow-2xs">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    disabled={isSubmitting}
                    className="block w-full pl-9 pr-10 py-2.5 text-xs text-slate-900 bg-slate-50/50 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:bg-white transition-all disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 focus:outline-hidden cursor-pointer"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 shadow-md transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to HRMS</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col gap-2 text-center text-[11px] text-slate-400">
              <p>
                Forgot your password or locked out? Contact your designated System Administrator or HR Operations.
              </p>
              <div className="inline-flex items-center justify-center gap-1.5 text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Protected by Enterprise Session & Lockout Defense</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
