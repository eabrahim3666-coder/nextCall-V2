import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CONSTANTS_SOURCE = await readFile(path.resolve('lib/partner/constants.ts'), 'utf8');

function readNumberConstant(name) {
  const match = CONSTANTS_SOURCE.match(
    new RegExp(`export const ${name}\\s*=\\s*(\\d+(?:\\.\\d+)?);`)
  );
  if (!match) throw new Error(`Missing numeric partner constant: ${name}`);
  return Number(match[1]);
}

const PARTNER_BASE_RATE_BPS = readNumberConstant('PARTNER_BASE_RATE_BPS');
const PARTNER_ATTRIBUTION_WINDOW_DAYS = readNumberConstant('PARTNER_ATTRIBUTION_WINDOW_DAYS');
const PARTNER_HOLD_DAYS = readNumberConstant('PARTNER_HOLD_DAYS');
const PARTNER_MIN_PAYOUT_CENTS = readNumberConstant('PARTNER_MIN_PAYOUT_CENTS');
const RATE_PERCENT = PARTNER_BASE_RATE_BPS / 100;
const RATE_LABEL = `${RATE_PERCENT}%`;
const MIN_PAYOUT_LABEL = `$${PARTNER_MIN_PAYOUT_CENTS / 100}`;
const EXAMPLE_ELIGIBLE_USD = 100;
const EXAMPLE_COMMISSION_USD = (EXAMPLE_ELIGIBLE_USD * RATE_PERCENT) / 100;

const OUT = path.resolve('public/partner-assets');
const LOGO = path.resolve('public/logo.png');
const W = { banner: 1200, square: 1080, story: 1080, email: 600, badge: 1080, onePager: 1240 };
const C = {
  ink: '#050507',
  paper: '#F7F4EF',
  white: '#F8FAFC',
  muted: '#A1A1AA',
  zinc: '#71717A',
  line: '#27272A',
  orange: '#FF5A1F',
  orange2: '#FF8A3D',
  purple: '#A78BFA',
};

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&apos;')
    .replace(/"/g, '&quot;');
}

function text(x, y, value, options = {}) {
  const {
    size = 16, weight = 400, fill = C.white, anchor = 'start',
    spacing = 0, family = 'Inter, Segoe UI, Arial, sans-serif', opacity = 1,
  } = options;
  return `<text x='${x}' y='${y}' font-family='${family}' font-size='${size}' font-weight='${weight}' fill='${fill}' text-anchor='${anchor}' letter-spacing='${spacing}' opacity='${opacity}'>${esc(value)}</text>`;
}

function rect(x, y, w, h, fill, radius = 0, extra = '') {
  return `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='${radius}' fill='${fill}' ${extra}/>`;
}

function rule(x, y, w, color = '#FFFFFF', opacity = 0.1) {
  return `<rect x='${x}' y='${y}' width='${w}' height='1' fill='${color}' opacity='${opacity}'/>`;
}

function pill(x, y, w, h, label, options = {}) {
  const { fill = 'url(#orange)', color = C.white, size = 15, weight = 700, stroke = 'none' } = options;
  return rect(x, y, w, h, fill, h / 2, `stroke='${stroke}'`) +
    text(x + w / 2, y + h / 2 + size * 0.35, label, { size, weight, fill: color, anchor: 'middle' });
}

function imageTag(src, x, y, w, h) {
  return `<image href='${src}' x='${x}' y='${y}' width='${w}' height='${h}' preserveAspectRatio='xMidYMid meet'/>`;
}

function darkDefs() {
  return [
    '<defs>',
    '<radialGradient id="glow" cx="84%" cy="0%" r="78%">',
    '<stop offset="0" stop-color="#FF4B00" stop-opacity="0.34"/>',
    '<stop offset="0.48" stop-color="#FF4B00" stop-opacity="0.09"/>',
    '<stop offset="1" stop-color="#FF4B00" stop-opacity="0"/>',
    '</radialGradient>',
    '<radialGradient id="purple" cx="0%" cy="100%" r="70%">',
    '<stop offset="0" stop-color="#8B5CF6" stop-opacity="0.16"/>',
    '<stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/>',
    '</radialGradient>',
    '<linearGradient id="orange" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0" stop-color="#FF4B00"/>',
    '<stop offset="1" stop-color="#FF8A3D"/>',
    '</linearGradient>',
    '<pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">',
    '<path d="M48 0H0V48" fill="none" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="1"/>',
    '</pattern>',
    '</defs>',
  ].join('');
}

