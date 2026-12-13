// The inputs for each QR type. Values are plain strings (the shared payload builders validate them).
import { Checkbox, SelectField, TextArea, TextField } from '../../components/ui.tsx';
import type { QrFields, QrKind } from '../../../shared/qr.ts';

interface Props {
  kind: QrKind;
  f: QrFields;
  set: (key: string, value: string) => void;
  errorField?: string | undefined;
  error?: string | undefined;
}

export function QrFieldsForm({ kind, f, set, errorField, error }: Props) {
  const val = (k: string) => f[k] ?? '';
  const err = (k: string) => (errorField === k ? error : undefined);
  const text = (k: string, label: string, extra: Partial<Parameters<typeof TextField>[0]> = {}) => (
    <TextField label={label} value={val(k)} onChange={(v) => set(k, v)} error={err(k)} {...extra} />
  );
  switch (kind) {
    case 'url':
      return <div className="form-grid">{text('url', 'Web address', { type: 'url', required: true, placeholder: 'https://example.in/menu', className: 'span-2' })}</div>;
    case 'whatsapp':
      return (
        <div className="form-grid">
          {text('phone', 'WhatsApp number', { type: 'tel', required: true, hint: 'With the country code, for example +91 90000 12345.' })}
          <TextArea label="Message typed for them (optional)" value={val('message')} onChange={(v) => set('message', v)} maxLength={500} rows={3} hint="Shows in their chat box; they still choose to send it." className="span-2" />
        </div>
      );
    case 'upi':
      return (
        <div className="form-grid">
          {text('vpa', 'UPI ID (VPA)', { required: true, placeholder: 'shopname@okbank', spellCheck: false, hint: 'The UPI ID payments go to. Check it with a ₹1 test payment before printing.' })}
          {text('payee', 'Payee name', { required: true, maxLength: 50, hint: 'As registered with the bank, so the payer sees a name they recognise.' })}
          {text('amount', 'Amount in ₹ (optional)', { inputMode: 'decimal', placeholder: 'Leave empty to let the payer type it' })}
          {text('note', 'Payment note (optional)', { maxLength: 50, placeholder: 'Invoice number or order' })}
        </div>
      );
    case 'review':
      return (
        <div className="form-grid">
          {text('place', 'Google Place ID or review link', { required: true, className: 'span-2', spellCheck: false, hint: 'Find the Place ID with Google’s Place ID Finder, or paste the "Ask for reviews" link from the Business Profile.' })}
        </div>
      );
    case 'phone':
      return <div className="form-grid">{text('phone', 'Phone number', { type: 'tel', required: true, hint: 'With the country code.' })}</div>;
    case 'vcard':
      return (
        <div className="form-grid">
          {text('name', 'Name', { required: true })}
          {text('org', 'Business')}
          {text('title', 'Role')}
          {text('phone', 'Phone', { type: 'tel' })}
          {text('email', 'Email', { type: 'email' })}
          {text('url', 'Website', { type: 'url' })}
          <TextArea label="Address" value={val('address')} onChange={(v) => set('address', v)} maxLength={200} rows={2} className="span-2" />
        </div>
      );
    case 'wifi':
      return (
        <div className="form-grid">
          {text('ssid', 'Network name (SSID)', { required: true, spellCheck: false })}
          <SelectField
            label="Security"
            value={val('security') || 'WPA'}
            onChange={(v) => set('security', v)}
            options={[
              { value: 'WPA', label: 'WPA / WPA2 / WPA3 (most routers)' },
              { value: 'WEP', label: 'WEP (old routers)' },
              { value: 'nopass', label: 'No password' }
            ]}
          />
          {val('security') !== 'nopass' ? text('password', 'Password', { required: true, spellCheck: false, autoComplete: 'off' }) : null}
          <Checkbox label="Hidden network" checked={val('hidden') === 'true'} onChange={(v) => set('hidden', v ? 'true' : '')} />
        </div>
      );
    case 'text':
      return (
        <div className="form-grid">
          <TextArea label="Text" value={val('text')} onChange={(v) => set('text', v)} maxLength={1000} rows={4} className="span-2" />
        </div>
      );
  }
}
