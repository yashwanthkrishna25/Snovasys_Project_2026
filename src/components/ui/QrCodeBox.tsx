import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const QrCodeBox: React.FC<{
  value: string;
  size?: number;
  label?: string;
}> = ({ value, size = 180, label }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: '#222A22',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-xs text-stone-500"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border border-stone-200 bg-white p-3 text-[#222A22] shadow-sm dark:border-moss-700">
      <img src={dataUrl} alt={label || 'QR Code'} width={size} height={size} className="rounded-lg" />
      {label && <span className="mt-2 text-[11px] font-medium !text-[#57534e]">{label}</span>}
    </div>
  );
};

