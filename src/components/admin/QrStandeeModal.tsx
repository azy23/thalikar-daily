import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Printer, X } from 'lucide-react';
import { ThalikarEmblem } from '../newspaper/ThalikarEmblem';
import { APP_NAME } from '../../lib/supabase';

interface QrStandeeModalProps {
  open: boolean;
  locCode: string | null;
  locLabel: string;
  onClose: () => void;
}

export function QrStandeeModal({
  open,
  locCode,
  locLabel,
  onClose,
}: QrStandeeModalProps) {
  const [baseUrl, setBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : '',
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');
  const targetUrl = locCode
    ? `${normalizedBase}/today?loc=${encodeURIComponent(locCode)}`
    : `${normalizedBase}/today`;

  useEffect(() => {
    if (!open || !targetUrl) return;
    let cancelled = false;

    QRCode.toDataURL(targetUrl, {
      width: 600,
      margin: 2,
      color: {
        dark: '#2B2118',
        light: '#FAF4E6',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [open, targetUrl]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleAfterPrint = () => {
      document.body.classList.remove('printing-qr-standee');
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('afterprint', handleAfterPrint);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('printing-qr-standee');
      window.removeEventListener('afterprint', handleAfterPrint);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-qr-standee');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('printing-qr-standee');
    }, 800);
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `thalikar-qr-${locCode || 'general'}.png`;
    link.click();
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-ink/60 backdrop-blur-[1px] print:static print:inset-auto print:block print:p-0 print:bg-transparent print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-standee-modal-title"
      onMouseDown={handleBackdropMouseDown}
    >
      <div className="paper-sheet w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden print:static print:max-w-none print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-transparent">
        {/* Pinned Header (always visible) */}
        <div className="no-print shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b-2 border-ink bg-parchment">
          <div className="min-w-0">
            <h2
              id="qr-standee-modal-title"
              className="text-lg sm:text-xl font-bold text-ink"
            >
              ပုံနှိပ်အသင့် QR Standee
            </h2>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              Static QR ဖြစ်သဖြင့် တစ်ကြိမ်ပုံနှိပ်ကပ်ထားရုံဖြင့် နေ့စဉ်
              စာစောင်အသစ် အလိုအလျောက် ပေါ်ပါမည်။
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 p-1.5 border border-rule bg-parchment-light text-ink hover:bg-crimson hover:text-parchment-light hover:border-crimson-dark transition-colors"
            aria-label="ပိတ်မည်"
            title="ပိတ်မည် (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 print:overflow-visible print:p-0">
          <div className="no-print mb-4 space-y-2">
            <label className="block text-xs font-bold font-ui text-ink">
              တကယ့် Website Domain / Base URL (Vercel deploy ပြီးလျှင် အစားထိုးပါ)
            </label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://thalikar-daily.vercel.app"
              className="vintage-input !py-2 text-xs"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] font-ui bg-parchment border border-rule px-2.5 py-1.5">
              <span className="truncate text-ink-muted">{targetUrl}</span>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex items-center gap-1 font-bold text-crimson shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>{copied ? 'ကူးပြီး!' : 'ကူးမည်'}</span>
              </button>
            </div>
          </div>

          {/* Printable Vintage Standee Card */}
          <div className="qr-print-sheet border-4 border-double border-ink bg-parchment-light p-5 sm:p-7 text-center">
            <div className="flex items-center justify-center gap-3 pb-3 border-b-2 border-ink">
              <ThalikarEmblem className="w-12 h-12 sm:w-14 sm:h-14 text-crimson shrink-0" />
              <div className="text-left">
                <p className="text-2xl sm:text-3xl font-bold text-ink leading-tight">
                  {APP_NAME}
                </p>
                <p className="text-[11px] font-ui text-ink-muted">
                  ရှေးဟောင်းစတိုင် နေ့စဉ်သတင်းနှင့် ကြော်ငြာစုံ
                </p>
              </div>
            </div>

            <p className="mt-4 text-base sm:text-lg font-bold text-crimson">
              ဖုန်းကင်မရာဖြင့် ဖတ်ရှုလိုက်ပါ
            </p>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              အက်ပ်သွင်းစရာမလိုဘဲ ယနေ့နောက်ဆုံးထွက် သတင်းစဉ် ချက်ချင်းပေါ်ပါမည်
            </p>

            <div className="my-4 inline-block p-3 border-2 border-ink bg-parchment-light">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${locLabel}`}
                  className="w-48 h-48 sm:w-52 sm:h-52 print:w-64 print:h-64 mx-auto"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 flex items-center justify-center text-xs font-ui text-ink-faint">
                  QR ထုတ်နေပါသည်...
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-rule space-y-1">
              <p className="text-sm font-bold text-ink">{locLabel}</p>
              {locCode && (
                <p className="text-[10px] font-ui text-ink-faint">
                  ကုဒ်: {locCode}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Footer (always visible) */}
        <div className="no-print shrink-0 px-5 py-3.5 border-t border-rule bg-parchment flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="vintage-btn-secondary !py-2 text-xs"
          >
            ပိတ်မည်
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!qrDataUrl}
              className="vintage-btn-secondary !py-2 text-xs"
            >
              <Download className="w-4 h-4" />
              <span>QR PNG သိမ်းမည်</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!qrDataUrl}
              className="vintage-btn-primary !py-2 text-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Print / PDF ထုတ်မည်</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}