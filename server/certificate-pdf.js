const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const ASSETS_DIR = path.join(__dirname, '..', 'assets');

function resolveLogoPath() {
    const pngPath = path.join(ASSETS_DIR, 'logo_transparent.png');
    if (fs.existsSync(pngPath)) return pngPath;
    const jpgPath = path.join(ASSETS_DIR, 'logo.jpg');
    if (fs.existsSync(jpgPath)) return jpgPath;
    return null;
}

const MONTH_NAMES = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
];

function resolveIssueDate(monthLabel, providedDate) {
    if (providedDate && String(providedDate).trim()) {
        return String(providedDate).trim();
    }
    const match = String(monthLabel || '').match(/([a-zA-Z]+)\s+(\d{4})/);
    if (match) {
        const mIdx = MONTH_NAMES.indexOf(match[1].toLowerCase());
        const year = Number(match[2]);
        if (mIdx >= 0 && year >= 2000) {
            const firstOfNext = new Date(year, mIdx + 1, 1);
            return firstOfNext.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        }
    }
    return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getRankPalette(numRank, isLight) {
    if (numRank === 1) {
        return isLight
            ? {
                metal: 'GOLD',
                pill: 'RANK #1  ·  FIRST PLACE GOLD',
                accent: '#B0893E',
                accentDeep: '#7C5A18',
                soft: '#FBF5E6',
                pillText: '#6B4C12'
            }
            : {
                metal: 'GOLD',
                pill: 'RANK #1  ·  FIRST PLACE GOLD',
                accent: '#C9A86A',
                accentDeep: '#ECD5A0',
                soft: '#1B160C',
                pillText: '#ECD5A0'
            };
    }
    if (numRank === 2) {
        return isLight
            ? {
                metal: 'SILVER',
                pill: 'RANK #2  ·  SECOND PLACE SILVER',
                accent: '#64748B',
                accentDeep: '#334155',
                soft: '#F1F5F9',
                pillText: '#334155'
            }
            : {
                metal: 'SILVER',
                pill: 'RANK #2  ·  SECOND PLACE SILVER',
                accent: '#B8C0CC',
                accentDeep: '#E5E9F0',
                soft: '#17191E',
                pillText: '#E5E9F0'
            };
    }
    return isLight
        ? {
            metal: 'BRONZE',
            pill: 'RANK #3  ·  THIRD PLACE BRONZE',
            accent: '#A66238',
            accentDeep: '#7A3E1A',
            soft: '#FAF0E8',
            pillText: '#7A3E1A'
        }
        : {
            metal: 'BRONZE',
            pill: 'RANK #3  ·  THIRD PLACE BRONZE',
            accent: '#C48358',
            accentDeep: '#E8B896',
            soft: '#1D140E',
            pillText: '#E8B896'
        };
}

/**
 * Generates an A4 Landscape editorial luxury SKiL MATRiX Certificate PDF as a Buffer.
 * Matches the new landing page theme (Obsidian #0A0A0A + Smoked Ivory #F5F1EB + Desert Titanium).
 * Supports both mode: 'dark' (digital/LinkedIn) and mode: 'light' (ink-friendly print).
 */
async function generateWinnerCertificatePdf({
    name = 'Scholar',
    rank = 1,
    monthLabel = 'Monthly Season',
    monthlyXp = 0,
    issueDateStr = '',
    certificateId = 'SKM-CA-VERIFIED',
    certUrl = 'https://skilmatrix.site',
    mode = 'dark',
    status = 'verified',
    totalParticipants = null
}) {
    const numRank = Math.min(3, Math.max(1, Number(rank) || 1));
    const isLight = String(mode || 'dark').toLowerCase() === 'light';
    const theme = getRankPalette(numRank, isLight);
    const finalIssueDate = resolveIssueDate(monthLabel, issueDateStr);

    const ui = isLight
        ? {
            pageBg: '#F4EFE6',
            cardBg: '#FFFFFF',
            innerBg: '#FFFDF9',
            borderOuter: theme.accent,
            borderInner: '#DFD8CC',
            divider: '#E6DFD3',
            textPrimary: '#12110F',
            textSecondary: '#4A4640',
            textMuted: '#787268',
            boxBg: '#F7F3EC',
            boxBorder: '#E0D9CD',
            stampBg: '#F7F3EC',
            stampBorder: theme.accent,
            logoBg: '#12110F',
            logoBorder: '#2A2825',
            qrBorder: theme.accent
        }
        : {
            pageBg: '#080808',
            cardBg: '#0E0E0E',
            innerBg: '#111111',
            borderOuter: theme.accent,
            borderInner: '#262421',
            divider: '#22201D',
            textPrimary: '#F5F1EB',
            textSecondary: '#C8C2B8',
            textMuted: '#8E8C88',
            boxBg: '#161514',
            boxBorder: '#2A2825',
            stampBg: '#161514',
            stampBorder: theme.accent,
            logoBg: '#171614',
            logoBorder: '#2E2B26',
            qrBorder: theme.accent
        };

    const qrBuffer = await QRCode.toBuffer(certUrl, {
        width: 180,
        margin: 1,
        color: { dark: '#12110F', light: '#FFFFFF' }
    });

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: 'A4',
            layout: 'landscape',
            margin: 0,
            info: {
                Title: `SKiL MATRiX Certificate - ${name}`,
                Author: 'SKiL MATRiX (skilmatrix.site)',
                Subject: `Coding Arena Rank #${numRank} ${theme.metal} (${monthLabel})`
            }
        });

        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const W = doc.page.width;   // 841.89
        const H = doc.page.height;  // 595.28

        // Full-bleed background clipped cleanly to exact page bounds
        doc.save();
        doc.rect(0, 0, W, H).fill(ui.pageBg);
        doc.restore();

        // Outer editorial frame + inner card surface
        doc.roundedRect(20, 20, W - 40, H - 40, 12).fill(ui.cardBg);
        doc.roundedRect(20, 20, W - 40, H - 40, 12).lineWidth(1.6).stroke(ui.borderOuter);
        doc.roundedRect(31, 31, W - 62, H - 62, 8).fill(ui.innerBg);
        doc.roundedRect(31, 31, W - 62, H - 62, 8).lineWidth(0.75).stroke(ui.borderInner);

        // Four architectural corner brackets
        const cLen = 18;
        const cPad = 40;
        doc.lineWidth(1.8).strokeColor(theme.accent);
        doc.moveTo(cPad, cPad + cLen).lineTo(cPad, cPad).lineTo(cPad + cLen, cPad).stroke();
        doc.moveTo(W - cPad - cLen, cPad).lineTo(W - cPad, cPad).lineTo(W - cPad, cPad + cLen).stroke();
        doc.moveTo(cPad, H - cPad - cLen).lineTo(cPad, H - cPad).lineTo(cPad + cLen, H - cPad).stroke();
        doc.moveTo(W - cPad - cLen, H - cPad).lineTo(W - cPad, H - cPad).lineTo(W - cPad, H - cPad - cLen).stroke();

        // Header: Original SKiL MATRiX Logo (both dark & light modes) + Wordmark & Rank Pill
        const logoPath = resolveLogoPath();
        if (logoPath) {
            doc.roundedRect(62, 54, 42, 42, 9).fill(ui.logoBg);
            doc.roundedRect(62, 54, 42, 42, 9).lineWidth(0.9).stroke(isLight ? theme.accent : ui.logoBorder);
            try {
                doc.image(logoPath, 67, 59, { fit: [32, 32], align: 'center', valign: 'center' });
            } catch (_) {}
        }
        doc.font('Helvetica-Bold').fontSize(17).fillColor(ui.textPrimary).text('SKiL ', 114, 58, { continued: true });
        doc.fillColor(theme.accent).text('MATRiX');
        doc.font('Helvetica-Bold').fontSize(7.8).fillColor(ui.textMuted)
            .text('CODING ARENA  ·  SKILMATRIX.SITE', 114, 80, { characterSpacing: 1.4 });

        // Rank Pill
        const pillW = 228;
        const pillH = 27;
        const pillX = W - 62 - pillW;
        const pillY = 61.5;
        doc.roundedRect(pillX, pillY, pillW, pillH, 13.5).fill(theme.soft);
        doc.roundedRect(pillX, pillY, pillW, pillH, 13.5).lineWidth(1).stroke(theme.accent);
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor(theme.pillText)
            .text(theme.pill, pillX, pillY + 9.2, { width: pillW, align: 'center', characterSpacing: 0.9 });

        // Header divider
        doc.moveTo(62, 110).lineTo(W - 62, 110).lineWidth(0.75).stroke(ui.divider);

        // Ceremonial Editorial Title
        doc.font('Times-Bold').fontSize(32).fillColor(ui.textPrimary)
            .text('CERTIFICATE OF ACHIEVEMENT', 0, 136, { width: W, align: 'center', characterSpacing: 2.4 });
        doc.font('Helvetica-Bold').fontSize(9).fillColor(theme.accentDeep)
            .text('CODING ARENA MONTHLY CHAMPIONSHIP', 0, 177, { width: W, align: 'center', characterSpacing: 2.6 });

        // Presented To (NO personal email on public shareable certificate)
        doc.font('Helvetica').fontSize(9).fillColor(ui.textMuted)
            .text('PROUDLY PRESENTED TO', 0, 212, { width: W, align: 'center', characterSpacing: 2.2 });

        doc.font('Times-Bold').fontSize(42).fillColor(ui.textPrimary)
            .text(String(name || 'Scholar'), 0, 232, { width: W, align: 'center' });

        // Hairline rule under recipient name with center diamond accent
        const ruleHalf = 175;
        const midX = W / 2;
        const ruleY = 285;
        doc.moveTo(midX - ruleHalf, ruleY).lineTo(midX - 10, ruleY).lineWidth(0.9).stroke(theme.accent);
        doc.moveTo(midX + 10, ruleY).lineTo(midX + ruleHalf, ruleY).lineWidth(0.9).stroke(theme.accent);
        doc.save();
        doc.moveTo(midX, ruleY - 3.5).lineTo(midX + 4, ruleY).lineTo(midX, ruleY + 3.5).lineTo(midX - 4, ruleY).closePath().fill(theme.accent);
        doc.restore();

        // Achievement Statement (with optional cohort context)
        const xpFormatted = Number(monthlyXp || 0).toLocaleString('en-IN');
        const cohortStr = totalParticipants ? ` among ${Number(totalParticipants).toLocaleString('en-IN')} participants` : '';
        doc.font('Helvetica').fontSize(11.8).fillColor(ui.textSecondary)
            .text(
                `For securing Rank #${numRank} (${theme.metal})${cohortStr} in the SKiL MATRiX Coding Arena — ${monthLabel} with ${xpFormatted} Monthly XP, ` +
                `demonstrating excellence in Data Structures, Algorithms, and Competitive Problem Solving.`,
                118,
                305,
                { width: W - 236, align: 'center', lineGap: 4.5 }
            );

        // 3 Metadata Cards
        const boxW = 196;
        const boxH = 48;
        const gap = 16;
        const startX = (W - (boxW * 3 + gap * 2)) / 2;
        const boxY = 365;
        const metaBoxes = [
            { lbl: 'SEASON', val: String(monthLabel || 'Monthly Season'), color: ui.textPrimary, mono: false },
            { lbl: 'ISSUE DATE', val: finalIssueDate, color: ui.textPrimary, mono: false },
            { lbl: 'CERTIFICATE ID', val: certificateId, color: theme.accentDeep, mono: true }
        ];
        metaBoxes.forEach((b, idx) => {
            const bx = startX + idx * (boxW + gap);
            doc.roundedRect(bx, boxY, boxW, boxH, 8).fill(ui.boxBg);
            doc.roundedRect(bx, boxY, boxW, boxH, 8).lineWidth(0.75).stroke(ui.boxBorder);
            doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ui.textMuted)
                .text(b.lbl, bx, boxY + 10, { width: boxW, align: 'center', characterSpacing: 1.4 });
            doc.font(b.mono ? 'Courier-Bold' : 'Helvetica-Bold').fontSize(b.mono ? 10.2 : 11).fillColor(b.color)
                .text(b.val, bx, boxY + 25, { width: boxW, align: 'center' });
        });

        // Footer Divider
        doc.moveTo(62, 434).lineTo(W - 62, 434).lineWidth(0.75).stroke(ui.divider);

        // Footer Left: Clean Editorial Authentication Lockup (no heavy box clutter or fake squiggle)
        const authX = 64;
        const authY = 456;
        doc.save();
        doc.circle(authX + 3, authY + 4, 2.6).fill(theme.accent);
        doc.restore();
        doc.font('Helvetica-Bold').fontSize(7.2).fillColor(theme.accentDeep)
            .text('DIGITALLY VERIFIED CREDENTIAL', authX + 10, authY + 0.5, { width: 220, characterSpacing: 1.1 });
        doc.font('Times-Bold').fontSize(19).fillColor(ui.textPrimary)
            .text('SKiL MATRiX', authX, authY + 13, { width: 220, characterSpacing: 0.6 });
        doc.moveTo(authX, authY + 37).lineTo(authX + 190, authY + 37).lineWidth(0.9).stroke(theme.accent);
        doc.font('Helvetica-Bold').fontSize(9.2).fillColor(ui.textPrimary)
            .text('Coding Arena Issuing Authority', authX, authY + 43, { width: 220 });
        doc.font('Courier').fontSize(7.4).fillColor(ui.textMuted)
            .text(`Signed ${finalIssueDate}  ·  Ref ${String(certificateId).slice(-6)}`, authX, authY + 56, { width: 220 });

        // Footer Center: Embossed Double-Ring Award Medallion
        const sealX = W / 2;
        const sealY = 485;
        doc.circle(sealX, sealY, 37).fill(theme.soft);
        doc.circle(sealX, sealY, 37).lineWidth(1.7).stroke(theme.accent);
        doc.circle(sealX, sealY, 32.5).lineWidth(0.65).stroke(theme.accentDeep);

        doc.save();
        doc.lineWidth(0.75).strokeColor(theme.accent);
        for (let i = 0; i < 24; i++) {
            const ang = (i * Math.PI * 2) / 24;
            const r1 = i % 2 === 0 ? 27 : 28.5;
            const r2 = 30.5;
            doc.moveTo(sealX + Math.cos(ang) * r1, sealY + Math.sin(ang) * r1)
                .lineTo(sealX + Math.cos(ang) * r2, sealY + Math.sin(ang) * r2)
                .stroke();
        }
        doc.restore();

        doc.font('Times-Bold').fontSize(14).fillColor(theme.accentDeep)
            .text(`#${numRank}`, sealX - 28, sealY - 17, { width: 56, align: 'center' });
        doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ui.textPrimary)
            .text(theme.metal, sealX - 28, sealY - 0.5, { width: 56, align: 'center', characterSpacing: 1.4 });
        doc.font('Helvetica').fontSize(5.5).fillColor(ui.textMuted)
            .text('VERIFIED', sealX - 28, sealY + 10.5, { width: 56, align: 'center', characterSpacing: 1.2 });

        // Footer Right: Harmonized QR Verification Card
        const qrSize = 58;
        const qrX = W - 66 - qrSize;
        const qrY = 456;
        doc.roundedRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 8).fill('#FFFFFF');
        doc.roundedRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 8).lineWidth(1).stroke(ui.qrBorder);
        doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

        doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ui.textMuted)
            .text('CREDENTIAL VERIFICATION', qrX - 186, qrY + 8, { width: 170, align: 'right', characterSpacing: 1.1 });
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(ui.textPrimary)
            .text('Scan QR to verify', qrX - 186, qrY + 21, { width: 170, align: 'right' });
        // Auto-scale long certificate IDs so they never crowd adjacent borders/QR
        const cidFontSize = String(certificateId).length > 22 ? 7.2 : 8.2;
        doc.font('Courier-Bold').fontSize(cidFontSize).fillColor(theme.accentDeep)
            .text(certificateId, qrX - 196, qrY + 37, { width: 180, align: 'right' });
        doc.font('Helvetica').fontSize(7.4).fillColor(ui.textMuted)
            .text('skilmatrix.site', qrX - 196, qrY + 50, { width: 180, align: 'right' });

        // Revoked watermark if registry marks this credential revoked
        if (String(status).toLowerCase() === 'revoked') {
            doc.save();
            doc.translate(W / 2, H / 2);
            doc.rotate(-22);
            doc.font('Helvetica-Bold').fontSize(74).fillColor('#DC2626').fillOpacity(0.18)
                .text('REVOKED', -240, -34, { width: 480, align: 'center', characterSpacing: 14 });
            doc.restore();
        }

        doc.end();
    });
}

module.exports = { generateWinnerCertificatePdf, resolveIssueDate };
