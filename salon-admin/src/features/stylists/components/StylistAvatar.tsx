import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { compressStylistAvatarFile } from '@/features/stylists/utils/image-upload';

const AVATAR_GRADIENTS = [
  'from-indigo-600 to-violet-600 text-white border-indigo-400/40',
  'from-emerald-600 to-teal-600 text-white border-emerald-400/40',
  'from-sky-600 to-blue-600 text-white border-sky-400/40',
  'from-rose-600 to-pink-600 text-white border-rose-400/40',
  'from-amber-500 to-orange-600 text-white border-amber-400/40',
  'from-violet-600 to-fuchsia-600 text-white border-violet-400/40',
];

function getToneIndex(name: string, indexHint?: number): number {
  if (indexHint !== undefined) return Math.abs(indexHint) % AVATAR_GRADIENTS.length;
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return sum % AVATAR_GRADIENTS.length;
}

interface StylistAvatarProps {
  name: string;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  circular?: boolean;
  className?: string;
  indexHint?: number;
  statusDotClass?: string;
  editable?: boolean;
  onUploadPhoto?: (dataUrl: string) => Promise<unknown> | void;
  onUploadError?: (message: string) => void;
}

export function StylistAvatar({
  name,
  imageUrl,
  size = 'md',
  circular = false,
  className = '',
  indexHint,
  statusDotClass,
  editable = false,
  onUploadPhoto,
  onUploadError,
}: StylistAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const initial = (name || '').trim().charAt(0).toUpperCase() || 'S';
  const toneClass = AVATAR_GRADIENTS[getToneIndex(name || '', indexHint)];

  const dimClass =
    size === 'sm'
      ? 'h-9 w-9 text-sm'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : size === 'xl'
          ? 'h-16 w-16 text-xl sm:h-20 sm:w-20 sm:text-2xl'
          : 'h-11 w-11 text-base';

  const hasValidPhoto = Boolean(imageUrl && !imgFailed);
  const radiusClass = circular ? 'rounded-full' : 'rounded-2xl';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadPhoto) return;
    try {
      const dataUrl = await compressStylistAvatarFile(file);
      await onUploadPhoto(dataUrl);
    } catch (err) {
      onUploadError?.(
        err instanceof Error ? err.message : 'Unable to upload photo.',
      );
    }
  };

  return (
    <div className="relative inline-flex shrink-0">
      {hasValidPhoto ? (
        <img
          src={imageUrl!}
          alt={name}
          onError={() => setImgFailed(true)}
          onClick={editable ? () => inputRef.current?.click() : undefined}
          className={`${dimClass} ${radiusClass} border border-mintborder/60 object-cover shadow-sm ${
            editable ? 'cursor-pointer' : ''
          } ${className}`}
        />
      ) : (
        <span
          onClick={editable ? () => inputRef.current?.click() : undefined}
          className={`${dimClass} ${radiusClass} flex items-center justify-center border bg-gradient-to-br font-extrabold shadow-xs ${toneClass} ${
            editable ? 'cursor-pointer' : ''
          } ${className}`}
        >
          {initial}
        </span>
      )}

      {statusDotClass ? (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface ${statusDotClass}`}
        />
      ) : null}

      {editable ? (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label="Upload stylist profile photo"
            title="Upload profile photo"
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-surface text-ink shadow-md transition hover:border-brand hover:text-brand ${
              circular ? 'bottom-0 right-0' : '-bottom-1 -right-1'
            }`}
          >
            <Camera size={12} />
          </button>
        </>
      ) : null}
    </div>
  );
}
