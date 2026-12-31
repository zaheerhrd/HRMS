import React, { useState, useEffect } from 'react';
import { getEmployeeInitials, isSafeProfilePhotoSrc } from '../../utils/profilePhoto.ts';

interface EmployeeAvatarProps {
  src?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  className?: string;
  alt?: string;
}

export const EmployeeAvatar: React.FC<EmployeeAvatarProps> = ({
  src,
  firstName,
  lastName,
  fullName,
  className = 'w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold',
  alt,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const safeSrc = !imgFailed && isSafeProfilePhotoSrc(src) ? (src as string) : null;
  const initials = getEmployeeInitials(firstName, lastName, fullName);
  const label = alt || fullName || `${firstName || ''} ${lastName || ''}`.trim() || 'Employee';

  return (
    <div
      className={`flex items-center justify-center shrink-0 overflow-hidden select-none ${className}`}
      title={label}
    >
      {safeSrc ? (
        <img
          src={safeSrc}
          alt={label}
          className="w-full h-full object-cover object-top"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
};
