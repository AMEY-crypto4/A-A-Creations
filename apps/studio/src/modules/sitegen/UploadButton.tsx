// File picker that uploads one or more images to the site (base64 JSON). The browser checks type and size for
// a quick message; the server checks the real bytes again, strips metadata and stores the file.
import { useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import { errorMessage, post } from '../../api.ts';
import { Icon } from '../../components/Icon.tsx';
import { fileToBase64, MAX_UPLOAD } from './model.ts';
import type { ImageInfo } from './model.ts';

export function UploadButton({
  siteId,
  kind,
  label,
  multiple,
  onUploaded
}: {
  siteId: number;
  kind: 'catalogue' | 'gallery' | 'logo';
  label: string;
  multiple?: boolean;
  onUploaded: (images: ImageInfo[]) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accept = kind === 'logo' ? '.jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml' : '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setError('');
    const done: ImageInfo[] = [];
    const problems: string[] = [];
    for (const f of files.slice(0, 50)) {
      if (f.size > MAX_UPLOAD) {
        problems.push(`${f.name}: over 5 MB. Resize it to about 1600 px wide.`);
        continue;
      }
      try {
        const data = await fileToBase64(f);
        const res = await post<{ image: ImageInfo }>(`/api/sitegen/sites/${siteId}/images`, { kind, filename: f.name, data });
        done.push(res.image);
      } catch (err) {
        problems.push(`${f.name}: ${errorMessage(err)}`);
      }
    }
    setBusy(false);
    if (problems.length) setError(problems.join(' '));
    if (done.length) onUploaded(done);
  };

  return (
    <div className="sg-upload">
      <input id={id} type="file" className="sr-only" accept={accept} multiple={multiple} onChange={(e) => void onPick(e)} disabled={busy} data-testid={`upload-${kind}`} />
      <label htmlFor={id} className={`btn small ${busy ? 'disabled' : ''}`}>
        <Icon name="upload" /> {busy ? 'Uploading…' : label}
      </label>
      {error ? (
        <span className="error small" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
