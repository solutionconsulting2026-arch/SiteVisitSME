import { CONDITION_LABEL, OCCUPANCY_LABEL, valuationLtv } from '../valuation';
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from '@react-pdf/renderer';
import type { SiteVisitContext, SiteVisitDraft } from '../../types/sv';
import { formatDisplayDate, formatDisplayDateTime, formatRM } from '../format';
import { downscaleForPdf } from '../image';
import {
  FLQ_ITEMS,
  PHOTO_CATEGORY_LABELS,
  flqResult,
} from '../svRules';
import { loadPhotoBlob } from '../../store/blobStore';
import { businessNature } from '../svRules';

export interface PdfPhotoItem {
  id: string;
  category: string;
  takenAt: string;
  gps: string;
  dataUrl: string;
  pins: { n: number; note: string }[];
  location: string;
  ai?: string;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 58,
    paddingBottom: 44,
    paddingHorizontal: 32,
    fontSize: 9,
    fontFamily: 'Helvetica',
    color: '#1D1F24',
  },
  header: {
    position: 'absolute',
    top: 18,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E5EA',
    paddingBottom: 8,
  },
  logoBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#626873',
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 8,
    color: '#626873',
  },
  footer: {
    position: 'absolute',
    bottom: 16,
    left: 32,
    right: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E3E5EA',
    paddingTop: 6,
    fontSize: 7.5,
    color: '#626873',
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#1D1F24',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 6,
    color: '#0057A8',
    borderBottomWidth: 1,
    borderBottomColor: '#E6F0FA',
    paddingBottom: 3,
  },
  card: {
    borderWidth: 1,
    borderColor: '#E3E5EA',
    borderRadius: 6,
    padding: 8,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  col: {
    flex: 1,
  },
  label: {
    fontSize: 7.5,
    color: '#626873',
    marginBottom: 1,
  },
  val: {
    fontSize: 9,
    color: '#1D1F24',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    fontSize: 8,
    fontWeight: 'bold',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F5F6F8',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E5EA',
    padding: 5,
    fontWeight: 'bold',
    fontSize: 8,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E5EA',
    padding: 5,
    fontSize: 8,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoCell: {
    width: '48%',
    borderWidth: 1,
    borderColor: '#E3E5EA',
    borderRadius: 6,
    padding: 6,
    marginBottom: 6,
  },
  photoImg: {
    width: '100%',
    height: 115,
    objectFit: 'contain',
    backgroundColor: '#F5F6F8',
    marginBottom: 4,
  },
  sigImg: {
    width: 150,
    height: 55,
    objectFit: 'contain',
    borderWidth: 1,
    borderColor: '#E3E5EA',
    marginTop: 4,
  },
});

function badgeColors(tone: 'GREEN' | 'AMBER' | 'RED' | 'LOW' | 'MEDIUM' | 'HIGH' | 'INFO') {
  if (tone === 'GREEN' || tone === 'LOW') return { backgroundColor: '#E8F5EE', color: '#1B7F4B' };
  if (tone === 'AMBER' || tone === 'MEDIUM') return { backgroundColor: '#FEF4E6', color: '#A35D00' };
  if (tone === 'RED' || tone === 'HIGH') return { backgroundColor: '#FEECEB', color: '#B42318' };
  return { backgroundColor: '#E6F0FA', color: '#0057A8' };
}

interface ReportDocumentProps {
  draft: SiteVisitDraft;
  context: SiteVisitContext;
  reportId: string;
  generatedAt: string;
  photos: PdfPhotoItem[];
}

const LOGO_SRC = typeof window !== 'undefined' ? `${window.location.origin}/rhb-logo.png` : '/rhb-logo.png';

