// Sign-in gate: first-run setup (password, authenticator app, recovery codes) or sign-in (password + 6-digit
// code or a recovery code). Shows the workbench once signed in; returns to sign-in when the session ends.
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ApiError, UNAUTHORIZED_EVENT, errorMessage, fieldErrors, get, post, saveBlob } from '../api.ts';
import type { FieldErrors } from '../api.ts';
import type { AuthStatus } from '../types.ts';
import { BrandMark } from './Icon.tsx';
import { Checkbox, Notice, TextField } from './ui.tsx';
import { Workbench } from './Shell.tsx';

const PASSWORD_MIN = 12;

export function App() {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [error, setError] = useState('');
  const [sessionEnded, setSessionEnded] = useState(false);
  const [lowCodes, setLowCodes] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await get<AuthStatus>('/api/auth/status'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onUnauthorized = () => {
      setSessionEnded(true);
      void refresh();
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [refresh]);

  const signOut = async () => {
    // Close the workbench first so open pages do not reload (and hit 401s) when the session ends.
    setStatus((s) => (s ? { ...s, authenticated: false } : s));
    try {
      await post('/api/auth/logout');
    } catch {
      // session may already be gone
    }
    setSessionEnded(false);
    setLowCodes(null);
    await refresh();
  };

  if (error && !status) {
    return (
      <AuthFrame title="Studio is not responding">
        <Notice tone="error">{error}</Notice>
        <button type="button" className="btn primary" onClick={() => void refresh()}>
          Try again
        </button>
      </AuthFrame>
    );
  }
  if (!status) return <p className="loading auth-loading">Loading Studio…</p>;
  if (status.setupRequired) return <Setup onDone={() => void refresh()} />;
  if (!status.authenticated) {
    return (
      <Login
        sessionEnded={sessionEnded}
        onDone={(remaining) => {
          setSessionEnded(false);
          setLowCodes(remaining <= 3 ? remaining : null);
          void refresh();
        }}
      />
    );
  }
  const banner =
    lowCodes !== null ? (
      <Notice
        tone="warn"
        title={`Only ${lowCodes} recovery code${lowCodes === 1 ? '' : 's'} left.`}
        action={
          <a className="btn small" href="#/settings?tab=security" onClick={() => setLowCodes(null)}>
            Make new codes
          </a>
        }
      >
        Generate a fresh set in Settings so you never get locked out.
      </Notice>
    ) : null;
  return <Workbench status={status} onSignOut={() => void signOut()} banner={banner} />;
}

function AuthFrame({ title, subtitle, children, steps }: { title: string; subtitle?: string; children: ReactNode; steps?: ReactNode }) {
  return (
    <div className="auth-screen">
      <main className="auth-card">
        <div className="brand">
          <BrandMark size={28} />
          <span>A&amp;A Studio</span>
        </div>
        {steps}
        <h1>{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
        <div className="stack">{children}</div>
      </main>
    </div>
  );
}

function Login({ onDone, sessionEnded }: { onDone: (remaining: number) => void; sessionEnded: boolean }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await post<{ recoveryCodesRemaining: number }>('/api/auth/login', { password, code });
      setPassword('');
      onDone(res.recoveryCodesRemaining);
    } catch (err) {
      setError(errorMessage(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Sign in" subtitle="Studio runs only on this computer. Sign in with your password and the code from your authenticator app.">
      {sessionEnded ? <Notice tone="warn">Your session ended. Sign in again to carry on; your open tabs are kept.</Notice> : null}
      <form onSubmit={submit} className="stack" noValidate>
        <TextField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" required autoFocus />
        <TextField
          label="6-digit code"
          value={code}
          onChange={setCode}
          inputMode="numeric"
          autoComplete="one-time-code"
          hint="From your authenticator app. Lost your phone? Enter a recovery code instead."
          required
          maxLength={20}
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button type="submit" className="btn primary" disabled={busy || !password || !code}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthFrame>
  );
}

interface SetupSecret {
  setupId: string;
  secret: string;
  secretFormatted: string;
  otpauthUri: string;
  qrDataUrl: string;
}

function Setup({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [secret, setSecret] = useState<SetupSecret | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const toStep2 = async (e: FormEvent) => {
    e.preventDefault();
    const errs: FieldErrors = {};
    if (password.length < PASSWORD_MIN) errs.password = `Use at least ${PASSWORD_MIN} characters. A short sentence works well.`;
    if (password !== confirmPw) errs.confirm = 'The passwords do not match.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError('');
    try {
      setSecret(await post<SetupSecret>('/api/auth/setup/start'));
      setStep(2);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (e: FormEvent) => {
    e.preventDefault();
    if (!secret) return;
    setBusy(true);
    setError('');
    try {
      const res = await post<{ recoveryCodes: string[] }>('/api/auth/setup/finish', { setupId: secret.setupId, password, code });
      setCodes(res.recoveryCodes);
      setPassword('');
      setConfirmPw('');
      setStep(3);
    } catch (err) {
      const f = fieldErrors(err);
      if (f.password) {
        setErrors({ password: f.password });
        setStep(1);
      } else if (err instanceof ApiError && /timed out/i.test(err.message)) {
        setError(err.message);
        setSecret(null);
        setStep(1);
      } else {
        setError(f.code ?? errorMessage(err));
      }
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const steps = (
    <ol className="steps" aria-label="Setup steps">
      {['Password', 'Authenticator', 'Recovery codes'].map((label, i) => (
        <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'done' : ''}>
          {i + 1}. {label}
        </li>
      ))}
    </ol>
  );

  if (step === 1) {
    return (
      <AuthFrame title="Welcome to Studio" subtitle="First, choose the password that protects your business data on this computer." steps={steps}>
        <form onSubmit={toStep2} className="stack" noValidate>
          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            hint={`At least ${PASSWORD_MIN} characters. Not used anywhere else.`}
            error={errors.password}
            required
            autoFocus
          />
          <TextField label="Type it again" type="password" value={confirmPw} onChange={setConfirmPw} autoComplete="new-password" error={errors.confirm} required />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" className="btn primary" disabled={busy}>
            Continue
          </button>
        </form>
      </AuthFrame>
    );
  }

  if (step === 2 && secret) {
    return (
      <AuthFrame title="Add Studio to your authenticator app" subtitle="Scan the QR code with Google Authenticator, Microsoft Authenticator, Aegis or similar." steps={steps}>
        <div className="qr-box">
          <img src={secret.qrDataUrl} alt="QR code to add A&A Studio to your authenticator app" width={168} height={168} />
          <div className="stack">
            <div className="small muted">Can't scan? Enter this key by hand (time-based, 6 digits):</div>
            <code className="secret" data-testid="totp-secret">
              {secret.secretFormatted}
            </code>
          </div>
        </div>
        <form onSubmit={finish} className="stack" noValidate>
          <TextField
            label="Enter the 6-digit code the app shows"
            value={code}
            onChange={setCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            required
            autoFocus
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="actions">
            <button type="button" className="btn" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="submit" className="btn primary" disabled={busy || code.replace(/\s/g, '').length !== 6}>
              {busy ? 'Checking…' : 'Verify and finish'}
            </button>
          </div>
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Save your recovery codes" subtitle="Each code signs you in once if you lose your phone. They are shown only now." steps={steps}>
      <div className="codes" data-testid="recovery-codes">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="actions">
        <button
          type="button"
          className="btn"
          onClick={() => saveBlob(new Blob([`A&A Studio recovery codes (each works once)\n\n${codes.join('\n')}\n`], { type: 'text/plain' }), 'studio-recovery-codes.txt')}
        >
          Download as text
        </button>
      </div>
      <Notice tone="warn">Keep them somewhere safe and offline, such as a printed copy or your password manager.</Notice>
      <Checkbox label="I have saved these codes" checked={saved} onChange={setSaved} />
      <button type="button" className="btn primary" disabled={!saved} onClick={onDone}>
        Open Studio
      </button>
    </AuthFrame>
  );
}
