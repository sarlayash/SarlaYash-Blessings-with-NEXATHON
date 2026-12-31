import heroHallImg from '../assets/images/hero_nexathon_hall_1798602894164.jpg';
import officialLogoImg from '../assets/images/sarlayash_official_logo.png';
import bannerBackdropImg from '../assets/images/nexathon_championship_banner_1798602895367.jpg';

export const CHAMPIONSHIP_CONFIG = {
  brandTitle: 'NEXATHON',
  fullTitle: 'SarlaYash Blessings with NEXATHON',
  poweredBy: 'Powered By Kapil',
  tagline: 'Aptitude to Algorithms',
  edition: 'NEXATHON 1.0',
  editionDate: '31 January 2027',
  editionDateIso: '2027-01-31',
  maxCapacityPerEdition: 5000,
  registrationOpenDay: 1,
  registrationCloseDay: 25,
  registrationCloseLabel: '25 January 2027 · 6:00 PM IST',
  monthlyPrize: 11000,
  monthlyPrizeFormatted: '₹11,000',
  annualPurseFormatted: '₹1,32,000',
  registrationFee: 199,
  registrationFeeFormatted: '₹199',
  durationMinutes: 180,
  upiId: '9873152277@PTSBI',
  upiQrPath: `${import.meta.env.BASE_URL}upi-qr.jpeg`,
  adminEmail: 'kapilnarula27july@gmail.com',
  scheduleSummary: {
    opens: '1st calendar day of every month',
    closes: '25th calendar day at 6:00 PM IST',
    maintenanceLock: '6:00 PM – 9:00 AM IST daily',
    reminders: '9:00 AM & 6:00 PM IST',
  },
  assets: {
    heroHall: heroHallImg,
    goldSeal: officialLogoImg,
    officialLogo: officialLogoImg,
    bannerBackdrop: bannerBackdropImg,
  },
} as const;

export const GLOBAL_COUNTRIES: string[] = [
  'India',
  'United Arab Emirates',
  'Singapore',
  'United Kingdom',
  'United States',
  'Canada',
  'Australia',
  'Germany',
  'Netherlands',
  'Other Global Region',
];

export interface ChampionshipTrack {
  id: string;
  index: string;
  name: string;
  shortName: string;
  subtitle: string;
  durationBreakdown: string;
  focusAreas: string[];
  evaluationWeights: { label: string; percentage: number }[];
  careerSignal: string;
}