function darkBase(w, h) {
  return [
    rect(0, 0, w, h, C.ink),
    rect(0, 0, w, h, 'url(#grid)'),
    rect(0, 0, w, h, 'url(#glow)'),
    rect(0, 0, w, h, 'url(#purple)'),
  ].join('');
}

function svgDoc(w, h, defs, body) {
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${defs}${body}</svg>`;
}

const logoMeta = await sharp(LOGO).metadata();
const logoBuf = await sharp(LOGO).png().toBuffer();
const logoSrc = `data:image/png;base64,${logoBuf.toString('base64')}`;
function logo(w, x, y) {
  const h = Math.round((w * Number(logoMeta.height)) / Number(logoMeta.width));
  return { svg: imageTag(logoSrc, x, y, w, h), h };
}

const raw = await sharp(LOGO).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let markMinX = raw.info.width, markMinY = 1170, markMaxX = 0, markMaxY = 0;
for (let y = 0; y < 1170; y++) {
  for (let x = 0; x < raw.info.width; x++) {
    if (raw.data[(y * raw.info.width + x) * 4 + 3] > 10) {
      if (x < markMinX) markMinX = x;
      if (x > markMaxX) markMaxX = x;
      if (y < markMinY) markMinY = y;
      if (y > markMaxY) markMaxY = y;
    }
  }
}
const pad = 24;
const markBox = {
  left: Math.max(0, markMinX - pad),
  top: Math.max(0, markMinY - pad),
  width: Math.min(raw.info.width - Math.max(0, markMinX - pad), markMaxX - markMinX + 1 + pad * 2),
  height: Math.min(raw.info.height - Math.max(0, markMinY - pad), markMaxY - markMinY + 1 + pad * 2),
};
const markBuf = await sharp(LOGO).extract(markBox).png().toBuffer();
const markMeta = await sharp(markBuf).metadata();
const markSrc = `data:image/png;base64,${markBuf.toString('base64')}`;
function mark(w, x, y) {
  const h = Math.round((w * Number(markMeta.height)) / Number(markMeta.width));
  return { svg: imageTag(markSrc, x, y, w, h), h };
}

async function save(name, w, h, svg) {
  await writeFile(path.join(OUT, `${name}.svg`), svg);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(OUT, `${name}.png`));
  console.log(`rendered ${name}.png ${w}x${h}`);
}

await mkdir(OUT, { recursive: true });

function banner() {
  const w = W.banner;
  const h = 630;
  const brand = logo(210, 64, 38);
  const body = [
    darkBase(w, h),
    brand.svg,
    text(64, 246, 'NEXTCALL PARTNER PROGRAM', { size: 13, weight: 700, fill: '#FF9A66', spacing: 3.4 }),
    text(64, 320, 'Turn every call', { size: 62, weight: 800, spacing: -1.5 }),
    text(64, 392, 'into recurring', { size: 62, weight: 800, spacing: -1.5 }),
    text(64, 464, 'revenue.', { size: 62, weight: 800, fill: '#FF7A2E', spacing: -1.5 }),
    text(64, 506, `Refer businesses to NextCall. Earn ${RATE_LABEL} of`, { size: 19, fill: '#C7C7CF' }),
    text(64, 532, 'eligible net revenue, including renewals.', { size: 19, fill: '#C7C7CF' }),
    pill(64, 558, 300, 40, 'Apply at getnextcall.com/partners', { size: 13, weight: 700 }),
    text(64, 620, 'Approval required. Commission depends on eligible completed payments. Income is not guaranteed.', { size: 9.5, fill: C.zinc }),
    rect(748, 188, 388, 342, '#0C0C10', 28, "stroke='#FFFFFF' stroke-opacity='0.09'"),
    text(780, 226, 'RECURRING COMMISSION', { size: 11, weight: 700, fill: '#FF9A66', spacing: 2.4 }),
    text(778, 338, `${RATE_LABEL}`, { size: 112, weight: 800, fill: 'url(#orange)', spacing: -5 }),
    text(782, 374, 'of eligible net revenue', { size: 15, fill: '#A1A1AA' }),
    rule(782, 398, 320),
    `<circle cx='789' cy='428' r='4' fill='#FF7A2E'/>`,
    text(806, 433, `${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch window`, { size: 14, fill: '#D4D4D8' }),
    `<circle cx='789' cy='466' r='4' fill='#FF7A2E'/>`,
    text(806, 471, `${PARTNER_HOLD_DAYS}-day hold before available`, { size: 14, fill: '#D4D4D8' }),
    `<circle cx='789' cy='504' r='4' fill='#FF7A2E'/>`,
    text(806, 509, 'Monthly Payoneer payouts', { size: 14, fill: '#D4D4D8' }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, darkDefs(), body) };
}

function square() {
  const w = W.square;
  const h = 1080;
  const brand = logo(254, 72, 58);
  const body = [
    darkBase(w, h),
    brand.svg,
    text(72, 318, 'FOR AGENCIES, CREATORS & OPERATORS', { size: 12, weight: 700, fill: '#FF9A66', spacing: 2.6 }),
    text(72, 410, 'Refer the', { size: 80, weight: 800, spacing: -2 }),
    text(72, 495, 'businesses you', { size: 80, weight: 800, spacing: -2 }),
    text(72, 580, 'already help.', { size: 80, weight: 800, spacing: -2 }),
    text(72, 684, `Earn ${RATE_LABEL}.`, { size: 80, weight: 800, fill: '#FF7A2E', spacing: -2 }),
    text(72, 730, 'Recurring commission on eligible net revenue,', { size: 19, fill: '#C7C7CF' }),
    text(72, 758, `including renewals. ${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first touch.`, { size: 19, fill: '#C7C7CF' }),
    rect(72, 800, 936, 132, '#0C0C10', 24, "stroke='#FFFFFF' stroke-opacity='0.09'"),
    text(108, 852, `${RATE_LABEL}`, { size: 38, weight: 800, fill: '#FF8A3D' }),
    text(108, 878, 'recurring', { size: 12, fill: '#A1A1AA' }),
    text(390, 852, `${PARTNER_ATTRIBUTION_WINDOW_DAYS} days`, { size: 38, weight: 800 }),
    text(390, 878, 'first touch', { size: 12, fill: '#A1A1AA' }),
    text(690, 852, `${MIN_PAYOUT_LABEL}`, { size: 38, weight: 800 }),
    text(690, 878, 'payout minimum', { size: 12, fill: '#A1A1AA' }),
    pill(72, 962, 338, 52, 'See the partner program', { size: 14 }),
    text(440, 995, 'getnextcall.com/partners', { size: 17, weight: 600, fill: '#E4E4E7' }),
    text(72, 1050, 'Approval required. Commission depends on eligible completed payments. Income is not guaranteed.', { size: 10, fill: C.zinc }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, darkDefs(), body) };
}

function story() {
  const w = W.story;
  const h = 1920;
  const brand = logo(230, 72, 82);
  const body = [
    darkBase(w, h),
    brand.svg,
    text(540, 356, 'NEXTCALL PARTNER PROGRAM', { size: 13, weight: 700, fill: '#FF9A66', spacing: 3, anchor: 'middle' }),
    text(540, 458, 'Your next', { size: 90, weight: 800, spacing: -2.5, anchor: 'middle' }),
    text(540, 558, 'referral can', { size: 90, weight: 800, spacing: -2.5, anchor: 'middle' }),
    text(540, 658, 'keep paying.', { size: 90, weight: 800, fill: '#FF7A2E', spacing: -2.5, anchor: 'middle' }),
    text(540, 722, 'Refer businesses to NextCall.', { size: 21, fill: '#C7C7CF', anchor: 'middle' }),
    text(540, 754, 'Earn recurring commission, not a one-time bounty.', { size: 21, fill: '#C7C7CF', anchor: 'middle' }),
    rect(72, 820, 936, 330, '#0C0C10', 32, "stroke='#FFFFFF' stroke-opacity='0.09'"),
    text(540, 980, `${RATE_LABEL}`, { size: 148, weight: 800, fill: 'url(#orange)', spacing: -7, anchor: 'middle' }),
    text(540, 1028, 'recurring commission', { size: 26, weight: 600, fill: '#F4F4F5', anchor: 'middle' }),
    text(540, 1068, 'on eligible net revenue, after tax and payment fees', { size: 15, fill: '#A1A1AA', anchor: 'middle' }),
    rule(120, 1102, 840),
    text(540, 1134, `Paid monthly through Payoneer · ${MIN_PAYOUT_LABEL} minimum`, { size: 14, fill: '#D4D4D8', anchor: 'middle' }),
    `<circle cx='96' cy='1234' r='5' fill='#FF7A2E'/>`,
    text(122, 1240, `${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch attribution window`, { size: 20, fill: '#E4E4E7' }),
    `<circle cx='96' cy='1296' r='5' fill='#FF7A2E'/>`,
    text(122, 1302, `${PARTNER_HOLD_DAYS}-day hold before commission is available`, { size: 20, fill: '#E4E4E7' }),
    `<circle cx='96' cy='1358' r='5' fill='#FF7A2E'/>`,
    text(122, 1364, 'Renewals stay attributed to you', { size: 20, fill: '#E4E4E7' }),
    `<circle cx='96' cy='1420' r='5' fill='#FF7A2E'/>`,
    text(122, 1426, 'Refunds and chargebacks reverse fairly', { size: 20, fill: '#E4E4E7' }),
    pill(270, 1518, 540, 66, 'Apply at getnextcall.com/partners', { size: 17 }),
    text(540, 1636, 'Approval is manual. Read the full Partner Program Terms before applying.', { size: 14, fill: '#A1A1AA', anchor: 'middle' }),
    text(540, 1786, 'Approval required. Commission depends on eligible completed payments. Income is not guaranteed.', { size: 11, fill: '#52525B', anchor: 'middle' }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, darkDefs(), body) };
}

function emailBanner() {
  const w = W.email;
  const h = 200;
  const brand = mark(70, 24, 38);
  const body = [
    darkBase(w, h),
    brand.svg,
    text(112, 78, 'NEXTCALL', { size: 21, weight: 800, spacing: 3.4 }),
    text(112, 98, 'PARTNER PROGRAM', { size: 9, weight: 700, fill: '#FF8A3D', spacing: 2 }),
    rule(24, 138, 552, '#FFFFFF', 0.1),
    text(320, 74, `Earn ${RATE_LABEL} recurring.`, { size: 25, weight: 800, fill: '#FF8A3D' }),
    text(320, 102, `${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first touch. Monthly payouts.`, { size: 12, fill: '#C7C7CF' }),
    text(24, 172, 'getnextcall.com/partners', { size: 12, weight: 600, fill: '#E4E4E7' }),
    text(576, 172, 'Approval required', { size: 10, fill: '#71717A', anchor: 'end' }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, darkDefs(), body) };
}

function badge() {
  const w = W.badge;
  const h = 1080;
  const brand = mark(300, 390, 168);
  const body = [
    darkBase(w, h),
    `<circle cx='540' cy='440' r='330' fill='none' stroke='#FF5A1F' stroke-opacity='0.16' stroke-width='1.5'/>`,
    `<circle cx='540' cy='440' r='300' fill='none' stroke='#FFFFFF' stroke-opacity='0.06' stroke-width='1'/>`,
    brand.svg,
    text(540, 610, 'NEXTCALL', { size: 44, weight: 800, spacing: 9, anchor: 'middle' }),
    pill(390, 642, 300, 44, 'PARTNER PROGRAM', { size: 11, weight: 700, fill: 'none', color: '#FFB38F', stroke: '#FF5A1F' }),
    text(540, 792, `${RATE_LABEL}`, { size: 118, weight: 800, fill: 'url(#orange)', spacing: -5, anchor: 'middle' }),
    text(540, 832, 'recurring commission', { size: 21, weight: 600, fill: '#E4E4E7', anchor: 'middle' }),
    text(540, 930, 'getnextcall.com/partners', { size: 16, weight: 600, fill: '#A1A1AA', anchor: 'middle' }),
    text(540, 1008, 'Approval required. Commission depends on eligible completed payments. Income is not guaranteed.', { size: 9, fill: '#52525B', anchor: 'middle' }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, darkDefs(), body) };
}

function paperDefs() {
  return [
    '<defs>',
    '<linearGradient id="orange" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0" stop-color="#FF4B00"/>',
    '<stop offset="1" stop-color="#FF8A3D"/>',
    '</linearGradient>',
    '<pattern id="paperGrid" width="56" height="56" patternUnits="userSpaceOnUse">',
    '<path d="M56 0H0V56" fill="none" stroke="#18181B" stroke-opacity="0.035" stroke-width="1"/>',
    '</pattern>',
    '</defs>',
  ].join('');
}

function paperBase(w, h) {
  return [
    rect(0, 0, w, h, C.paper),
    rect(0, 0, w, h, 'url(#paperGrid)'),
    rect(0, 0, w, 12, 'url(#orange)'),
  ].join('');
}

function onePager() {
  const w = W.onePager;
  const h = 1754;
  const brand = logo(248, 70, 50);
  const body = [
    paperBase(w, h),
    brand.svg,
    text(1170, 92, 'PARTNER ONE-PAGER', { size: 11, weight: 700, fill: '#9A3412', spacing: 2.4, anchor: 'end' }),
    text(1170, 114, '2026 · V1', { size: 12, fill: C.zinc, anchor: 'end' }),
    rule(70, 246, 1100, '#18181B', 0.12),
    text(70, 300, 'NEXTCALL PARTNER PROGRAM', { size: 12, weight: 700, fill: '#C2410C', spacing: 3 }),
    text(70, 374, 'A simple referral.', { size: 54, weight: 800, fill: '#111113', spacing: -1.4 }),
    text(70, 434, 'A recurring commission.', { size: 54, weight: 800, fill: '#111113', spacing: -1.4 }),
    text(70, 486, 'Refer businesses that need a 24/7 AI receptionist. When they subscribe,', { size: 17, fill: '#3F3F46' }),
    text(70, 512, `you earn ${RATE_LABEL} of eligible net revenue — including renewals, not just the first payment.`, { size: 17, fill: '#3F3F46' }),
    rect(70, 574, 1100, 146, '#FFF7F1', 22, "stroke='#F3D9C9'"),
    text(110, 634, `${RATE_LABEL}`, { size: 40, weight: 800, fill: '#C2410C' }),
    text(110, 662, 'recurring commission', { size: 12, fill: '#52525B' }),
    rect(345, 600, 1, 94, '#F3D9C9'),
    text(382, 634, `${PARTNER_ATTRIBUTION_WINDOW_DAYS} days`, { size: 40, weight: 800, fill: '#111113' }),
    text(382, 662, 'first-touch window', { size: 12, fill: '#52525B' }),
    rect(650, 600, 1, 94, '#F3D9C9'),
    text(686, 634, `${MIN_PAYOUT_LABEL}`, { size: 40, weight: 800, fill: '#111113' }),
    text(686, 662, 'minimum payout', { size: 12, fill: '#52525B' }),
    rect(900, 600, 1, 94, '#F3D9C9'),
    text(936, 634, 'Monthly', { size: 40, weight: 800, fill: '#111113' }),
    text(936, 662, 'Payoneer payouts', { size: 12, fill: '#52525B' }),
    text(70, 792, 'WHO IT’S FOR', { size: 11, weight: 700, fill: '#C2410C', spacing: 2.4 }),
    text(70, 840, 'Agencies & consultants', { size: 17, weight: 700, fill: '#18181B' }),
    text(70, 864, 'You already help local businesses grow. Give them a', { size: 12, fill: '#52525B' }),
    text(70, 882, 'receptionist that answers every call and captures every lead.', { size: 12, fill: '#52525B' }),
    text(70, 938, 'Creators & communities', { size: 17, weight: 700, fill: '#18181B' }),
    text(70, 962, 'Share a tool you genuinely use with founders and operators.', { size: 12, fill: '#52525B' }),
    text(70, 980, 'Fit and honest promotion matter more than follower count.', { size: 12, fill: '#52525B' }),
    text(70, 1036, 'SaaS & workflow partners', { size: 17, weight: 700, fill: '#18181B' }),
    text(70, 1060, 'Make the introduction when NextCall fits how your', { size: 12, fill: '#52525B' }),
    text(70, 1078, 'customers already work.', { size: 12, fill: '#52525B' }),
    text(650, 792, 'HOW IT WORKS', { size: 11, weight: 700, fill: '#C2410C', spacing: 2.4 }),
    `<circle cx='668' cy='832' r='18' fill='#FF5A1F'/>`,
    text(668, 837, '1', { size: 13, weight: 700, fill: '#FFFFFF', anchor: 'middle' }),
    text(700, 838, 'Apply and get approved.', { size: 16, weight: 700, fill: '#18181B' }),
    text(700, 860, 'Manual review keeps the program credible.', { size: 12, fill: '#52525B' }),
    `<circle cx='668' cy='912' r='18' fill='#FF5A1F'/>`,
    text(668, 917, '2', { size: 13, weight: 700, fill: '#FFFFFF', anchor: 'middle' }),
    text(700, 918, 'Share your unique link.', { size: 16, weight: 700, fill: '#18181B' }),
    text(700, 940, `Your click opens a ${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch window.`, { size: 12, fill: '#52525B' }),
    `<circle cx='668' cy='992' r='18' fill='#FF5A1F'/>`,
    text(668, 997, '3', { size: 13, weight: 700, fill: '#FFFFFF', anchor: 'middle' }),
    text(700, 998, 'They subscribe and pay.', { size: 16, weight: 700, fill: '#18181B' }),
    text(700, 1020, 'Only completed payments count toward commission.', { size: 12, fill: '#52525B' }),
    `<circle cx='668' cy='1072' r='18' fill='#FF5A1F'/>`,
    text(668, 1077, '4', { size: 13, weight: 700, fill: '#FFFFFF', anchor: 'middle' }),
    text(700, 1078, `Earn ${RATE_LABEL} on eligible net revenue.`, { size: 16, weight: 700, fill: '#18181B' }),
    text(700, 1100, `After a ${PARTNER_HOLD_DAYS}-day hold, paid monthly through Payoneer.`, { size: 12, fill: '#52525B' }),
    text(70, 1172, 'THE DETAILS', { size: 11, weight: 700, fill: '#C2410C', spacing: 2.4 }),
    rect(70, 1200, 1100, 196, '#FFFFFF', 22, "stroke='#E7E0D8'"),
    text(100, 1244, 'Eligible net revenue is the completed payment minus tax and payment processing fees.', { size: 14, fill: '#27272A' }),
    text(100, 1282, `Example: a ${EXAMPLE_ELIGIBLE_USD} eligible payment earns a ${EXAMPLE_COMMISSION_USD} commission. A ${MIN_PAYOUT_LABEL} minimum applies.`, { size: 14, fill: '#27272A' }),
    text(100, 1320, `The ${PARTNER_HOLD_DAYS}-day hold protects against refunds and chargebacks. Reversals reduce future earnings.`, { size: 14, fill: '#27272A' }),
    text(100, 1358, 'Approval is required. Existing NextCall customers, self-referrals, and related parties do not qualify.', { size: 14, fill: '#27272A' }),
    rect(70, 1432, 1100, 126, '#FDECE2', 18, "stroke='#F3D0BB'"),
    text(96, 1468, 'DISCLOSE THE RELATIONSHIP', { size: 10, weight: 700, fill: '#9A3412', spacing: 2.2 }),
    text(96, 1498, 'Always tell your audience you may earn a commission. Never present a referral link as an', { size: 12, fill: '#3F3F46' }),
    text(96, 1518, 'unbiased recommendation or hide your participation. Follow the Partner Program Terms and', { size: 12, fill: '#3F3F46' }),
    text(96, 1538, 'the disclosure rules of the platform where you publish.', { size: 12, fill: '#3F3F46' }),
    pill(70, 1602, 420, 58, 'Apply at getnextcall.com/partners', { size: 15 }),
    text(530, 1624, 'Questions? support@getnextcall.com', { size: 13, weight: 600, fill: '#3F3F46' }),
    text(530, 1646, 'Program terms: getnextcall.com/partners/terms', { size: 12, fill: '#71717A' }),
    rule(70, 1692, 1100, '#18181B', 0.1),
    text(70, 1720, 'Approval required. Commission depends on eligible completed payments, not clicks or signups. Income is not guaranteed. Partners are independent contractors responsible for their own taxes.', { size: 9.5, fill: '#71717A' }),
    text(70, 1738, 'Payoneer is a third-party service with its own terms. NextCall may update the program terms with notice.', { size: 9.5, fill: '#71717A' }),
  ].join('');
  return { w, h, svg: svgDoc(w, h, paperDefs(), body) };
}

const outputs = [
  ['nextcall-partner-banner-1200x630', banner()],
  ['nextcall-partner-square-1080x1080', square()],
  ['nextcall-partner-story-1080x1920', story()],
  ['nextcall-partner-email-600x200', emailBanner()],
  ['nextcall-partner-badge-1080x1080', badge()],
  ['nextcall-partner-one-pager-a4', onePager()],
];

for (const [name, asset] of outputs) {
  await save(name, asset.w, asset.h, asset.svg);
}

await writeFile(path.join(OUT, 'nextcall-mark.png'), markBuf);
console.log('rendered nextcall-mark.png');