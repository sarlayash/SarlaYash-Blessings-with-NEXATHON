import { useEffect, useState } from 'react';
import { CHAMPIONSHIP_CONFIG, type CredentialRecord } from '../data/championship';
import { RoyalTimeService } from '../domain/NexathonOOP';
import { generateVerificationQrDataUrl } from '../lib/exporters';

interface CredentialPreviewProps {
  record: CredentialRecord;
  mode: 'certificate' | 'lor';
}

export function CredentialPreview({ record, mode }: CredentialPreviewProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const issuedStamp =
    record.issuedAtDisplay ?? `${RoyalTimeService.formatFullDateTime()} IST`;

  useEffect(() => {
    let active = true;
    generateVerificationQrDataUrl(record.id)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [record.id]);

  if (mode === 'lor') {
    return (
      <article className="print-only-sheet parchment-sheen border border-[#D8CEBE] bg-[#FDFBF7] shadow-sm overflow-hidden max-w-3xl mx-auto">
        <div className="bg-[#0E1726] px-8 py-7 border-b-4 border-[#C9A24B] flex items-center justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#E8CE82] shrink-0 bg-[#162338]">
              <img
                src={CHAMPIONSHIP_CONFIG.assets.goldSeal}
                alt="NEXATHON Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.16em] text-[#E8CE82] font-medium">
                {CHAMPIONSHIP_CONFIG.fullTitle}
              </p>
              <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-white leading-tight mt-0.5">
                Letter of Recognition
              </h3>
            </div>
          </div>
          <div className="text-right hidden sm:block shrink-0">
            <p className="text-[10px] tracking-[0.14em] text-[#C9A24B] font-mono">REFERENCE</p>
            <p className="text-xs font-mono text-white tabular-nums mt-1">{record.id}</p>
          </div>
        </div>

        <div className="px-8 sm:px-12 py-10 space-y-6 text-[#2B2825]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#5E5850] pb-4 border-b border-[#E5DFD5]">
            <span>Issued (IST): {issuedStamp}</span>
            <span>
              Event: {record.date} · {record.edition} · {record.prizeAmount}
            </span>
          </div>

          <h4 className="font-serif text-2xl font-semibold text-[#0E1726]">
            To Whom It May Concern,
          </h4>

          <div className="space-y-4 text-[15px] leading-relaxed max-w-[68ch]">
            <p>
              This letter formally certifies and commends{' '}
              <strong className="font-semibold text-[#0E1726]">{record.name}</strong> for
              exceptional competitive performance as{' '}
              <strong className="font-semibold text-[#0E1726]">{record.title}</strong> in{' '}
              {record.edition} — {CHAMPIONSHIP_CONFIG.fullTitle}, India’s monthly
              career-readiness championship.
            </p>
            <p>
              Competing within the{' '}
              <span className="font-medium text-[#0E1726]">{record.track}</span> discipline,{' '}
              {record.name} achieved a verified score of{' '}
              <span className="font-mono font-medium text-[#0E1726] tabular-nums">
                {record.score}
              </span>{' '}
              across a disciplined 180-minute sitting covering quantitative reasoning, applied
              technical craft, and executive communication, earning the{' '}
              <span className="font-semibold text-[#8A611C]">{record.prizeAmount}</span>{' '}
              Monthly Championship Award.
            </p>
            <p>
              We endorse this distinction as an authentic, independently verifiable record of
              merit and intellectual composure suitable for academic admissions and technical
              hiring reviews.
            </p>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-[#E5DFD5] py-5 text-xs">
            <div>
              <dt className="text-[#8A611C] font-medium">Recipient</dt>
              <dd className="mt-1 font-medium text-[#0E1726] truncate">{record.name}</dd>
            </div>
            <div>
              <dt className="text-[#8A611C] font-medium">Award Grant</dt>
              <dd className="mt-1 font-mono font-medium text-[#0E1726] tabular-nums">
                {record.prizeAmount} / mo
              </dd>
            </div>
            <div>
              <dt className="text-[#8A611C] font-medium">Verified Score</dt>
              <dd className="mt-1 font-mono font-medium text-[#0E1726] tabular-nums">
                {record.score}
              </dd>
            </div>
            <div>
              <dt className="text-[#8A611C] font-medium">Standing</dt>
              <dd className="mt-1 font-medium text-[#0E1726]">
                {record.status === 'valid' ? 'Verified Valid' : 'Revoked'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-8 pt-2">
            <div>
              <p className="font-serif italic text-4xl text-[#0E1726] leading-none">Kapil</p>
              <div className="w-48 border-b border-[#0E1726] mt-2 mb-2" />
              <p className="text-sm font-semibold text-[#141311]">Kapil</p>
              <p className="text-xs text-[#5E5850]">Founder & Authorised Signatory</p>
              <p className="text-xs text-[#5E5850]">{CHAMPIONSHIP_CONFIG.fullTitle}</p>
            </div>
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-[#C9A24B] bg-[#060C18] shrink-0 mx-auto sm:mx-0">
              <img
                src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
                alt="SarlaYash Blessings Official Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-[11px] text-[#5E5850]">Public verification</p>
                <p className="text-xs font-mono text-[#0E1726] tabular-nums">{record.id}</p>
              </div>
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`QR code verifying ${record.id}`}
                  className="w-20 h-20 border border-[#D8CEBE] bg-white p-1"
                />
              ) : (
                <div className="w-20 h-20 border border-[#D8CEBE] bg-white" />
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="print-only-sheet parchment-sheen border border-[#9A6F26]/70 bg-[#FDFBF7] p-3 sm:p-4 shadow-sm">
      <div className="border border-[#C9A24B]/80 overflow-hidden">
        {/* Top Midnight Header */}
        <div className="bg-[#0E1726] px-6 sm:px-10 py-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#E8CE82] shrink-0 bg-[#162338]">
              <img
                src={CHAMPIONSHIP_CONFIG.assets.goldSeal}
                alt="NEXATHON Official Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.16em] text-[#E8CE82] font-medium truncate">
                {CHAMPIONSHIP_CONFIG.fullTitle}
              </p>
              <p className="text-xs font-mono text-[#D9CFC0] mt-0.5 truncate">
                {CHAMPIONSHIP_CONFIG.poweredBy} · {record.edition} · Monthly Award{' '}
                {record.prizeAmount}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 hidden sm:block">
            <p className="text-[10px] tracking-[0.12em] text-[#C9A24B] font-mono">
              REGISTRY ID
            </p>
            <p className="text-xs font-mono text-white tabular-nums mt-0.5">{record.id}</p>
          </div>
        </div>

        {/* Certificate Body */}
        <div className="px-6 sm:px-12 py-10 sm:py-12 text-center space-y-6">
          <p className="text-xs font-medium tracking-[0.18em] text-[#8A611C]">
            Official Charter of Recognition
          </p>

          <h3 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#0E1726] leading-[1.05]">
            Certificate of Championship
          </h3>

          <div className="flex items-center justify-center gap-3">
            <span className="h-px w-16 sm:w-28 bg-[#C9A24B]" />
            <span className="w-2 h-2 rotate-45 bg-[#C9A24B]" aria-hidden="true" />
            <span className="h-px w-16 sm:w-28 bg-[#C9A24B]" />
          </div>

          <p className="text-sm sm:text-base text-[#5E5850]">
            This certifies with highest distinction that
          </p>

          <div>
            <p className="font-serif italic text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#0E1726] leading-tight">
              {record.name}
            </p>
            <div className="w-64 sm:w-96 h-px bg-[#D8CEBE] mx-auto mt-3" />
          </div>

          <p className="text-sm sm:text-[15px] leading-relaxed text-[#2B2825] max-w-2xl mx-auto">
            has earned the title of{' '}
            <strong className="font-semibold text-[#0E1726]">{record.title}</strong> in{' '}
            {record.edition}, excelling in the{' '}
            <strong className="font-semibold text-[#0E1726]">{record.track}</strong> discipline
            to receive the{' '}
            <strong className="font-semibold text-[#8A611C]">{record.prizeAmount}</strong>{' '}
            Monthly Championship Award.
          </p>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 border-y border-[#E5DFD5] py-5 max-w-3xl mx-auto text-center">
            <div>
              <dt className="text-[11px] font-medium text-[#8A611C]">Final Score</dt>
              <dd className="text-sm font-mono font-medium text-[#0E1726] tabular-nums mt-1">
                {record.score}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#8A611C]">Monthly Grant</dt>
              <dd className="text-sm font-mono font-medium text-[#0E1726] tabular-nums mt-1">
                {record.prizeAmount}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#8A611C]">Award Date</dt>
              <dd className="text-sm font-mono font-medium text-[#0E1726] tabular-nums mt-1">
                {record.date}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#8A611C]">Standing</dt>
              <dd className="text-sm font-mono font-medium text-[#0E1726] mt-1">
                {record.source === 'specimen'
                  ? 'Specimen'
                  : record.status === 'valid'
                  ? 'Authentic'
                  : 'Revoked'}
              </dd>
            </div>
          </dl>

          <p className="text-[11px] font-mono text-[#5E5850]">
            Issued Timestamp (IST): <span className="text-[#0E1726]">{issuedStamp}</span>
          </p>

          {/* Footer Signature + Emblem + QR */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-8 max-w-3xl mx-auto pt-4">
            <div className="text-center sm:text-left">
              <p className="font-serif italic text-4xl text-[#0E1726] leading-none">Kapil</p>
              <div className="w-44 h-px bg-[#0E1726] mt-2 mb-1.5 mx-auto sm:mx-0" />
              <p className="text-xs font-semibold text-[#141311]">Kapil</p>
              <p className="text-[11px] text-[#5E5850]">Authorised Signatory</p>
            </div>

            <div className="w-20 h-20 rounded-full overflow-hidden bg-[#060C18] border-2 border-[#C9A24B] flex items-center justify-center shrink-0">
              <img
                src={CHAMPIONSHIP_CONFIG.assets.officialLogo}
                alt="SarlaYash Blessings Official Seal"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-[11px] text-[#5E5850]">Scan to verify</p>
                <p className="text-xs font-mono text-[#0E1726] tabular-nums">{record.id}</p>
              </div>
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`QR verification code for ${record.id}`}
                  className="w-16 h-16 border border-[#D8CEBE] bg-white p-1"
                />
              ) : (
                <div className="w-16 h-16 border border-[#D8CEBE] bg-white" />
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
