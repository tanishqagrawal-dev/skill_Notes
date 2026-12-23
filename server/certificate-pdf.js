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

/**
 * Generates an A4 Landscape luxury SKiL MATRiX Certificate PDF as a Buffer.
 */
async function generateWinnerCertificatePdf({
    name = 'Scholar',
    email = '',
    rank = 1,
    monthLabel = 'Monthly Season',
    monthlyXp = 0,
    issueDateStr = '',
    certificateId = 'SKM-CA-VERIFIED',
    certUrl = 'https://skilmatrix.site'
}) {
    const numRank = Number(rank) || 1;
    const theme = numRank === 1
        ? { accent: '#EAB308', light: '#FDE047', soft: '#261D07', pill: 'RANK #1  ·  FIRST PLACE CHAMPION' }
        : (numRank === 2
            ? { accent: '#CBD5E1', light: '#F1F5F9', soft: '#1B2432', pill: 'RANK #2  ·  SECOND PLACE SILVER' }
            : { accent: '#FB923C', light: '#FDBA74', soft: '#2A1408', pill: 'RANK #3  ·  THIRD PLACE BRONZE' });

    const qrBuffer = await QRCode.toBuffer(certUrl, {
        width: 180,
        margin: 1,
        color: { dark: '#05060A', light: '#FFFFFF' }
    });

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: 'A4',
            layout: 'landscape',
            margin: 0,
            info: {
                Title: `SKiL MATRiX Certificate - ${name}`,
                Author: 'SKiL MATRiX (skilmatrix.site)',
                Subject: `Coding Arena Rank #${numRank} Achievement (${monthLabel})`
            }
        });

        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const W = doc.page.width;   // 841.89
        const H = doc.page.height;  // 595.28

        // Outer dark background
        doc.rect(0, 0, W, H).fill('#05060A');

        // Outer accent frame + inner hairline frame
        doc.roundedRect(22, 22, W - 44, H - 44, 12).fill('#0A0D16');
        doc.roundedRect(22, 22, W - 44, H - 44, 12).lineWidth(2).stroke(theme.accent);
        doc.roundedRect(34, 34, W - 68, H - 68, 8).lineWidth(0.75).stroke('#242B3D');

        // Four ornate corner brackets
        const cLen = 22;
        const cPad = 42;
        doc.lineWidth(2.2).strokeColor(theme.accent);
        // TL
        doc.moveTo(cPad, cPad + cLen).lineTo(cPad, cPad).lineTo(cPad + cLen, cPad).stroke();
        // TR
        doc.moveTo(W - cPad - cLen, cPad).lineTo(W - cPad, cPad).lineTo(W - cPad, cPad + cLen).stroke();
        // BL
        doc.moveTo(cPad, H - cPad - cLen).lineTo(cPad, H - cPad).lineTo(cPad + cLen, H - cPad).stroke();
        // BR
        doc.moveTo(W - cPad - cLen, H - cPad).lineTo(W - cPad, H - cPad).lineTo(W - cPad, H - cPad - cLen).stroke();

        // Top Header: Logo + Issuer Name (left) & Rank Pill (right)
        const logoPath = resolveLogoPath();
        if (logoPath) {
            doc.roundedRect(58, 54, 40, 40, 8).fill('#0F172A');
            try {
                doc.image(logoPath, 62, 58, { fit: [32, 32], align: 'center', valign: 'center' });
            } catch (_) {}
        }
        doc.font('Helvetica-Bold').fontSize(17).fillColor('#FFFFFF').text('SKiL ', 108, 58, { continued: true });
        doc.fillColor('#00F2FF').text('MATRiX');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#94A3B8')
            .text('ISSUED BY SKIL MATRIX  ·  SKILMATRIX.SITE', 108, 80, { characterSpacing: 1.2 });

        // Rank Pill
        const pillW = 230;
        const pillH = 26;
        const pillX = W - 58 - pillW;
        const pillY = 61;
        doc.roundedRect(pillX, pillY, pillW, pillH, 13).fill(theme.soft);
        doc.roundedRect(pillX, pillY, pillW, pillH, 13).lineWidth(1).stroke(theme.accent);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(theme.light)
            .text(theme.pill, pillX, pillY + 8.5, { width: pillW, align: 'center', characterSpacing: 0.8 });

        // Header divider
        doc.moveTo(58, 108).lineTo(W - 58, 108).lineWidth(0.75).stroke('#1E2638');

        // Ceremonial Title
        doc.font('Times-Bold').fontSize(30).fillColor('#FFFFFF')
            .text('CERTIFICATE OF ACHIEVEMENT', 0, 130, { width: W, align: 'center', characterSpacing: 2.5 });
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(theme.accent)
            .text('CODING ARENA MONTHLY CHAMPIONSHIP', 0, 168, { width: W, align: 'center', characterSpacing: 2.2 });

        // Presented To
        doc.font('Helvetica').fontSize(10).fillColor('#94A3B8')
            .text('THIS OFFICIAL CREDENTIAL IS PROUDLY PRESENTED TO', 0, 200, { width: W, align: 'center', characterSpacing: 1.4 });

        doc.font('Times-Bold').fontSize(36).fillColor('#FFFFFF')
            .text(String(name || 'Scholar'), 0, 222, { width: W, align: 'center' });

        // Underline under recipient name
        const lineW = 320;
        doc.moveTo((W - lineW) / 2, 266).lineTo((W + lineW) / 2, 266).lineWidth(1.2).stroke(theme.accent);

        if (email) {
            doc.font('Helvetica').fontSize(10.5).fillColor('#64748B')
                .text(String(email), 0, 274, { width: W, align: 'center' });
        }

        // Achievement Statement
        const xpFormatted = Number(monthlyXp || 0).toLocaleString('en-IN');
        doc.font('Helvetica').fontSize(12).fillColor('#CBD5E1')
            .text(
                `For achieving Rank #${numRank} in the SKiL MATRiX Coding Arena — ${monthLabel} with ${xpFormatted} Monthly XP, ` +
                `demonstrating verified excellence in Data Structures, Algorithms, and Competitive Problem Solving.`,
                120,
                302,
                { width: W - 240, align: 'center', lineGap: 4 }
            );

        // 3 Metadata Boxes
        const boxW = 190;
        const boxH = 48;
        const gap = 16;
        const startX = (W - (boxW * 3 + gap * 2)) / 2;
        const boxY = 362;
        const metaBoxes = [
            { lbl: 'ISSUED BY', val: 'SKiL MATRiX Official', color: '#FFFFFF', mono: false },
            { lbl: 'ISSUE DATE', val: issueDateStr || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }), color: '#FFFFFF', mono: false },
            { lbl: 'CERTIFICATE ID', val: certificateId, color: '#00F2FF', mono: true }
        ];
        metaBoxes.forEach((b, idx) => {
            const bx = startX + idx * (boxW + gap);
            doc.roundedRect(bx, boxY, boxW, boxH, 8).fill('#0F1422');
            doc.roundedRect(bx, boxY, boxW, boxH, 8).lineWidth(0.75).stroke('#232C42');
            doc.font('Helvetica-Bold').fontSize(8).fillColor('#64748B')
                .text(b.lbl, bx, boxY + 9, { width: boxW, align: 'center', characterSpacing: 1.1 });
            doc.font(b.mono ? 'Courier-Bold' : 'Helvetica-Bold').fontSize(11).fillColor(b.color)
                .text(b.val, bx, boxY + 24, { width: boxW, align: 'center' });
        });

        // Footer Divider
        doc.moveTo(58, 434).lineTo(W - 58, 434).lineWidth(0.75).stroke('#1E2638');

        // Footer Left: SKiL MATRiX Authority Signature
        doc.font('Times-BoldItalic').fontSize(22).fillColor(theme.light).text('SKiL MATRiX', 62, 456);
        doc.moveTo(62, 486).lineTo(250, 486).lineWidth(0.8).stroke('#334155');
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#FFFFFF').text('Issued by SKiL MATRiX', 62, 494);
        doc.font('Helvetica').fontSize(9.5).fillColor('#94A3B8').text('Official Coding & Academic Authority', 62, 510);

        // Footer Center: Circular Verified Seal
        const sealX = W / 2;
        const sealY = 488;
        doc.circle(sealX, sealY, 36).fill(theme.soft);
        doc.circle(sealX, sealY, 36).lineWidth(1.5).dash(4, { space: 3 }).stroke(theme.accent);
        doc.undash();
        doc.font('Helvetica-Bold').fontSize(11).fillColor(theme.light)
            .text(`#${numRank}`, sealX - 30, sealY - 16, { width: 60, align: 'center' });
        doc.font('Helvetica-Bold').fontSize(7).fillColor('#FFFFFF')
            .text('SKIL MATRIX\nVERIFIED', sealX - 32, sealY + 1, { width: 64, align: 'center', lineGap: 1.5 });

        // Footer Right: QR Code + Verification Info
        const qrSize = 62;
        const qrX = W - 58 - qrSize;
        const qrY = 456;
        doc.roundedRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 6).fill('#FFFFFF');
        doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#64748B')
            .text('CREDENTIAL VERIFICATION', qrX - 180, qrY + 10, { width: 168, align: 'right', characterSpacing: 0.9 });
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#CBD5E1')
            .text('skilmatrix.site', qrX - 180, qrY + 24, { width: 168, align: 'right' });
        doc.font('Courier-Bold').fontSize(9).fillColor('#00F2FF')
            .text(certificateId, qrX - 180, qrY + 40, { width: 168, align: 'right' });

        doc.end();
    });
}

module.exports = { generateWinnerCertificatePdf };
