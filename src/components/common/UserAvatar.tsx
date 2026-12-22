import { useState } from 'react';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-24 w-24 sm:h-28 sm:w-28 text-3xl',
};

export function UserAvatar({ src, name, size = 'md', className = '' }: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = src?.trim() || '';
  const showImage = Boolean(cleanSrc) && failedSrc !== cleanSrc;
  const initial = (name || 'U').trim().slice(0, 1).toUpperCase() || 'U';

  return (
    <div
      className={`rounded-full overflow-hidden border border-white/15 bg-gradient-to-br from-[#8B5CF6]/70 via-[#251A3E] to-[#E50914]/60 flex items-center justify-center font-semibold text-white shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {showImage ? (
        <img
          src={cleanSrc}
          alt={name || 'User avatar'}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(cleanSrc)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </div>
  );
}