export function ReportDocument({
  draft,
  context,
  reportId,
  generatedAt,
  photos,
}: ReportDocumentProps) {
  const flq = flqResult(draft.flq);
  const photoPages: PdfPhotoItem[][] = [];
  for (let i = 0; i < photos.length; i += 6) photoPages.push(photos.slice(i, i + 6));
  const comments = Object.entries(draft.photoComments || {}).filter(([, v]) => v.trim());
  const locLabel = (id: string) => `Location ${draft.locations.findIndex((l) => l.id === id) + 1}`;

  const PageHeader = () => (
    <View style={styles.header} fixed>
      <Image src={LOGO_SRC} style={{ height: 18, width: 50, objectFit: 'contain' }} />
      <Text style={{ fontWeight: 'bold', fontSize: 10 }}>Site Visit Report</Text>
      <Text
        style={{ fontSize: 8, color: '#626873' }}
        render={({ pageNumber, totalPages }) => `${context.appRef} · Page ${pageNumber}/${totalPages}`}
      />
    </View>
  );

  const PageFooter = () => (
    <View style={styles.footer} fixed>
      <Text>RHB Banking Group · Internal</Text>
      <Text>
        Generated {formatDisplayDateTime(generatedAt)} · {reportId}
      </Text>
    </View>
  );

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <PageHeader />
        <PageFooter />

        <Text style={styles.title}>{context.companyName}</Text>
        <Text style={{ color: '#626873', marginBottom: 6 }}>
          BRN: {context.brn} · Ref: {context.appRef} · {context.customerType}
        </Text>
        <View style={styles.badgeRow}>
          <Text style={[styles.badge, badgeColors(flq.status)]}>FLQ: {flq.status}</Text>
          <Text style={[styles.badge, badgeColors('INFO')]}>Photos: {draft.photos.length}</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Facility</Text>
              <Text style={styles.val}>
                {context.product} · {formatRM(context.aip.amount)} / {context.aip.tenureMonths} months
              </Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Visit</Text>
              <Text style={styles.val}>
                {formatDisplayDate(draft.details.date)} · RM: {context.rm.name}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>1. Nature of Business &amp; Locations</Text>
        <View style={styles.card}>
          <Text style={[styles.val, { marginBottom: 6 }]}>{draft.details.natureOfBusiness || businessNature(context) || '-'}</Text>
          {draft.locations.map((loc, idx) => (
            <View key={loc.id} style={styles.tableRow}>
              <Text style={{ width: '18%', fontWeight: 'bold' }}>Location {idx + 1}</Text>
              <Text style={{ width: '52%', paddingRight: 8 }}>{loc.address}</Text>
              <Text style={{ width: '30%' }}>{loc.types.join(', ')}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>2. Forced Labour Questionnaire (FLQ: {flq.status})</Text>
        <View style={styles.card}>
          {FLQ_ITEMS.map((item) => {
            const ans = draft.flq.answers[item.id];
            return (
              <View key={item.id} style={styles.tableRow}>
                <Text style={{ width: '62%' }}>
                  {item.num}. {item.label}
                </Text>
                <Text style={{ width: '10%', fontWeight: 'bold' }}>{ans?.value || '-'}</Text>
                <Text style={{ width: '28%' }}>{ans?.note || ''}</Text>
              </View>
            );
          })}
        </View>
        {draft.flq.escalation ? (
          <Text style={{ color: '#B42318', marginBottom: 6 }}>Escalation: {draft.flq.escalation}</Text>
        ) : null}

        {context.property && (
          <>
            <Text style={styles.sectionTitle}>Property Valuation</Text>
            <View style={styles.card}>
              {[
                ['Property', `${context.property.type}, ${context.property.titleType} (${context.property.tenure})`],
                ['Address', context.property.address],
                ['Purchase price', `RM ${context.property.purchasePrice.toLocaleString('en-MY')}`],
                ['Panel valuer', draft.valuation?.valuer || '-'],
                ['Inspection date', draft.valuation?.inspectionDate || '-'],
                ['Market value', draft.valuation?.marketValue ? `RM ${draft.valuation.marketValue.toLocaleString('en-MY')}` : '-'],
                ['Forced-sale value', draft.valuation?.forcedSaleValue ? `RM ${draft.valuation.forcedSaleValue.toLocaleString('en-MY')}` : '-'],
                ['Condition / occupancy', `${CONDITION_LABEL[draft.valuation?.condition || '']} / ${OCCUPANCY_LABEL[draft.valuation?.occupancy || '']}`],
                ['Title verified', draft.valuation?.titleVerified ? 'Yes' : 'No'],
                ['LTV (lower of price and MV)', (() => { const l = valuationLtv(context.aip.amount, context.property!, draft.valuation); return l !== undefined ? `${l}%` : '-'; })()],
                ['Remarks', draft.valuation?.remarks || '-'],
              ].map(([k, v]) => (
                <View key={k} style={styles.tableRow}>
                  <Text style={{ width: '35%' }}>{k}</Text>
                  <Text style={{ width: '65%', fontWeight: 'bold' }}>{v}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>3. Existing Covenants</Text>
        <View style={styles.card}>
          {(context.covenants || []).length === 0 ? (
            <Text style={styles.val}>None</Text>
          ) : null}
          {(context.covenants || []).map((cov) => {
            const resp = draft.covenants.find((c) => c.id === cov.id);
            return (
              <View key={cov.id} style={styles.tableRow}>
                <Text style={{ width: '45%', paddingRight: 8 }}>Covenant: {cov.text}</Text>
                <Text style={{ width: '20%', fontWeight: 'bold' }}>{resp?.status || '-'}</Text>
                <Text style={{ width: '35%' }}>{resp?.remarks || ''}</Text>
              </View>
            );
          })}
        </View>

        {comments.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>4. Photo Comments</Text>
            <View style={styles.card}>
              {comments.map(([key, text]) => {
                const [locId, cat] = key.split(':');
                return (
                  <View key={key} style={styles.tableRow}>
                    <Text style={{ width: '40%' }}>
                      {locLabel(locId)} · {PHOTO_CATEGORY_LABELS[cat as keyof typeof PHOTO_CATEGORY_LABELS] || cat}
                    </Text>
                    <Text style={{ width: '60%' }}>{text}</Text>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {draft.aiReview && (
          <>
            <Text style={styles.sectionTitle}>
              {comments.length > 0 ? '5' : '4'}. AI Review ({draft.aiReview.score}/100 ·{' '}
              {draft.aiReview.rating.replace(/_/g, ' ').toLowerCase()})
            </Text>
            <View style={styles.card}>
              <Text style={{ fontWeight: 'bold', marginBottom: 3 }}>{draft.aiReview.headline}</Text>
              <Text style={{ marginBottom: 5 }}>{draft.aiReview.summary}</Text>
              {[
                ['Strengths', draft.aiReview.strengths],
                ['Concerns', draft.aiReview.concerns],
                ['Recommended actions', draft.aiReview.recommendations],
              ].map(([title, items]) =>
                (items as string[]).length ? (
                  <View key={title as string} style={{ marginBottom: 4 }}>
                    <Text style={styles.label}>{title as string}</Text>
                    {(items as string[]).map((t) => (
                      <Text key={t}>• {t}</Text>
                    ))}
                  </View>
                ) : null
              )}
              <Text style={{ fontSize: 7, color: '#626873', marginTop: 3 }}>
                Photos: {draft.aiReview.photoStats.pass} pass · {draft.aiReview.photoStats.review} with
                observations · {draft.aiReview.photoStats.retake} retake. Generated on device{' '}
                {formatDisplayDateTime(draft.aiReview.generatedAt)}.
              </Text>
            </View>
          </>
        )}
      </Page>

      {photoPages.map((group, pageIdx) => (
        <Page key={pageIdx} size="A4" style={styles.page}>
          <PageHeader />
          <PageFooter />
          <Text style={styles.sectionTitle}>
            Site Photos {photoPages.length > 1 ? `(${pageIdx + 1}/${photoPages.length})` : ''}
          </Text>
          <View style={styles.photoGrid}>
            {group.map((ph) => (
              <View key={ph.id} style={styles.photoCell}>
                <Image src={ph.dataUrl} style={styles.photoImg} />
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>
                  {ph.location} · {ph.category}
                </Text>
                <Text style={{ fontSize: 7, color: '#626873' }}>
                  {formatDisplayDateTime(ph.takenAt)} · {ph.gps}
                </Text>
                {ph.ai && <Text style={{ fontSize: 7, color: '#0057A8', marginTop: 1 }}>AI: {ph.ai}</Text>}
                {ph.pins.map((pin) => (
                  <Text key={pin.n} style={{ fontSize: 7.5, marginTop: 2 }}>
                    #{pin.n}: {pin.note}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </Page>
      ))}
    </Document>
  );
}

export async function generateSiteVisitPdfBlob(
  draft: SiteVisitDraft,
  context: SiteVisitContext,
  reportId: string,
  photoMaxDim = 1000
): Promise<Blob> {
  const pdfPhotos: PdfPhotoItem[] = [];
  for (const ph of draft.photos) {
    const blob =
      (ph.annotatedBlobKey ? await loadPhotoBlob(ph.annotatedBlobKey) : undefined) ||
      (await loadPhotoBlob(ph.blobKey));
    if (!blob) continue;
    const dataUrl = await downscaleForPdf(blob, photoMaxDim);
    const gps =
      ph.geo?.lat !== undefined && ph.geo?.lng !== undefined
        ? `${ph.geo.lat.toFixed(4)}, ${ph.geo.lng.toFixed(4)}`
        : 'GPS N/A';
    pdfPhotos.push({
      id: ph.id,
      category: PHOTO_CATEGORY_LABELS[ph.category] || ph.category,
      takenAt: ph.takenAt,
      gps,
      dataUrl,
      pins: ph.pins.map((p) => ({ n: p.n, note: p.note })),
      location: `Location ${draft.locations.findIndex((l) => l.id === ph.locationId) + 1}`,
      ai: ph.ai
        ? `${ph.ai.verdict} ${ph.ai.score}/100. ${ph.ai.summary}${ph.ai.rmNote ? ` RM: ${ph.ai.rmNote}` : ''}`
        : undefined,
    });
  }

  const doc = (
    <ReportDocument
      draft={draft}
      context={context}
      reportId={reportId}
      generatedAt={new Date().toISOString()}
      photos={pdfPhotos}
    />
  );

  return pdf(doc).toBlob();
}
