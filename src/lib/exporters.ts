import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
  CHAMPIONSHIP_CONFIG,
  type CredentialRecord,
  type OfficialBadge,
} from '../data/championship';
import { RoyalTimeService } from '../domain/NexathonOOP';

export async function generateVerificationQrDataUrl(credentialId: string): Promise<string> {
  const baseUrl =
    typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const cleanId = credentialId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 64);
  const verifyUrl = `${baseUrl}?verify=${encodeURIComponent(cleanId)}`;
  return QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0E1726',
      light: '#FDFBF7',
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function triggerDownload(dataUrl: string, filename: string): void {
  const base = filename.split(/[/\\]/).pop() ?? 'nexathon-download';
  const safeName =
    base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim().slice(0, 120) || 'nexathon-download';
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: CanvasTextAlign = 'left'
): number {
  ctx.textAlign = align;
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
  }
  return currentY + lineHeight;
}

function drawCornerFiligree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = '#9A6F26';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(0, 14);
  ctx.lineTo(14, 0);
  ctx.lineTo(56, 0);
  ctx.stroke();

  ctx.fillStyle = '#C9A24B';
  ctx.beginPath();
  ctx.moveTo(14, 6);
  ctx.lineTo(22, 14);
  ctx.lineTo(14, 22);
  ctx.lineTo(6, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function renderCertificateCanvas(record: CredentialRecord): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 2200;
  const height = 1556;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Archival cotton paper background
  ctx.fillStyle = '#FDFBF7';
  ctx.fillRect(0, 0, width, height);

  const paperGlow = ctx.createRadialGradient(width * 0.5, height * 0.35, 100, width * 0.5, height * 0.5, 1200);
  paperGlow.addColorStop(0, 'rgba(201,162,75,0.06)');
  paperGlow.addColorStop(1, 'rgba(14,23,38,0.04)');
  ctx.fillStyle = paperGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle top midnight band
  ctx.fillStyle = '#0E1726';
  ctx.fillRect(56, 56, width - 112, 180);

  // Gold hairline frames
  ctx.strokeStyle = '#9A6F26';
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(82, 82, width - 164, height - 164);

  // Four corner ornaments
  drawCornerFiligree(ctx, 74, 74, 1, 1);
  drawCornerFiligree(ctx, width - 74, 74, -1, 1);
  drawCornerFiligree(ctx, 74, height - 74, 1, -1);
  drawCornerFiligree(ctx, width - 74, height - 74, -1, -1);

  // Seal image on top-left inside navy header
  const sealImg = await loadImage(CHAMPIONSHIP_CONFIG.assets.goldSeal);
  if (sealImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(178, 146, 58, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, 120, 88, 116, 116);
    ctx.restore();
    ctx.strokeStyle = '#E8CE82';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(178, 146, 58, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Header typography
  ctx.fillStyle = '#E8CE82';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SARLAYASH BLESSINGS WITH NEXATHON', width / 2, 134);

  ctx.fillStyle = '#F1EDE5';
  ctx.font = '400 21px "IBM Plex Mono", monospace';
  ctx.fillText(`POWERED BY KAPIL  ·  ${record.edition.toUpperCase()}  ·  MONTHLY GRANT ${record.prizeAmount}`, width / 2, 178);

  // Right serial badge inside header
  ctx.textAlign = 'right';
  ctx.fillStyle = '#C9A24B';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('REGISTRY ID', width - 118, 134);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(record.id, width - 118, 168);

  // Main title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8A611C';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OFFICIAL CHARTER OF RECOGNITION', width / 2, 340);

  ctx.fillStyle = '#0E1726';
  ctx.font = '600 108px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Certificate of Championship', width / 2, 448);

  // Hairline ornament
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 220, 488);
  ctx.lineTo(width / 2 - 24, 488);
  ctx.moveTo(width / 2 + 24, 488);
  ctx.lineTo(width / 2 + 220, 488);
  ctx.stroke();

  ctx.fillStyle = '#C9A24B';
  ctx.beginPath();
  ctx.moveTo(width / 2, 478);
  ctx.lineTo(width / 2 + 10, 488);
  ctx.lineTo(width / 2, 498);
  ctx.lineTo(width / 2 - 10, 488);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5E5850';
  ctx.font = '400 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('This certifies with highest distinction that', width / 2, 566);

  // Recipient Name (auto-fit width so long names never overflow margins)
  ctx.fillStyle = '#0E1726';
  let nameFontSize = 114;
  ctx.font = `600 italic ${nameFontSize}px "Cormorant Garamond", Georgia, serif`;
  while (ctx.measureText(record.name).width > 1650 && nameFontSize > 56) {
    nameFontSize -= 4;
    ctx.font = `600 italic ${nameFontSize}px "Cormorant Garamond", Georgia, serif`;
  }
  ctx.fillText(record.name, width / 2, 696);

  // Underline beneath recipient name
  ctx.strokeStyle = '#D9CFC0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 460, 728);
  ctx.lineTo(width / 2 + 460, 728);
  ctx.stroke();

  // Citation prose
  ctx.fillStyle = '#2B2825';
  ctx.font = '400 30px "Plus Jakarta Sans", sans-serif';
  const bodyText = `has earned the distinction of ${record.title} in ${record.edition}, competing in the ${record.track} discipline, demonstrating analytical clarity, engineering rigor, and executive poise to merit the ${record.prizeAmount} Monthly Championship Award.`;
  wrapCanvasText(ctx, bodyText, width / 2, 804, 1520, 50, 'center');

  // Structured specification row
  const specY = 994;
  ctx.strokeStyle = '#E5DFD5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, specY);
  ctx.lineTo(width - 220, specY);
  ctx.moveTo(220, specY + 116);
  ctx.lineTo(width - 220, specY + 116);
  ctx.stroke();

  const issuedStamp =
    record.issuedAtDisplay || `${RoyalTimeService.formatFullDateTime()} IST`;

  const columns = [
    { label: 'FINAL SCORE', value: record.score },
    { label: 'MONTHLY AWARD', value: record.prizeAmount },
    { label: 'COMPETITION DATE', value: record.date },
    { label: 'TRACK DISCIPLINE', value: record.track.length > 26 ? `${record.track.slice(0, 24)}…` : record.track },
  ];

  columns.forEach((col, i) => {
    const cx = 220 + ((width - 440) / 4) * i + (width - 440) / 8;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8A611C';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(col.label, cx, specY + 42);
    ctx.fillStyle = '#0E1726';
    ctx.font = '500 28px "IBM Plex Mono", monospace';
    ctx.fillText(col.value, cx, specY + 86);
  });

  // Real issuance date & time stamp (IST)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5E5850';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText(`ISSUED TIMESTAMP: ${issuedStamp}`, width / 2, specY + 162);

  // Bottom footer: Signature | Seal | QR Verification
  const footY = 1235;
  // Left signature
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0E1726';
  ctx.font = 'italic 600 64px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Kapil', 220, footY + 48);
  ctx.strokeStyle = '#0E1726';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, footY + 68);
  ctx.lineTo(620, footY + 68);
  ctx.stroke();
  ctx.fillStyle = '#141311';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kapil · Founder & Authorised Signatory', 220, footY + 104);
  ctx.fillStyle = '#5E5850';
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SarlaYash Blessings with NEXATHON', 220, footY + 136);

  // Center embossed official SarlaYash seal
  const certSealImg = sealImg ?? (await loadImage(CHAMPIONSHIP_CONFIG.assets.officialLogo));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#060C18';
  ctx.beginPath();
  ctx.arc(width / 2, footY + 62, 80, 0, Math.PI * 2);
  ctx.fill();
  if (certSealImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, footY + 62, 74, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(certSealImg, width / 2 - 74, footY + 62 - 74, 148, 148);
    ctx.restore();
  }
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(width / 2, footY + 62, 76, 0, Math.PI * 2);
  ctx.stroke();

  // Right QR verification
  const qrDataUrl = await generateVerificationQrDataUrl(record.id);
  const qrImg = await loadImage(qrDataUrl);
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(width - 420, footY - 22, 166, 166);
    ctx.strokeStyle = '#D9CFC0';
    ctx.lineWidth = 2;
    ctx.strokeRect(width - 420, footY - 22, 166, 166);
    ctx.drawImage(qrImg, width - 410, footY - 12, 146, 146);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5E5850';
  ctx.font = '400 18px "IBM Plex Mono", monospace';
  ctx.fillText('Scan to verify credential', width - 446, footY + 46);
  ctx.fillStyle = '#0E1726';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(record.id, width - 446, footY + 80);
  ctx.fillStyle = '#8A611C';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Status: ${record.status === 'valid' ? 'AUTHENTIC' : 'REVOKED'}`, width - 446, footY + 114);

  return canvas;
}

export async function downloadCertificatePng(record: CredentialRecord): Promise<void> {
  const canvas = await renderCertificateCanvas(record);
  triggerDownload(canvas.toDataURL('image/png'), `${record.id}-certificate.png`);
}

export async function downloadCertificatePdf(record: CredentialRecord): Promise<void> {
  const canvas = await renderCertificateCanvas(record);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, pdfW, pdfH);
  pdf.save(`${record.id}-certificate.pdf`);
}

export async function renderLorCanvas(record: CredentialRecord): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1654;
  const height = 2339;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FDFBF7';
  ctx.fillRect(0, 0, width, height);

  // Midnight letterhead band
  ctx.fillStyle = '#0E1726';
  ctx.fillRect(0, 0, width, 290);
  ctx.fillStyle = '#C9A24B';
  ctx.fillRect(0, 290, width, 8);

  const sealImg = await loadImage(CHAMPIONSHIP_CONFIG.assets.goldSeal);
  if (sealImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(170, 146, 72, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, 98, 74, 144, 144);
    ctx.restore();
    ctx.strokeStyle = '#E8CE82';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(170, 146, 72, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#E8CE82';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SARLAYASH BLESSINGS WITH NEXATHON', 280, 128);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Letter of Recognition', 280, 198);
  ctx.fillStyle = '#D9CFC0';
  ctx.font = '400 22px "IBM Plex Mono", monospace';
  ctx.fillText(`POWERED BY KAPIL  ·  REF: ${record.id}`, 280, 240);

  // Date & Salutation
  const marginX = 148;
  const contentW = width - marginX * 2;
  let y = 430;

  const lorIssuedStamp =
    record.issuedAtDisplay || `${RoyalTimeService.formatFullDateTime()} IST`;
  ctx.fillStyle = '#5E5850';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(`ISSUED (IST): ${lorIssuedStamp}`, marginX, y);
  ctx.textAlign = 'right';
  ctx.fillText(`EVENT DATE: ${record.date}`, width - marginX, y);
  ctx.textAlign = 'left';
  y += 96;

  ctx.fillStyle = '#0E1726';
  ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('To Whom It May Concern,', marginX, y);
  y += 88;

  ctx.fillStyle = '#2B2825';
  ctx.font = '400 30px "Plus Jakarta Sans", sans-serif';
  y = wrapCanvasText(
    ctx,
    `This letter formally certifies and commends ${record.name} for exceptional competitive performance as ${record.title} in ${record.edition} — SarlaYash Blessings with NEXATHON, India’s monthly multidisciplinary career-readiness championship.`,
    marginX,
    y,
    contentW,
    52
  );
  y += 38;

  y = wrapCanvasText(
    ctx,
    `Competing in the ${record.track} discipline, ${record.name} attained a verified final evaluation score of ${record.score} under our structured 180-minute examination protocol spanning quantitative aptitude, specialist technical execution, and executive communication. In recognition of this distinction, the recipient earned the ${record.prizeAmount} Monthly Championship Award.`,
    marginX,
    y,
    contentW,
    52
  );
  y += 38;

  y = wrapCanvasText(
    ctx,
    `Performance at the top of a national cohort under timed conditions signals rare intellectual composure, structured engineering judgment, and readiness for demanding leadership and technical roles. We are pleased to endorse this achievement as an authentic, independently verifiable record of merit.`,
    marginX,
    y,
    contentW,
    52
  );
  y += 72;

  // Citation box
  ctx.fillStyle = '#F5F1E8';
  ctx.fillRect(marginX, y, contentW, 232);
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 2;
  ctx.strokeRect(marginX, y, contentW, 232);

  const metaItems = [
    ['RECIPIENT', record.name],
    ['EDITION & AWARD', `${record.edition} · ${record.prizeAmount} Grant`],
    ['SPECIALIST TRACK', record.track],
    ['VERIFIED SCORE', record.score],
  ];
  metaItems.forEach(([k, v], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const mx = marginX + 44 + col * (contentW / 2 - 20);
    const my = y + 66 + row * 94;
    ctx.fillStyle = '#8A611C';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(k, mx, my);
    ctx.fillStyle = '#0E1726';
    ctx.font = '500 26px "IBM Plex Mono", monospace';
    ctx.fillText(v.length > 26 ? `${v.slice(0, 24)}…` : v, mx, my + 38);
  });

  // Footer signature + QR
  const sigY = 1860;
  ctx.fillStyle = '#0E1726';
  ctx.font = 'italic 600 84px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Kapil', marginX, sigY);
  ctx.strokeStyle = '#0E1726';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, sigY + 24);
  ctx.lineTo(marginX + 420, sigY + 24);
  ctx.stroke();

  ctx.fillStyle = '#141311';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Kapil', marginX, sigY + 66);
  ctx.fillStyle = '#5E5850';
  ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Founder & Authorised Signatory', marginX, sigY + 100);
  ctx.fillText('SarlaYash Blessings with NEXATHON', marginX, sigY + 134);

  // Center embossed official SarlaYash seal on LOR footer
  const lorFooterSeal = sealImg ?? (await loadImage(CHAMPIONSHIP_CONFIG.assets.officialLogo));
  ctx.fillStyle = '#060C18';
  ctx.beginPath();
  ctx.arc(width / 2, sigY + 42, 84, 0, Math.PI * 2);
  ctx.fill();
  if (lorFooterSeal) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, sigY + 42, 78, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(lorFooterSeal, width / 2 - 78, sigY + 42 - 78, 156, 156);
    ctx.restore();
  }
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(width / 2, sigY + 42, 80, 0, Math.PI * 2);
  ctx.stroke();

  const qrDataUrl = await generateVerificationQrDataUrl(record.id);
  const qrImg = await loadImage(qrDataUrl);
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(width - marginX - 186, sigY - 58, 186, 186);
    ctx.strokeStyle = '#D9CFC0';
    ctx.lineWidth = 2;
    ctx.strokeRect(width - marginX - 186, sigY - 58, 186, 186);
    ctx.drawImage(qrImg, width - marginX - 174, sigY - 46, 162, 162);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5E5850';
  ctx.font = '400 20px "IBM Plex Mono", monospace';
  ctx.fillText('PUBLIC VERIFICATION LEDGER', width - marginX, sigY + 168);
  ctx.fillStyle = '#0E1726';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(record.id, width - marginX, sigY + 202);

  // Subtle bottom rule
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#E5DFD5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, height - 130);
  ctx.lineTo(width - marginX, height - 130);
  ctx.stroke();
  ctx.fillStyle = '#5E5850';
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SarlaYash Blessings with NEXATHON · Powered By Kapil · Aptitude to Algorithms', width / 2, height - 84);

  return canvas;
}

export async function downloadLorPdf(record: CredentialRecord): Promise<void> {
  const canvas = await renderLorCanvas(record);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 0, 0, pdfW, pdfH);
  pdf.save(`${record.id}-letter-of-recognition.pdf`);
}

export async function downloadBannerPng(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const width = 1600;
  const height = 900;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0E1726';
  ctx.fillRect(0, 0, width, height);

  const bg = await loadImage(CHAMPIONSHIP_CONFIG.assets.bannerBackdrop);
  if (bg) {
    ctx.drawImage(bg, 0, 0, width, height);
    const scrim = ctx.createLinearGradient(0, 0, width * 0.78, 0);
    scrim.addColorStop(0, 'rgba(14,23,38,0.92)');
    scrim.addColorStop(0.55, 'rgba(14,23,38,0.72)');
    scrim.addColorStop(1, 'rgba(14,23,38,0.18)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = 'rgba(232,206,130,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  const bannerLogo = await loadImage(CHAMPIONSHIP_CONFIG.assets.officialLogo);
  if (bannerLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(154, 156, 52, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(bannerLogo, 102, 104, 104, 104);
    ctx.restore();
    ctx.strokeStyle = '#E8CE82';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(154, 156, 52, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#E8CE82';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SARLAYASH BLESSINGS WITH NEXATHON  ·  POWERED BY KAPIL', 230, 164);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 104px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Aptitude to', 102, 310);
  ctx.font = 'italic 600 108px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#E8CE82';
  ctx.fillText('Algorithms.', 102, 418);

  ctx.fillStyle = '#EAE4D9';
  ctx.font = '400 28px "Plus Jakarta Sans", sans-serif';
  wrapCanvasText(
    ctx,
    'India’s monthly career-readiness championship honoring analytical discipline, engineering craft, and executive presence.',
    102,
    498,
    780,
    44
  );

  // Key prize highlight bar
  ctx.strokeStyle = 'rgba(232,206,130,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(102, 650);
  ctx.lineTo(940, 650);
  ctx.stroke();

  const metrics = [
    ['MONTHLY PRIZE', '₹11,000'],
    ['EDITION', '31 JAN 2027'],
    ['ENTRY FEE', '₹199'],
  ];
  metrics.forEach(([label, value], i) => {
    const mx = 102 + i * 285;
    ctx.fillStyle = '#E8CE82';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, mx, 698);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 38px "IBM Plex Mono", monospace';
    ctx.fillText(value, mx, 748);
  });

  ctx.fillStyle = '#C9C0B1';
  ctx.font = '400 18px "IBM Plex Mono", monospace';
  ctx.fillText('QR-VERIFIED CERTIFICATE  ·  LETTER OF RECOGNITION  ·  OFFICIAL DIGITAL BADGE', 102, 816);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#E8CE82';
  ctx.fillText(`${RoyalTimeService.formatFullDateTime()} IST`, width - 102, 816);

  triggerDownload(canvas.toDataURL('image/png'), 'nexathon-11000-championship-banner.png');
}

export async function downloadBadgePng(
  badge: OfficialBadge,
  issuedAtDisplay?: string
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, size, size);

  // Outer medallion
  ctx.fillStyle = badge.surfaceHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 430, 0, Math.PI * 2);
  ctx.fill();

  // Concentric metallic rings
  ctx.strokeStyle = badge.accentHex;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 400, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 368, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 12]);
  ctx.beginPath();
  ctx.arc(cx, cy, 338, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Locked Official SarlaYash Blessings Golden Star Emblem
  const badgeLogo = await loadImage(CHAMPIONSHIP_CONFIG.assets.officialLogo);
  const logoCx = cx;
  const logoCy = cy - 152;
  const logoR = 148;
  ctx.fillStyle = '#060C18';
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 6, 0, Math.PI * 2);
  ctx.fill();
  if (badgeLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(badgeLogo, logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
    ctx.restore();
  }
  ctx.strokeStyle = badge.accentHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 2, 0, Math.PI * 2);
  ctx.stroke();

  // Typography inside medallion
  ctx.textAlign = 'center';
  ctx.fillStyle = '#E8CE82';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SARLAYASH BLESSINGS · NEXATHON', cx, cy + 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(badge.title, cx, cy + 128);

  ctx.fillStyle = '#E8CE82';
  ctx.font = '500 28px "IBM Plex Mono", monospace';
  ctx.fillText(badge.subtitle.toUpperCase(), cx, cy + 186);

  const badgeStamp = issuedAtDisplay || `${RoyalTimeService.formatFullDateTime()} IST`;
  ctx.fillStyle = '#C9C0B1';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('POWERED BY KAPIL  ·  EST. 2027', cx, cy + 242);
  ctx.fillStyle = '#E8CE82';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText(`ISSUED: ${badgeStamp}`, cx, cy + 278);

  triggerDownload(canvas.toDataURL('image/png'), `nexathon-badge-${badge.id}.png`);
}

export interface PaymentReceiptExportData {
  id: string;
  receiptNumber?: string;
  fullName: string;
  email: string;
  mobile: string;
  edition: string;
  track: string;
  fee: number;
  utr: string;
  paymentStatus: string;
  verifiedBy?: string;
  verifiedAtDisplay?: string;
  submittedAtMs: number;
  country?: string;
  receiptFileName?: string;
}

/**
 * Exports an archival A4 Official Payment Receipt PDF stamped with the locked
 * SarlaYash Blessings medallion logo and verified IST timestamp.
 */
export async function downloadPaymentReceiptPdf(reg: PaymentReceiptExportData): Promise<void> {
  const receiptNo = reg.receiptNumber || `RCPT-PENDING-${reg.id.slice(0, 6).toUpperCase()}`;
  const verifiedAt =
    reg.verifiedAtDisplay || `${RoyalTimeService.formatFullDateTime(Date.now())} IST`;
  const submittedAt = `${RoyalTimeService.formatFullDateTime(reg.submittedAtMs)} IST`;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Warm ivory archival background & navy/gold frame
  doc.setFillColor(250, 248, 244);
  doc.rect(0, 0, pageW, pageH, 'F');

  doc.setDrawColor(14, 23, 38);
  doc.setLineWidth(0.9);
  doc.rect(12, 12, pageW - 24, pageH - 24);
  doc.setDrawColor(201, 162, 75);
  doc.setLineWidth(0.45);
  doc.rect(15, 15, pageW - 30, pageH - 30);

  // Navy header band
  doc.setFillColor(14, 23, 38);
  doc.rect(15, 15, pageW - 30, 42, 'F');

  // Locked SarlaYash Medallion logo
  const logoImg = await loadImage(CHAMPIONSHIP_CONFIG.assets.officialLogo);
  if (logoImg) {
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = 256;
    logoCanvas.height = 256;
    const lctx = logoCanvas.getContext('2d');
    if (lctx) {
      lctx.beginPath();
      lctx.arc(128, 128, 122, 0, Math.PI * 2);
      lctx.clip();
      lctx.drawImage(logoImg, 0, 0, 256, 256);
      doc.addImage(logoCanvas.toDataURL('image/png'), 'PNG', 22, 22, 28, 28);
    }
  }

  doc.setTextColor(232, 206, 130);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('SARLAYASH BLESSINGS  ·  POWERED BY KAPIL', 56, 29);

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('Official Payment Receipt', 56, 40);

  doc.setTextColor(217, 207, 192);
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.text(`${CHAMPIONSHIP_CONFIG.edition}  ·  Receipt ${receiptNo}`, 56, 48);

  // Status banner
  const isConfirmed = reg.paymentStatus === 'confirmed';
  doc.setFillColor(isConfirmed ? 232 : 255, isConfirmed ? 245 : 244, isConfirmed ? 236 : 229);
  doc.setDrawColor(isConfirmed ? 30 : 138, isConfirmed ? 86 : 97, isConfirmed ? 49 : 28);
  doc.setLineWidth(0.3);
  doc.rect(22, 66, pageW - 44, 16, 'FD');

  doc.setTextColor(isConfirmed ? 30 : 138, isConfirmed ? 86 : 97, isConfirmed ? 49 : 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    isConfirmed
      ? 'STATUS: PAYMENT VERIFIED & CONFIRMED  ·  24-HOUR TIMER PERMANENTLY CLEARED'
      : `STATUS: ${reg.paymentStatus.replace('_', ' ').toUpperCase()}`,
    28,
    75.5
  );

  // Receipt details grid
  const rows: [string, string][] = [
    ['Receipt Number', receiptNo],
    ['Registration Record ID', reg.id],
    ['Participant Full Name', reg.fullName],
    ['Verified Google Account', reg.email],
    ['Mobile / Contact', reg.mobile || '—'],
    ['Country / Region', reg.country || 'India'],
    ['Championship Edition', reg.edition],
    ['Specialist Track', reg.track],
    ['Entry Fee Remitted', `INR ${reg.fee} (Rs. ${reg.fee}/-)`],
    ['Verified UPI / Bank UTR', reg.utr],
    ['UPI Beneficiary ID', CHAMPIONSHIP_CONFIG.upiId],
    ['Screenshot Attachment', reg.receiptFileName || 'Not attached (optional)'],
    ['Submission Timestamp', submittedAt],
    ['Verification Timestamp', isConfirmed ? verifiedAt : 'Pending Administrator Review'],
    ['Authorised Verifier', reg.verifiedBy || CHAMPIONSHIP_CONFIG.adminEmail],
  ];

  let y = 96;
  doc.setFontSize(9.5);
  rows.forEach(([label, value], idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(244, 240, 232);
      doc.rect(22, y - 5.5, pageW - 44, 9.5, 'F');
    }
    doc.setTextColor(94, 88, 80);
    doc.setFont('helvetica', 'bold');
    doc.text(label, 26, y);

    doc.setTextColor(14, 23, 38);
    doc.setFont('courier', 'normal');
    const safeVal = String(value).slice(0, 56);
    doc.text(safeVal, 84, y);
    y += 10;
  });

  // Important note about credentials
  doc.setDrawColor(216, 206, 190);
  doc.setLineWidth(0.3);
  doc.line(22, y + 6, pageW - 22, y + 6);

  doc.setTextColor(94, 88, 80);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text(
    'Note: This receipt confirms entry fee verification and seat eligibility only. Certificates, Letters of Recognition,',
    22,
    y + 14
  );
  doc.text(
    'and Official Digital Badges remain locked until issued separately by the Administrator upon championship evaluation.',
    22,
    y + 19
  );

  // Signature block + QR
  const sigY = pageH - 58;
  doc.setDrawColor(14, 23, 38);
  doc.setLineWidth(0.4);
  doc.line(24, sigY, 92, sigY);
  doc.setTextColor(14, 23, 38);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('Kapil · Founder & Authorised Signatory', 24, sigY + 6);
  doc.setTextColor(94, 88, 80);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('SarlaYash Blessings with NEXATHON', 24, sigY + 11.5);
  doc.text(`Issued: ${verifiedAt}`, 24, sigY + 16.5);

  try {
    const qrData = await generateVerificationQrDataUrl(receiptNo);
    doc.addImage(qrData, 'PNG', pageW - 56, sigY - 18, 30, 30);
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.5);
    doc.text(receiptNo, pageW - 41, sigY + 16, { align: 'center' });
  } catch {
    // Non-blocking QR fallback
  }

  doc.setTextColor(138, 97, 28);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `SYSTEM-GENERATED OFFICIAL RECEIPT  ·  PRIZE GRANT: INR ${CHAMPIONSHIP_CONFIG.monthlyPrize.toLocaleString('en-IN')} / MONTH`,
    pageW / 2,
    pageH - 18,
    { align: 'center' }
  );

  const safeReceiptFile = receiptNo.replace(/[^A-Z0-9\-_]/gi, '');
  doc.save(`nexathon-receipt-${safeReceiptFile}.pdf`);
}