export const CHAMPIONSHIP_TRACKS: ChampionshipTrack[] = [
  {
    id: 'core-dsa',
    index: '01',
    name: 'Aptitude + Soft Skills + DSA',
    shortName: 'Core DSA',
    subtitle: 'Foundational analytical rigor, algorithmic fluency, and structured executive communication.',
    durationBreakdown: '45m Aptitude · 90m Algorithms · 45m Communication',
    focusAreas: [
      'Quantitative reasoning, probability, and logical deduction under timed pressure',
      'Core data structures, graph traversal, dynamic programming, and complexity proofs',
      'Structured verbal and written problem framing for hiring panels',
    ],
    evaluationWeights: [
      { label: 'Quantitative & Logical Aptitude', percentage: 30 },
      { label: 'Data Structures & Algorithms', percentage: 45 },
      { label: 'Communication & Career Readiness', percentage: 25 },
    ],
    careerSignal: 'Software Engineer · Product Analyst · Technical Fellow',
  },
  {
    id: 'fullstack',
    index: '02',
    name: 'Full Stack & Software',
    shortName: 'Full Stack',
    subtitle: 'End-to-end architecture across resilient APIs, relational data design, and accessible interfaces.',
    durationBreakdown: '45m Foundation · 90m Architecture & Code · 45m Review',
    focusAreas: [
      'REST/GraphQL contract design, state consistency, and fault-tolerant error handling',
      'UI performance, accessibility standards (WCAG AA), and responsive engineering',
      'Database indexing, query optimization, and production trade-off narratives',
    ],
    evaluationWeights: [
      { label: 'Aptitude & Reasoning', percentage: 25 },
      { label: 'System & Code Implementation', percentage: 50 },
      { label: 'Architecture Justification', percentage: 25 },
    ],
    careerSignal: 'Full Stack Engineer · Frontend Architect · Backend Developer',
  },
  {
    id: 'ai-genai',
    index: '03',
    name: 'AI, ML & GenAI',
    shortName: 'AI & GenAI',
    subtitle: 'Applied statistical learning, evaluation harnesses, retrieval pipelines, and responsible deployment.',
    durationBreakdown: '45m Math & Logic · 90m Modeling & Eval · 45m Defense',
    focusAreas: [
      'Linear algebra intuition, gradient optimization, overfitting diagnostics, and metrics',
      'LLM grounding, prompt reliability, latency-cost trade-offs, and hallucination checks',
      'Executive synthesis of model limitations, bias controls, and business impact',
    ],
    evaluationWeights: [
      { label: 'Statistical Aptitude', percentage: 25 },
      { label: 'ML / GenAI Systems Design', percentage: 50 },
      { label: 'Responsible AI Communication', percentage: 25 },
    ],
    careerSignal: 'ML Engineer · Applied AI Developer · Research Associate',
  },
  {
    id: 'data-analytics',
    index: '04',
    name: 'Data Analytics & Big Data',
    shortName: 'Data Analytics',
    subtitle: 'Translating high-volume datasets into verifiable decisions through SQL, modeling, and storytelling.',
    durationBreakdown: '45m Quantitative · 90m SQL & Case Lab · 45m Brief',
    focusAreas: [
      'Window functions, cohort retention analysis, and anomaly detection queries',
      'Metric trees, experimental validity (A/B testing), and causal pitfall spotting',
      'Concise board-ready executive memo synthesizing findings into action',
    ],
    evaluationWeights: [
      { label: 'Quantitative Reasoning', percentage: 30 },
      { label: 'SQL & Analytical Execution', percentage: 45 },
      { label: 'Decision Storytelling', percentage: 25 },
    ],
    careerSignal: 'Data Analyst · Analytics Engineer · BI Consultant',
  },
  {
    id: 'cloud-devops',
    index: '05',
    name: 'Cloud & DevOps',
    shortName: 'Cloud & DevOps',
    subtitle: 'Reliability engineering, CI/CD automation, observability design, and cost-disciplined topology.',
    durationBreakdown: '45m Systems Logic · 90m Infrastructure Lab · 45m Incident Review',
    focusAreas: [
      'Multi-region availability, autoscaling boundaries, and failover orchestration',
      'Container hardening, reproducible pipelines, and zero-downtime deployment patterns',
      'Structured postmortem writing with measurable SLOs and root-cause clarity',
    ],
    evaluationWeights: [
      { label: 'Systems & Aptitude', percentage: 25 },
      { label: 'Cloud Reliability Engineering', percentage: 50 },
      { label: 'Incident Communication', percentage: 25 },
    ],
    careerSignal: 'Site Reliability Engineer · Cloud Architect · Platform Engineer',
  },
  {
    id: 'cybersecurity',
    index: '06',
    name: 'Cybersecurity',
    shortName: 'Cybersecurity',
    subtitle: 'Threat modeling, zero-trust defensive architecture, cryptographic rigor, and risk prioritization.',
    durationBreakdown: '45m Logic & Risk · 90m Threat Lab · 45m Disclosure Brief',
    focusAreas: [
      'OWASP attack surface triage, authentication hardening, and authorization boundary audits',
      'Log forensics, secret hygiene, and least-privilege network segmentation',
      'Clear executive vulnerability disclosure and remediation sequencing',
    ],
    evaluationWeights: [
      { label: 'Analytical Aptitude', percentage: 25 },
      { label: 'Defensive Security Mastery', percentage: 50 },
      { label: 'Risk Reporting Clarity', percentage: 25 },
    ],
    careerSignal: 'Security Analyst · AppSec Engineer · Cloud Defender',
  },
];

