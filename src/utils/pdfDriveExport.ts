import { SMB_TAXONOMY } from '../data/taxonomy';
import type { AuditLead, AuditSession } from '../types/audit';
import { shareBinaryToDrive } from './nativeBridge';

function formatRs(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-IN')}`;
}

function sanitizePdfText(value: string): string {
  return value
    .replace(/₹/g, 'Rs. ')
    .replace(/[•·]/g, ' - ')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function generateMasterPdfBinary(
  session: AuditSession
): Promise<{ filename: string; blob: Blob; base64: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header Banner
  doc.setFillColor(11, 87, 208);
  doc.roundedRect(marginX, y, contentW, 28, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('BIOSPHERE AI & WEB SAAS  |  MASTER AUDIT DOSSIER', marginX + 5, y + 7.5);

  doc.setFontSize(15);
  doc.text(sanitizePdfText(session.areaQuery), marginX + 5, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const dateLabel = new Date(session.updatedAt).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const modeLabel = session.isSampleData ? 'SAMPLE PREVIEW' : 'LIVE OSM HARVEST';
  doc.text(`${dateLabel}  |  ${modeLabel}  |  ${session.leads.length} Leads`, marginX + 5, y + 23);

  y += 35;

  // KPI Summary Strip (2 rows x 3 cols)
  const gapRate =
    session.stats.approvedACCount > 0
      ? Math.round((session.stats.noWebsiteCount / session.stats.approvedACCount) * 100)
      : 0;
  const kpis = [
    ['RAW OSM', String(session.stats.rawOsmCount)],
    ['VERIFIED LEADS', String(session.stats.approvedBCCount)],
    ['NO WEBSITE', `${session.stats.noWebsiteCount} (${gapRate}%)`],
    ['NO WHATSAPP', String(session.stats.noWhatsAppCount)],
    ['SETUP PIPELINE', formatRs(session.stats.totalSetupPipelineInr)],
    ['MONTHLY MRR', formatRs(session.stats.totalMonthlyRetainerInr)],
  ];
  const kpiW = (contentW - 6) / 3;
  const kpiH = 15;
  kpis.forEach(([label, val], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = marginX + col * (kpiW + 3);
    const boxY = y + row * (kpiH + 3);
    doc.setFillColor(240, 244, 249);
    doc.setDrawColor(225, 229, 236);
    doc.roundedRect(x, boxY, kpiW, kpiH, 2, 2, 'FD');
    doc.setTextColor(100, 110, 120);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text(label, x + 3, boxY + 5);
    doc.setTextColor(idx === 1 || idx === 4 ? 20 : 31, idx === 1 || idx === 4 ? 108 : 31, idx === 1 || idx === 4 ? 46 : 31);
    doc.setFontSize(10.5);
    doc.text(val, x + 3, boxY + 11.5);
  });

  y += kpiH * 2 + 10;

  // Group leads by category
  const byCat = new Map<number, AuditLead[]>();
  for (const lead of session.leads) {
    const list = byCat.get(lead.categoryId) ?? [];
    list.push(lead);
    byCat.set(lead.categoryId, list);
  }

  const populatedCats = SMB_TAXONOMY.filter((c) => (byCat.get(c.id)?.length ?? 0) > 0);

  // Category Overview Table
  doc.setTextColor(31, 31, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Category Breakdown', marginX, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  for (const cat of populatedCats) {
    const list = byCat.get(cat.id) ?? [];
    const setupSum = list.reduce((acc, l) => acc + (l.solution?.pricing.setupFeeInr ?? 0), 0);
    ensureSpace(6);
    doc.setTextColor(31, 31, 31);
    doc.text(`${cat.id}. ${sanitizePdfText(cat.name)}`, marginX + 1, y);
    doc.setTextColor(80, 90, 100);
    doc.text(`${list.length} shop(s)`, marginX + 112, y);
    doc.setTextColor(20, 108, 46);
    doc.text(formatRs(setupSum), marginX + contentW, y, { align: 'right' });
    doc.setDrawColor(235, 238, 242);
    doc.line(marginX, y + 1.5, marginX + contentW, y + 1.5);
    y += 5.5;
  }

  y += 5;

  // Detailed Lead Cards grouped by Category
  for (const cat of populatedCats) {
    const list = byCat.get(cat.id) ?? [];
    ensureSpace(22);

    doc.setFillColor(211, 227, 253);
    doc.roundedRect(marginX, y, contentW, 8, 1.5, 1.5, 'F');
    doc.setTextColor(4, 30, 73);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`${cat.id}. ${sanitizePdfText(cat.name)} (${list.length})`, marginX + 3, y + 5.5);
    y += 11;

    for (const lead of list) {
      const contactParts: string[] = [];
      if (lead.phone) contactParts.push(`Phone: ${lead.phone}`);
      if (lead.socials.whatsapp) contactParts.push(`WA: ${lead.socials.whatsapp}`);
      if (lead.email) contactParts.push(`Email: ${lead.email}`);
      if (lead.website) contactParts.push(`Web: ${lead.website}`);
      if (lead.socials.instagram) contactParts.push(`IG: ${lead.socials.instagram}`);
      if (lead.socials.facebook) contactParts.push(`FB: ${lead.socials.facebook}`);
      const contactLine = contactParts.length > 0 ? sanitizePdfText(contactParts.join('  |  ')) : 'No direct contact listed on OSM';

      const ownershipLine = lead.ownership?.label ? sanitizePdfText(lead.ownership.label) : 'Independent Local SMB';
      const gapsLine = lead.solution?.digitalGaps?.length
        ? sanitizePdfText(lead.solution.digitalGaps.join('; '))
        : '';
      const delivLine = lead.solution?.deliverables?.length
        ? sanitizePdfText(lead.solution.deliverables.join('; '))
        : '';
      const revLine = lead.solution?.revenueMechanism ? sanitizePdfText(lead.solution.revenueMechanism) : '';
      const connectLine = lead.solution?.connectPlan?.howToConnect
        ? sanitizePdfText(lead.solution.connectPlan.howToConnect)
        : '';
      const priceLine = lead.solution
        ? `${formatRs(lead.solution.pricing.setupFeeInr)} setup + ${formatRs(lead.solution.pricing.monthlyRetainerInr)}/mo`
        : 'Pending Stage B';

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const wrapW = contentW - 6;
      const contactWrapped = doc.splitTextToSize(contactLine, wrapW);
      const gapsWrapped = gapsLine ? doc.splitTextToSize(`Gaps: ${gapsLine}`, wrapW) : [];
      const delivWrapped = delivLine ? doc.splitTextToSize(`Solution: ${delivLine}`, wrapW) : [];
      const revWrapped = revLine ? doc.splitTextToSize(`ROI: ${revLine}`, wrapW) : [];
      const connectWrapped = connectLine ? doc.splitTextToSize(`Connect: ${connectLine}`, wrapW) : [];

      const linesCount =
        contactWrapped.length +
        gapsWrapped.length +
        delivWrapped.length +
        revWrapped.length +
        connectWrapped.length;
      const cardH = 14 + linesCount * 3.55 + 3;

      ensureSpace(cardH + 3);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(218, 224, 232);
      doc.roundedRect(marginX, y, contentW, cardH, 2, 2, 'FD');

      // Card title + price
      doc.setTextColor(31, 31, 31);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.4);
      doc.text(sanitizePdfText(lead.name), marginX + 3, y + 5.2);

      doc.setTextColor(20, 108, 46);
      doc.setFontSize(8.2);
      doc.text(priceLine, marginX + contentW - 3, y + 5.2, { align: 'right' });

      doc.setTextColor(90, 100, 110);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      const subText = sanitizePdfText(
        `${lead.subcategory}  |  ${ownershipLine}  |  ${lead.lat.toFixed(4)}, ${lead.lon.toFixed(4)}  |  ${lead.status}`
      );
      doc.text(subText, marginX + 3, y + 9.4);

      let cy = y + 13.4;
      doc.setFontSize(7.6);
      doc.setTextColor(11, 87, 208);
      doc.text(contactWrapped, marginX + 3, cy);
      cy += contactWrapped.length * 3.55;

      doc.setTextColor(55, 65, 81);
      if (gapsWrapped.length) {
        doc.text(gapsWrapped, marginX + 3, cy);
        cy += gapsWrapped.length * 3.55;
      }
      if (delivWrapped.length) {
        doc.text(delivWrapped, marginX + 3, cy);
        cy += delivWrapped.length * 3.55;
      }
      if (revWrapped.length) {
        doc.text(revWrapped, marginX + 3, cy);
        cy += revWrapped.length * 3.55;
      }
      if (connectWrapped.length) {
        doc.setTextColor(15, 118, 110);
        doc.text(connectWrapped, marginX + 3, cy);
      }

      y += cardH + 3.2;
    }

    y += 2.5;
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(130, 138, 148);
    doc.text(
      `Biosphere Area Audit  |  ${sanitizePdfText(session.areaQuery)}`,
      marginX,
      pageH - 7
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 7, { align: 'right' });
  }

  const slug = session.areaQuery.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Area';
  const filename = `Biosphere-Audit-${slug}.pdf`;
  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const base64 = arrayBufferToBase64(arrayBuffer);

  return { filename, blob, base64 };
}

export async function savePdfToDrive(
  session: AuditSession
): Promise<'drive' | 'shared' | 'downloaded'> {
  const { filename, blob, base64 } = await generateMasterPdfBinary(session);
  return shareBinaryToDrive(filename, blob, base64, 'application/pdf');
}
