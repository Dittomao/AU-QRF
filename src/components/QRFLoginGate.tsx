import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Shield,
  Smartphone,
} from 'lucide-react';
import { PANEL_TRANSITION } from '../motion/transitions';
import { loginQrfOfficer, type QrfClientSession } from '../services/qrfAuthClient';

interface QRFLoginGateProps {
  activeAlertCount: number;
  onAuthenticated: (session: QrfClientSession) => void;
  onBackToPortal: () => void;
  onOpenClientSos: () => void;
}

export function QRFLoginGate({
  activeAlertCount,
  onAuthenticated,
  onBackToPortal,
  onOpenClientSos,
}: QRFLoginGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setErrorMessage('Enter both your QRF username and password.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const result = await loginQrfOfficer(trimmedUser, password);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    setPassword('');
    onAuthenticated(result.session);
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#14171A] flex flex-col">
      {/* 3-zone top bar matching Alliance Safety editorial layout */}
      <header className="sticky top-0 z-20 bg-[#F7F5F0]/95 backdrop-blur-sm border-b border-[#DFDBD2]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#525962] hover:text-[#14171A] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Portal</span>
          </button>

          <span
            className="text-sm sm:text-base font-bold tracking-tight text-[#14171A] whitespace-nowrap truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alliance QRF Command
          </span>

          <button
            type="button"
            onClick={onOpenClientSos}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#B91C1C] hover:text-[#991B1B] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Client SOS</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 sm:px-8 py-10 sm:py-16">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={PANEL_TRANSITION}
          className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch"
        >
          {/* Left architectural context panel */}
          <section className="lg:col-span-5 rounded-xl bg-[#EFECE6] border border-[#DFDBD2] p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#525962]">
                Main Gate Security HQ · Restricted Console
              </p>

              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14171A] leading-tight"
                style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
              >
                Authorized QRF officer sign-in
              </h1>

              <p className="text-sm text-[#434A53] leading-relaxed">
                Access to the interactive 3D floor-dissection campus command map, active dispatch
                routing, and alert resolution is restricted to stationed Quick Reaction Force
                personnel.
              </p>
            </div>

            <div className="space-y-4 pt-5 border-t border-[#D8D3C8]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums text-[#434A53]">
                <span>5 structures</span>
                <span aria-hidden="true">·</span>
                <span>60 corner beacons</span>
                {activeAlertCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#B91C1C]">
                      {activeAlertCount} active alert{activeAlertCount === 1 ? '' : 's'}
                    </span>
                  </>
                )}
              </div>

              <div className="pt-4 border-t border-[#D8D3C8] space-y-2">
                <p className="text-xs text-[#525962] leading-relaxed">
                  Need emergency help on campus? Students and staff do not need an account to send
                  an SOS alert.
                </p>
                <button
                  type="button"
                  onClick={onOpenClientSos}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:text-[#991B1B] underline-offset-4 hover:underline cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Client SOS Scanner</span>
                </button>
              </div>
            </div>
          </section>

          {/* Right sign-in form */}
          <section className="lg:col-span-7 rounded-xl bg-white border border-[#DFDBD2] p-7 sm:p-8 flex flex-col justify-center">
            <div className="flex items-center gap-3 pb-5 border-b border-[#EFECE6]">
              <div className="w-10 h-10 rounded-lg bg-[#14171A] text-white flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  className="text-lg font-bold tracking-tight text-[#14171A]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  3D QRF Command Sign In
                </h2>
                <p className="text-xs text-[#525962]">
                  Enter officer credentials to unlock the 3D dispatch console.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="qrf-username"
                  className="block text-xs font-semibold text-[#14171A]"
                >
                  Username
                </label>
                <input
                  id="qrf-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Enter QRF officer username"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#FAF8F5] border border-[#D4CFC4] text-sm text-[#14171A] placeholder:text-[#8A919A] focus:outline-none focus:border-[#14171A] focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="qrf-password"
                  className="block text-xs font-semibold text-[#14171A]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="qrf-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Enter officer password"
                    className="w-full h-11 pl-3.5 pr-11 rounded-lg bg-[#FAF8F5] border border-[#D4CFC4] text-sm text-[#14171A] placeholder:text-[#8A919A] focus:outline-none focus:border-[#14171A] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md text-[#525962] hover:text-[#14171A] hover:bg-[#EFECE6] inline-flex items-center justify-center cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {errorMessage && (
                  <motion.div
                    key="qrf-login-error"
                    role="alert"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={PANEL_TRANSITION}
                    className="rounded-lg border border-[#F5C2C7] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Verifying credentials...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Sign In to 3D Command</span>
                  </>
                )}
              </button>
            </form>
          </section>
        </motion.div>
      </main>
    </div>
  );
}