export type BadgeTier = 'champion' | 'finalist' | 'distinction' | 'contender';

export interface OfficialBadge {
  id: BadgeTier;
  title: string;
  subtitle: string;
  criteria: string;
  accentHex: string;
  surfaceHex: string;
  awardNote: string;
  monogram: string;
}

export const OFFICIAL_BADGES: OfficialBadge[] = [
  {
    id: 'champion',
    title: 'Monthly Champion',
    subtitle: '₹11,000 Grand Laureate',
    criteria: 'Awarded to Rank 1 of each monthly global edition following integrity verification.',
    accentHex: '#C9A24B',
    surfaceHex: '#0E1726',
    awardNote: '₹11,000 Grant + Certificate + LOR',
    monogram: 'I',
  },
  {
    id: 'finalist',
    title: 'Global Finalist',
    subtitle: 'Top Decile Merit Seal',
    criteria: 'Conferred upon contenders finishing inside the top 10% across the 180-minute sitting.',
    accentHex: '#9A6F26',
    surfaceHex: '#1D293B',
    awardNote: 'Digital Merit Seal + Ranked Transcript',
    monogram: 'X',
  },
  {
    id: 'distinction',
    title: 'Track Distinction',
    subtitle: 'Specialist Mastery Crest',
    criteria: 'Recognizes highest technical execution inside any of the six specialist tracks.',
    accentHex: '#B69553',
    surfaceHex: '#1E3A5F',
    awardNote: 'Track Honor Mark + LOR Citation',
    monogram: 'D',
  },
  {
    id: 'contender',
    title: 'Verified Contender',
    subtitle: 'Official Edition Participant',
    criteria: 'Granted upon verified Google identity, confirmed registration, and completed sitting.',
    accentHex: '#7A7266',
    surfaceHex: '#2C2A27',
    awardNote: 'Verified Participation Record',
    monogram: 'V',
  },
];

export type PaymentStatus =
  | 'pending_verification'
  | 'confirmed'
  | 'rejected'
  | 'refunded'
  | 'flagged';

export interface EditionRecord {
  id: string;
  name: string;
  monthLabel: string;
  examDate: string;
  registrationOpenDate: string;
  registrationCloseDate: string;
  prizeAmount: number;
  entryFee: number;
  maxCapacity: number;
  status: 'draft' | 'open' | 'locked' | 'closed' | 'completed';
  themeNote?: string;
}

export const DEFAULT_EDITIONS: EditionRecord[] = [
  {
    id: 'nexathon-2027-01',
    name: 'NEXATHON 1.0',
    monthLabel: 'January 2027',
    examDate: '2027-01-31',
    registrationOpenDate: '2027-01-01',
    registrationCloseDate: '2027-01-25',
    prizeAmount: 11000,
    entryFee: 199,
    maxCapacity: 5000,
    status: 'open',
    themeNote: 'Inaugural global career-readiness edition',
  },
  {
    id: 'nexathon-2027-02',
    name: 'NEXATHON 2.0',
    monthLabel: 'February 2027',
    examDate: '2027-02-28',
    registrationOpenDate: '2027-02-01',
    registrationCloseDate: '2027-02-25',
    prizeAmount: 11000,
    entryFee: 199,
    maxCapacity: 5000,
    status: 'draft',
    themeNote: 'Systems depth & applied AI focus',
  },
  {
    id: 'nexathon-2027-03',
    name: 'NEXATHON 3.0',
    monthLabel: 'March 2027',
    examDate: '2027-03-28',
    registrationOpenDate: '2027-03-01',
    registrationCloseDate: '2027-03-25',
    prizeAmount: 11000,
    entryFee: 199,
    maxCapacity: 5000,
    status: 'draft',
    themeNote: 'Spring global championship cycle',
  },
];

export interface CredentialRecord {
  id: string;
  name: string;
  edition: string;
  track: string;
  score: string;
  date: string;
  prizeAmount: string;
  title: string;
  issuedBy: string;
  status: 'valid' | 'revoked';
  source: 'firebase' | 'local' | 'specimen';
  recipientEmail?: string;
  recipientUid?: string;
  badgeTier?: BadgeTier;
  issuedAtMs?: number;
  issuedAtDisplay?: string;
}

