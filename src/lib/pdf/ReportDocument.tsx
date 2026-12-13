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
import { formatDisplayDate, formatDisplayDateTime, formatDuration, formatRM } from '../format';
import { downscaleForPdf } from '../image';
import {
  FLQ_ITEMS,
  PHOTO_CATEGORY_LABELS,
  flqResult,
  suggestedRisk,
} from '../svRules';
import { loadPhotoBlob } from '../../store/blobStore';

export interface PdfPhotoItem {
  id: string;
  category: string;
  takenAt: string;
  gps: string;
  dataUrl: string;
  pins: { n: number; note: string }[];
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
    color: '#C2185B',
    borderBottomWidth: 1,
    borderBottomColor: '#FBE9F0',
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
  return { backgroundColor: '#FBE9F0', color: '#C2185B' };
}

interface ReportDocumentProps {
  draft: SiteVisitDraft;
  context: SiteVisitContext;
  reportId: string;
  generatedAt: string;
  photos: PdfPhotoItem[];
}

export function ReportDocument({
  draft,
  context,
  reportId,
  generatedAt,
  photos,
}: ReportDocumentProps) {
  const flq = flqResult(draft.flq);
  const sugRisk = suggestedRisk(draft);
  const duration = formatDuration(draft.startedAt, draft.checkOut?.at);

  const photoPages: PdfPhotoItem[][] = [];
  for (let i = 0; i < photos.length; i += 6) {
    photoPages.push(photos.slice(i, i + 6));
  }

  const PageHeader = () => (
    <View style={styles.header} fixed>
      <View style={styles.logoBox}>
        <Text>BANK LOGO</Text>
      </View>
      <Text style={{ fontWeight: 'bold', fontSize: 10 }}>Site Visit Report</Text>
      <Text
        style={{ fontSize: 8, color: '#626873' }}
        render={({ pageNumber, totalPages }) =>
          `${context.appRef} · Page ${pageNumber}/${totalPages}`
        }
      />
    </View>
  );

  const PageFooter = () => (
    <View style={styles.footer} fixed>
      <Text>Confidential · Bank Internal</Text>
      <Text>
        Generated {formatDisplayDateTime(generatedAt)} · {reportId}
      </Text>
    </View>
  );

  return (
    <Document>
      {/* Page 1: Cover, Visit Details & Locations */}
      <Page size="A4" style={styles.page}>
        <PageHeader />
        <PageFooter />

        <Text style={styles.title}>{context.companyName}</Text>
        <Text style={{ color: '#626873', marginBottom: 6 }}>
          BRN: {context.brn} · Ref: {context.appRef} · {context.customerType}
        </Text>

        <View style={styles.badgeRow}>
          <Text style={[styles.badge, badgeColors('INFO')]}>
            Decision: {draft.recommendation.decision.replace(/_/g, ' ')}
          </Text>
          <Text style={[styles.badge, badgeColors(draft.recommendation.risk)]}>
            Site Risk: {draft.recommendation.risk} (Suggested: {sugRisk.risk})
          </Text>
          <Text style={[styles.badge, badgeColors(flq.status)]}>
            FLQ: {flq.status}
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Facility &amp; AIP Terms</Text>
              <Text style={styles.val}>
                {context.product} ({context.concept}) · {formatRM(context.aip.amount)} /{' '}
                {context.aip.tenureMonths} months @ {context.aip.ratePct}% p.a.
              </Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Visit Date &amp; Duration</Text>
              <Text style={styles.val}>
                {formatDisplayDate(draft.details.date)} {draft.details.time} ({duration}) ·{' '}
                {draft.details.type}
              </Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Bank Attendees</Text>
              <Text style={styles.val}>
                {draft.details.attendees.map((a) => `${a.name} (${a.id})`).join(', ') || '-'}
              </Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Customer Representatives Met</Text>
              <Text style={styles.val}>
                {draft.details.customerReps
                  .map((r) => `${r.name} — ${r.designation}`)
                  .join(', ') || '-'}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>1. Visit Details &amp; Nature of Business</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Nature of business observed</Text>
          <Text style={[styles.val, { marginBottom: 6 }]}>
            {draft.details.natureOfBusiness || '-'}
          </Text>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Operating as declared?</Text>
              <Text style={styles.val}>{draft.details.operatingAsDeclared}</Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Employees observed vs declared</Text>
              <Text style={styles.val}>
                {draft.details.employeesObserved ?? 0} observed / {context.declared.employees} declared
              </Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Operating hours</Text>
              <Text style={styles.val}>
                {draft.details.hours || '-'} hrs/day · {draft.details.daysPerWeek || '-'} days/wk
              </Text>
            </View>
          </View>
          {draft.details.explanation ? (
            <Text style={{ color: '#A35D00', marginTop: 4 }}>
              Variance explanation: {draft.details.explanation}
            </Text>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>2. Locations Inspected</Text>
        <View style={styles.card}>
          <View style={styles.tableHeader}>
            <Text style={{ width: '34%' }}>Address</Text>
            <Text style={{ width: '20%' }}>Type / Ownership</Text>
            <Text style={{ width: '22%' }}>Condition / Stock</Text>
            <Text style={{ width: '24%' }}>GPS Check</Text>
          </View>
          {draft.locations.map((loc, idx) => (
            <View key={loc.id} style={styles.tableRow}>
              <Text style={{ width: '34%' }}>
                Loc {idx + 1}: {loc.address}
              </Text>
              <Text style={{ width: '20%' }}>
                {loc.types.join(', ')} ({loc.ownership})
              </Text>
              <Text style={{ width: '22%' }}>
                {loc.condition} · Stock: {loc.stock} · Sign: {loc.signage ? 'Y' : 'N'}
              </Text>
              <Text style={{ width: '24%' }}>
                {loc.distanceM !== undefined ? `${loc.distanceM} m from declared` : 'Captured'}
                {loc.distanceReason ? ` (${loc.distanceReason})` : ''}
              </Text>
            </View>
          ))}
        </View>
      </Page>

      {/* Page 2: FLQ, Queries, Covenants, Observations & Sign-off */}
      <Page size="A4" style={styles.page}>
        <PageHeader />
        <PageFooter />

        <Text style={styles.sectionTitle}>3. Forced Labour Questionnaire (FLQ — {flq.status})</Text>
        <Text style={{ marginBottom: 6 }}>
          Workers: {draft.flq.totalWorkers} total, {draft.flq.foreignWorkers} foreign
          {draft.flq.countries.length > 0 ? ` (${draft.flq.countries.join(', ')})` : ''}
          {draft.flq.recruitmentThroughAgent ? ` · Agent: ${draft.flq.agent}` : ''}
        </Text>
        <View style={styles.card}>
          <View style={styles.tableHeader}>
            <Text style={{ width: '58%' }}>ILO Indicator</Text>
            <Text style={{ width: '14%' }}>Answer</Text>
            <Text style={{ width: '28%' }}>Notes</Text>
          </View>
          {FLQ_ITEMS.map((item) => {
            const ans = draft.flq.answers[item.id];
            return (
              <View key={item.id} style={styles.tableRow}>
                <Text style={{ width: '58%' }}>
                  {item.num}. {item.label}
                </Text>
                <Text style={{ width: '14%', fontWeight: 'bold' }}>{ans?.value || '-'}</Text>
                <Text style={{ width: '28%' }}>{ans?.note || '-'}</Text>
              </View>
            );
          })}
        </View>
        {draft.flq.escalation ? (
          <Text style={{ color: '#B42318', marginBottom: 6 }}>
            Escalation Note: {draft.flq.escalation} (Notify Compliance:{' '}
            {draft.flq.notifyCompliance ? 'Yes' : 'No'})
          </Text>
        ) : null}

        <Text style={styles.sectionTitle}>4. Bank Statement Queries &amp; Covenants</Text>
        <View style={styles.card}>
          {context.perfios.queries.map((q) => {
            const resp = draft.queries.find((r) => r.id === q.id);
            return (
              <View key={q.id} style={styles.tableRow}>
                <Text style={{ width: '40%' }}>
                  {q.description} ({formatRM(q.amount)}) — {q.flagReason}
                </Text>
                <Text style={{ width: '38%' }}>Explanation: {resp?.explanation || '-'}</Text>
                <Text style={{ width: '22%', fontWeight: 'bold' }}>{resp?.assessment || '-'}</Text>
              </View>
            );
          })}
          {(context.covenants || []).map((cov) => {
            const resp = draft.covenants.find((c) => c.id === cov.id);
            return (
              <View key={cov.id} style={styles.tableRow}>
                <Text style={{ width: '52%' }}>Covenant: {cov.text}</Text>
                <Text style={{ width: '20%', fontWeight: 'bold' }}>{resp?.status || '-'}</Text>
                <Text style={{ width: '28%' }}>{resp?.remarks || '-'}</Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>5. Observations, Recommendation &amp; Sign-off</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Additional Observations</Text>
          <Text style={[styles.val, { marginBottom: 6 }]}>{draft.observations || '-'}</Text>
          <Text style={styles.label}>RM Recommendation Summary</Text>
          <Text style={[styles.val, { marginBottom: 6 }]}>{draft.recommendation.summary}</Text>
          {draft.recommendation.conditions.length > 0 && (
            <Text style={styles.val}>
              Conditions: {draft.recommendation.conditions.join('; ')}
            </Text>
          )}
          {draft.recommendation.riskOverrideReason ? (
            <Text style={{ color: '#A35D00', marginTop: 4 }}>
              Risk Override Reason: {draft.recommendation.riskOverrideReason}
            </Text>
          ) : null}
        </View>

        <View style={[styles.card, styles.row]}>
          <View style={styles.col}>
            <Text style={styles.label}>RM Signature ({context.rm.name})</Text>
            {draft.signatures.rm ? (
              <Image src={draft.signatures.rm} style={styles.sigImg} />
            ) : (
              <Text style={styles.val}>Not signed</Text>
            )}
            <Text style={{ fontSize: 7.5, color: '#626873', marginTop: 4 }}>
              Check-in: {draft.checkIn ? formatDisplayDateTime(draft.checkIn.at) : '-'} |
              Check-out: {draft.checkOut ? formatDisplayDateTime(draft.checkOut.at) : '-'}
            </Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Customer Acknowledgement</Text>
            {draft.signatures.customer?.image ? (
              <>
                <Image src={draft.signatures.customer.image} style={styles.sigImg} />
                <Text style={{ fontSize: 7.5, marginTop: 4 }}>
                  Signed by: {draft.signatures.customer.name}
                </Text>
              </>
            ) : (
              <Text style={styles.val}>Not requested / optional</Text>
            )}
          </View>
        </View>
      </Page>

      {/* Photo Annex Pages (2x3 grid per page) */}
      {photoPages.map((group, pageIdx) => (
        <Page key={pageIdx} size="A4" style={styles.page}>
          <PageHeader />
          <PageFooter />
          <Text style={styles.sectionTitle}>
            Photo Annex {photoPages.length > 1 ? `(${pageIdx + 1}/${photoPages.length})` : ''}
          </Text>
          <View style={styles.photoGrid}>
            {group.map((ph) => (
              <View key={ph.id} style={styles.photoCell}>
                <Image src={ph.dataUrl} style={styles.photoImg} />
                <Text style={{ fontWeight: 'bold', fontSize: 8 }}>{ph.category}</Text>
                <Text style={{ fontSize: 7, color: '#626873' }}>
                  {formatDisplayDateTime(ph.takenAt)} · {ph.gps}
                </Text>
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
  reportId: string
): Promise<Blob> {
  const pdfPhotos: PdfPhotoItem[] = [];
  for (const ph of draft.photos) {
    const blob =
      (ph.annotatedBlobKey ? await loadPhotoBlob(ph.annotatedBlobKey) : undefined) ||
      (await loadPhotoBlob(ph.blobKey));
    if (!blob) continue;
    const dataUrl = await downscaleForPdf(blob, 1000);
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
