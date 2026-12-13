import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { svApi, ApiClientError } from '../../lib/api';
import { useVisitStore } from '../../store/visitStore';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Field, inputBaseClass } from '../../components/Field';

export function TokenGate() {
  const location = useLocation();
  const navigate = useNavigate();
  const setSession = useVisitStore((s) => s.setSession);
  const existingContext = useVisitStore((s) => s.context);

  // Extract token from hash: /sv#t=<token> or query ?t=<token>
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const queryParams = new URLSearchParams(location.search);
  const urlToken = hashParams.get('t') || queryParams.get('t') || '';

  const [token, setToken] = useState(urlToken || 'demo-nusantara');
  const [phase, setPhase] = useState<'EXCHANGING' | 'ERROR' | 'OTP'>('EXCHANGING');
  const [errorMsg, setErrorMsg] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [rmInfo, setRmInfo] = useState<{ id: string; name: string; mobileMasked: string } | null>(
    null
  );
  const [staffId, setStaffId] = useState('');
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);

  const exchangeToken = async (tok: string) => {
    setPhase('EXCHANGING');
    setErrorMsg('');
    try {
      const res = await svApi.createSession(tok);
      if (import.meta.env.VITE_DEMO_MODE === 'true') {
        // Demo: the RM opens the link from the application, so skip the OTP step.
        const verified = await svApi.verifySession(res.sessionId, res.rm.id, '123456');
        setSession(verified.authToken, verified.context);
        navigate('/sv', { replace: true });
        return;
      }
      setSessionId(res.sessionId);
      setRmInfo(res.rm);
      setStaffId(res.rm.id);
      setPhase('OTP');
    } catch (err) {
      setPhase('ERROR');
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'This site visit link is invalid or expired.'
      );
    }
  };

  useEffect(() => {
    // If no token in hash and user already has an active session in IndexedDB, resume directly
    if (!urlToken && existingContext) {
      navigate('/sv', { replace: true });
      return;
    }
    exchangeToken(urlToken || 'demo-nusantara');
  }, [urlToken]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!staffId.trim() || otp.trim().length !== 6) {
      setErrorMsg('Enter your Staff ID and the 6-digit OTP sent to your registered mobile.');
      return;
    }
    setVerifying(true);
    try {
      const res = await svApi.verifySession(sessionId, staffId, otp.trim());
      setSession(res.authToken, res.context);
      navigate('/sv', { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Verification failed. Please try again.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AppShell showWorkspaceRails={false}>
      <div className="mx-auto max-w-md space-y-5 pt-4">
        {phase === 'EXCHANGING' && (
          <div className="rounded-card border border-line bg-surface p-6 text-center space-y-3">
            <KeyRound className="mx-auto h-8 w-8 text-primary animate-pulse" aria-hidden="true" />
            <h1 className="text-22 font-semibold text-ink">Opening site visit</h1>
            <p className="text-14 text-muted">
              Loading the application details...
            </p>
          </div>
        )}

        {phase === 'ERROR' && (
          <div className="rounded-card border border-danger/30 bg-surface p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-22 font-semibold text-ink">Link unavailable</h1>
                <p className="mt-1 text-14 text-muted">{errorMsg}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <a
                href={import.meta.env.VITE_CRM_URL || '#'}
                className="inline-flex min-h-[48px] items-center justify-center rounded-card bg-primary px-5 text-16 font-medium text-white hover:bg-primary-hover"
              >
                Request a new link from CRM
              </a>
              {import.meta.env.VITE_DEMO_MODE === 'true' && (
                <div className="border-t border-line pt-3 space-y-2">
                  <p className="text-12 font-medium text-muted">Demo tokens:</p>
                  <div className="flex flex-wrap gap-2">
                    {['demo-nusantara', 'demo-vortex'].map((t) => (
                      <Button
                        key={t}
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setToken(t);
                          exchangeToken(t);
                        }}
                      >
                        Try {t}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {phase === 'OTP' && rmInfo && (
          <div className="rounded-card border border-line bg-surface p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-primary-soft text-primary">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-22 font-semibold text-ink">Staff verification</h1>
                <p className="mt-0.5 text-14 text-muted">
                  Confirm your Staff ID and enter the 6-digit OTP sent to{' '}
                  <strong className="text-ink">{rmInfo.mobileMasked}</strong>.
                </p>
              </div>
            </div>

            {import.meta.env.VITE_DEMO_MODE === 'true' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-primary/25 bg-primary-soft px-3.5 py-2.5 text-12 text-primary font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Demo mode ({token}): OTP is 123456
                </span>
                <Badge tone="primary">{rmInfo.id}</Badge>
              </div>
            )}

            <form onSubmit={handleVerify} className="space-y-4">
              <Field
                id="staff-id"
                label="Staff ID"
                hint={`Assigned RM: ${rmInfo.name} (${rmInfo.id})`}
                required
              >
                <input
                  id="staff-id"
                  type="text"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value.toUpperCase())}
                  placeholder="RM-1042"
                  className={`${inputBaseClass} uppercase`}
                />
              </Field>

              <Field id="staff-otp" label="6-digit OTP" required>
                <input
                  id="staff-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className={`${inputBaseClass} tabular-nums tracking-widest font-semibold`}
                />
              </Field>

              {errorMsg && (
                <p role="alert" className="text-12 font-medium text-danger">
                  {errorMsg}
                </p>
              )}

              <Button type="submit" fullWidth size="lg" loading={verifying}>
                Unlock site visit
              </Button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