export const SPECIMEN_CREDENTIALS: CredentialRecord[] = [
  {
    id: 'NX-2027-SPECIMEN',
    name: 'Aarav Deshmukh',
    edition: 'NEXATHON 1.0',
    track: 'Aptitude + Soft Skills + DSA',
    score: '94 / 100',
    date: '2027-01-31',
    prizeAmount: '₹11,000',
    title: 'Monthly Champion',
    issuedBy: 'Kapil · Founder & Authorised Signatory',
    status: 'valid',
    source: 'specimen',
    badgeTier: 'champion',
    issuedAtDisplay: 'Specimen Reference (Not Issued)',
  },
];

export interface AssessmentPillar {
  index: string;
  title: string;
  summary: string;
  detail: string;
}

export const ASSESSMENT_PILLARS: AssessmentPillar[] = [
  {
    index: '01',
    title: 'Quantitative & Analytical Aptitude',
    summary: 'Structured deduction under disciplined time constraints.',
    detail: 'Measures first-principles reasoning, numerical precision, and composure when facing unfamiliar constraints.',
  },
  {
    index: '02',
    title: 'Specialist Technology Execution',
    summary: 'Algorithms and applied tracks scored for clarity and craft.',
    detail: 'Evaluates algorithmic rigor, architectural trade-offs, security hygiene, and maintainability across six career tracks.',
  },
  {
    index: '03',
    title: 'Executive Communication',
    summary: 'Persuasive technical storytelling ready for hiring committees.',
    detail: 'Captures structured synthesis, clarity of rationale, and real-world career readiness beyond raw syntax.',
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is the prize money awarded each month?',
    answer: 'Every monthly edition of SarlaYash Blessings with NEXATHON awards ₹11,000 to the verified Monthly Champion, accompanied by an official Certificate of Championship, a signed Letter of Recognition, and a QR-verifiable digital badge.',
  },
  {
    question: 'Who is eligible to participate?',
    answer: 'School students, college and university learners, recent graduates, and independent builders globally may compete individually. Each monthly edition supports up to 5,000 verified registrations.',
  },
  {
    question: 'How is the 180-minute championship structured?',
    answer: 'Each contender completes one uninterrupted 180-minute virtual sitting combining foundational quantitative aptitude, their chosen specialist engineering track, and a structured communication brief.',
  },
  {
    question: 'How do registration payments and verification work?',
    answer: 'The registration fee is ₹199 per participant, paid via UPI to 9873152277@PTSBI. Submit your UTR reference number after signing in with Google. An administrator manually verifies every transaction before confirming your seat — screenshots alone never auto-confirm entry.',
  },
  {
    question: 'When is the registration window open?',
    answer: 'Registration opens on the 1st calendar day of each month and closes on the 25th at 6:00 PM IST. Daily maintenance lock runs from 6:00 PM to 9:00 AM IST, with scheduled reminder windows at 9:00 AM and 6:00 PM IST.',
  },
  {
    question: 'How can employers or institutions verify a certificate?',
    answer: 'Every issued Certificate of Championship and Letter of Recognition carries a unique serial identifier and a scannable QR code linked directly to the public verification ledger, confirming recipient name, track, score, award title, and issuance validity.',
  },
];

export const TERMS_POINTS: string[] = [
  'SarlaYash Blessings with NEXATHON is an individual, virtual, skill-based global championship supporting up to 5,000 verified participants per monthly edition.',
  'The monthly registration fee is ₹199 per participant. A seat is confirmed solely after manual verification of the submitted UPI UTR transaction reference.',
  'Each monthly edition awards a ₹11,000 cash grant to the verified Monthly Champion alongside official digital recognition documents.',
  'Registration opens on the 1st calendar day and closes on the 25th at 6:00 PM IST, with a daily maintenance lock between 6:00 PM and 9:00 AM IST.',
  'One verified Google account is permitted per edition. Duplicate, impersonated, automated, or manipulated submissions result in immediate disqualification.',
  'The assessment sitting lasts 180 minutes unless an official edition bulletin states otherwise. Published scoring rubrics and server timestamps govern final rankings.',
  'Plagiarism, collusion, unauthorized assistance, or platform tampering forfeit eligibility, prize claims, and credential validity.',
  'This document outlines operational competition policy and does not constitute legal advice. Applicable competition, financial, and tax reviews govern paid operations.',
];

export const PRIVACY_POINTS: string[] = [
  'We collect strictly the information required to authenticate participants via Google, verify fee payments, conduct the 180-minute sitting, and issue verifiable credentials.',
  'Google identity details, profile records, UTR numbers, and optional receipt metadata are access-restricted by role and never exposed publicly.',
  'Payment screenshots and receipts are never placed in public storage buckets; review access is strictly reserved for authorised administration.',
  'Only approved winner records (recipient name, edition, track, score, date, and credential serial ID) appear on the public verification register.',
  'Participants may request record corrections or deletion where retention is not legally required for audit, payout, or integrity documentation.',
  'Operational notifications remain active for registered contenders; optional promotional correspondence may be declined at any time.',
];

export interface TutorialSlide {
  step: string;
  titleEn: string;
  bodyEn: string;
  titleHi: string;
  bodyHi: string;
  titleHinglish: string;
  bodyHinglish: string;
  image: string;
}

export const TUTORIAL_SLIDES: TutorialSlide[] = [
  {
    step: '01 / 06',
    titleEn: 'Welcome to NEXATHON',
    bodyEn: 'SarlaYash Blessings with NEXATHON is a monthly global career-readiness championship powered by Kapil, awarding ₹11,000 every month.',
    titleHi: 'NEXATHON में आपका स्वागत है',
    bodyHi: 'सरलायश ब्लेसिंग्स विथ NEXATHON एक मासिक वैश्विक करियर-रेडीनेस चैंपियनशिप है, जिसमें हर महीने ₹11,000 का पुरस्कार दिया जाता है।',
    titleHinglish: 'NEXATHON mein aapka swagat hai',
    bodyHinglish: 'SarlaYash Blessings with NEXATHON ek monthly global career-readiness championship hai, Powered by Kapil, jahan har mahine ₹11,000 ka prize award diya jata hai.',
    image: heroHallImg,
  },
  {
    step: '02 / 06',
    titleEn: 'Select Your Arena',
    bodyEn: 'Choose one of six specialist tracks combining quantitative aptitude, hands-on engineering rigor, and structured communication.',
    titleHi: 'अपना ट्रैक चुनें',
    bodyHi: 'छह विशेषज्ञ ट्रैक्स में से एक चुनें जो एप्टीट्यूड, तकनीकी कौशल और प्रभावी संवाद का मूल्यांकन करते हैं।',
    titleHinglish: 'Apna Specialist Track Chunein',
    bodyHinglish: 'Chhe specialist tracks mein se apna arena select karein, jahan aptitude, practical engineering skills, aur clear communication ka assessment hota hai.',
    image: bannerBackdropImg,
  },
  {
    step: '03 / 06',
    titleEn: 'Verify Your Entry',
    bodyEn: 'Sign in with Google between the 1st and 25th (9:00 AM–6:00 PM IST), pay ₹199 via UPI, and submit your 12-digit UTR reference for verification.',
    titleHi: 'अपना पंजीकरण सत्यापित करें',
    bodyHi: '1 से 25 तारीख (सुबह 9 से शाम 6 बजे IST) के बीच Google से साइन इन करें, ₹199 का UPI भुगतान करें और अपना 12-अंकों का UTR दर्ज करें।',
    titleHinglish: 'Apni Entry Verify Karein',
    bodyHinglish: 'Har mahine 1 se 25 tarikh, subah 9 se shaam 6 baje IST ke beech Google se sign in karein, ₹199 UPI payment karein, aur apna 12-digit UTR submit karein.',
    image: officialLogoImg,
  },
  {
    step: '04 / 06',
    titleEn: 'Track Your Readiness',
    bodyEn: 'Monitor confirmation status, official payment receipts, in-app notifications, and your monthly profile inside your personal dashboard.',
    titleHi: 'अपनी तैयारी पर नज़र रखें',
    bodyHi: 'अपने डैशबोर्ड में पंजीकरण पुष्टि, आधिकारिक भुगतान रसीद, सूचनाएँ और मासिक प्रोफ़ाइल विवरण आसानी से देखें।',
    titleHinglish: 'Apni Progress Track Karein',
    bodyHinglish: 'Apne personal dashboard mein confirmation status, official payment receipt, in-app notifications, aur monthly profile aasaani se track karein.',
    image: heroHallImg,
  },
  {
    step: '05 / 06',
    titleEn: 'The 180-Minute Sitting',
    bodyEn: 'Complete the three-hour virtual assessment with discipline and integrity. Final rankings follow automated and human review.',
    titleHi: '180 मिनट की परीक्षा',
    bodyHi: 'ईमानदारी और अनुशासन के साथ तीन घंटे की ऑनलाइन चुनौती पूरी करें। अंतिम परिणाम स्वचालित और मानवीय समीक्षा के बाद घोषित किए जाते हैं।',
    titleHinglish: '180-Minute ki Challenge',
    bodyHinglish: 'Poori imaandari aur discipline ke saath teen ghante ki virtual assessment complete karein. Final rankings automated aur human review ke baad announce hoti hain.',
    image: bannerBackdropImg,
  },
  {
    step: '06 / 06',
    titleEn: 'Permanent Recognition',
    bodyEn: 'Approved champions receive the ₹11,000 monthly prize, official badge pack, QR-verified Certificate of Championship, and signed Letter of Recognition.',
    titleHi: 'स्थायी वैश्विक सम्मान',
    bodyHi: 'विजेता को ₹11,000 नकद पुरस्कार, आधिकारिक बैज, QR-सत्यापित प्रमाणपत्र और हस्ताक्षरित सम्मान पत्र प्राप्त होता है।',
    titleHinglish: 'Permanent Global Recognition',
    bodyHinglish: 'Approved champions ko ₹11,000 monthly prize, official digital badge pack, QR-verified Certificate, aur signed Letter of Recognition diya jata hai.',
    image: officialLogoImg,
  },
];

export interface ISTStatus {
  formattedClock: string;
  dayOfMonth: number;
  hour: number;
  minute: number;
  isWithinCalendarWindow: boolean;
  isMaintenanceLock: boolean;
  isOpenNow: boolean;
  statusLabel: string;
  nextActionText: string;
}

export function getISTStatus(nowDate: Date = new Date()): ISTStatus {
  const clockFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const partsFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });

  const parts = partsFormatter.formatToParts(nowDate);
  const dayOfMonth = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

  const isWithinCalendarWindow =
    dayOfMonth >= 1 && (dayOfMonth < 25 || (dayOfMonth === 25 && hour < 18));
  const isMaintenanceLock = hour >= 18 || hour < 9;
  const isOpenNow = isWithinCalendarWindow && !isMaintenanceLock;

  let statusLabel = 'Registration Open';
  let nextActionText = 'Active window runs until 6:00 PM IST today.';

  if (!isWithinCalendarWindow) {
    statusLabel = 'Edition Window Closed';
    nextActionText = 'Next registration window opens on the 1st at 9:00 AM IST.';
  } else if (isMaintenanceLock) {
    statusLabel = 'Daily Maintenance Window';
    nextActionText = 'Verification portal resumes at 9:00 AM IST.';
  }

  return {
    formattedClock: clockFormatter.format(nowDate),
    dayOfMonth,
    hour,
    minute,
    isWithinCalendarWindow,
    isMaintenanceLock,
    isOpenNow,
    statusLabel,
    nextActionText,
  };
}
