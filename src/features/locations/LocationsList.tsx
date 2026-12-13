import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowRight, LocateFixed, MapPin, Plus, Trash2 } from 'lucide-react';
import { svApi } from '../../lib/api';
import { captureCurrentGeo, gpsDistance } from '../../lib/geo';
import { isTenancyExpiringBeforeTenure } from '../../lib/svRules';
import { useVisitStore } from '../../store/visitStore';
import type { SiteVisitLocation } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { ChipSelect } from '../../components/ChipSelect';
import { Field, inputBaseClass } from '../../components/Field';
import { SegmentedControl } from '../../components/SegmentedControl';
import { StickyBar } from '../../components/StickyBar';

const LOCATION_TYPES = [
  'Main operating office',
  'Sales office',
  'Warehouse',
  'Factory',
  'Retail outlet',
  'Other',
];

export function LocationsList() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const upsertLocation = useVisitStore((s) => s.upsertLocation);
  const removeLocation = useVisitStore((s) => s.removeLocation);
  const [geoBusyId, setGeoBusyId] = useState<string | null>(null);

  if (!context || !draft) return null;

  const addNewLocation = () => {
    if (draft.locations.length >= 5) return;
    const isFirst = draft.locations.length === 0;
    const next: SiteVisitLocation = {
      id: `loc-${Date.now()}`,
      address: isFirst ? context.declared.operatingAddress : '',
      source: isFirst ? 'OPERATING' : 'NEW',
      types: isFirst ? ['Main operating office'] : [],
      ownership: 'RENTED',
      condition: 'GOOD',
      signage: true,
      licence: true,
      stock: 'ADEQUATE',
    };
    upsertLocation(next);
  };

  const handleUseCurrentLocation = async (loc: SiteVisitLocation) => {
    setGeoBusyId(loc.id);
    const geo = await captureCurrentGeo();
    const lat = geo.lat ?? 3.1512;
    const lng = geo.lng ?? 101.5881;
    try {
      const rev = await svApi.reverseGeocode(lat, lng);
      upsertLocation({
        ...loc,
        address: rev.address,
        source: 'NEW',
        geo,
        distanceM: 0,
      });
    } catch {
      upsertLocation({ ...loc, geo });
    } finally {
      setGeoBusyId(null);
    }
  };

  const handleGpsCheckIn = async (loc: SiteVisitLocation) => {
    setGeoBusyId(loc.id);
    const geo = await captureCurrentGeo();
    const currentLat = geo.lat ?? 3.1512;
    const currentLng = geo.lng ?? 101.5881;
    try {
      const fwd = await svApi.forwardGeocode(loc.address || context.declared.operatingAddress);
      const dist = gpsDistance({ lat: currentLat, lng: currentLng }, fwd);
      upsertLocation({ ...loc, geo, distanceM: dist });
    } catch {
      upsertLocation({ ...loc, geo, distanceM: 0 });
    } finally {
      setGeoBusyId(null);
    }
  };

  return (
    <AppShell
      stickyBar={
        <StickyBar>
          <Button variant="outline" onClick={() => navigate('/sv/details')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </Button>
          <Button fullWidth onClick={() => navigate('/sv/photos')}>
            Next: Photos
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </StickyBar>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-22 font-semibold text-ink">2. Locations inspected</h1>
            <p className="text-14 text-muted">
              Add at least 1 and up to 5 business premises visited.
            </p>
          </div>
          {draft.locations.length < 5 && (
            <Button size="sm" onClick={addNewLocation}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add location
            </Button>
          )}
        </div>

        {draft.locations.length === 0 ? (
          <div className="rounded-card border border-dashed border-line bg-surface p-8 text-center space-y-3">
            <MapPin className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
            <p className="text-16 font-semibold text-ink">No location added yet</p>
            <p className="text-14 text-muted">
              Start with the customer&apos;s main operating premise or add a warehouse/factory.
            </p>
            <Button onClick={addNewLocation}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Location 1
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {draft.locations.map((loc, idx) => {
              const earlyExpiry =
                loc.ownership === 'RENTED' &&
                isTenancyExpiringBeforeTenure(
                  loc.tenancyExpiry,
                  draft.details.date,
                  context.aip.tenureMonths
                );

              return (
                <section
                  key={loc.id}
                  className="rounded-card border border-line bg-surface p-5 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-line pb-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-16 font-semibold text-ink">Location {idx + 1}</h2>
                      {loc.distanceM !== undefined && (
                        <Badge tone={loc.distanceM > 500 ? 'warning' : 'success'}>
                          GPS: {loc.distanceM} m
                        </Badge>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLocation(loc.id)}
                      aria-label={`Delete Location ${idx + 1}`}
                      className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-card text-muted hover:bg-bg hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Address source */}
                  <div className="space-y-2">
                    <span className="text-14 font-medium text-ink block">Premise address *</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant={loc.source === 'OPERATING' ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() =>
                          upsertLocation({
                            ...loc,
                            source: 'OPERATING',
                            address: context.declared.operatingAddress,
                          })
                        }
                      >
                        Use operating address
                      </Button>
                      <Button
                        variant={loc.source === 'REGISTERED' ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() =>
                          upsertLocation({
                            ...loc,
                            source: 'REGISTERED',
                            address: context.declared.registeredAddress,
                          })
                        }
                      >
                        Use registered address
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={geoBusyId === loc.id}
                        onClick={() => handleUseCurrentLocation(loc)}
                      >
                        <LocateFixed className="h-4 w-4 text-primary" aria-hidden="true" />
                        Use my current location
                      </Button>
                    </div>
                    <textarea
                      aria-label={`Address for Location ${idx + 1}`}
                      rows={2}
                      value={loc.address}
                      onChange={(e) =>
                        upsertLocation({ ...loc, address: e.target.value, source: 'NEW' })
                      }
                      className={inputBaseClass}
                    />
                  </div>

                  {/* Location Type */}
                  <div className="space-y-2">
                    <span className="text-14 font-medium text-ink block">
                      Location type / purpose *
                    </span>
                    <ChipSelect
                      label={`Location ${idx + 1} type`}
                      options={LOCATION_TYPES}
                      selected={loc.types}
                      onChange={(types) => upsertLocation({ ...loc, types })}
                    />
                  </div>

                  {/* Ownership */}
                  <div className="space-y-3">
                    <span className="text-14 font-medium text-ink block">Premise ownership *</span>
                    <SegmentedControl
                      label={`Location ${idx + 1} ownership`}
                      value={loc.ownership}
                      options={[
                        { value: 'OWNED', label: 'Owned' },
                        { value: 'RENTED', label: 'Rented' },
                        { value: 'FAMILY', label: 'Family' },
                        { value: 'OTHER', label: 'Other' },
                      ]}
                      onChange={(ownership) => upsertLocation({ ...loc, ownership })}
                    />
                  </div>

                  {loc.ownership === 'RENTED' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-bg p-3.5">
                      <Field id={`landlord-${loc.id}`} label="Landlord name" required>
                        <input
                          id={`landlord-${loc.id}`}
                          type="text"
                          value={loc.landlord || ''}
                          onChange={(e) => upsertLocation({ ...loc, landlord: e.target.value })}
                          placeholder="e.g. Damansara Industrial Holdings Sdn Bhd"
                          className={inputBaseClass}
                        />
                      </Field>
                      <Field id={`expiry-${loc.id}`} label="Tenancy expiry date" required>
                        <input
                          id={`expiry-${loc.id}`}
                          type="date"
                          value={loc.tenancyExpiry || ''}
                          onChange={(e) =>
                            upsertLocation({ ...loc, tenancyExpiry: e.target.value })
                          }
                          className={inputBaseClass}
                        />
                      </Field>
                      {earlyExpiry && (
                        <div className="sm:col-span-2 flex items-start gap-2 text-12 text-warning font-medium">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Tenancy expires before the {context.aip.tenureMonths}-month financing tenure ends. Note renewal terms.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Condition, Stock, Signage, Licence */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="text-14 font-medium text-ink block">Premise condition</span>
                      <SegmentedControl
                        label={`Location ${idx + 1} condition`}
                        value={loc.condition}
                        options={[
                          { value: 'GOOD', label: 'Good' },
                          { value: 'FAIR', label: 'Fair' },
                          { value: 'POOR', label: 'Poor' },
                        ]}
                        onChange={(condition) => upsertLocation({ ...loc, condition })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-14 font-medium text-ink block">Stock level</span>
                      <SegmentedControl
                        label={`Location ${idx + 1} stock`}
                        value={loc.stock}
                        options={[
                          { value: 'HIGH', label: 'High' },
                          { value: 'ADEQUATE', label: 'Adequate' },
                          { value: 'LOW', label: 'Low' },
                          { value: 'NONE', label: 'None' },
                        ]}
                        onChange={(stock) => upsertLocation({ ...loc, stock })}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-6 pt-1">
                    <label className="inline-flex min-h-[48px] items-center gap-2.5 text-14 font-medium text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loc.signage}
                        onChange={(e) => upsertLocation({ ...loc, signage: e.target.checked })}
                        className="h-5 w-5 rounded border-line text-primary"
                      />
                      <span>Company signage visible</span>
                    </label>
                    <label className="inline-flex min-h-[48px] items-center gap-2.5 text-14 font-medium text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loc.licence}
                        onChange={(e) => upsertLocation({ ...loc, licence: e.target.checked })}
                        className="h-5 w-5 rounded border-line text-primary"
                      />
                      <span>Business licence displayed</span>
                    </label>
                  </div>

                  {/* GPS Check-in */}
                  <div className="border-t border-line pt-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-14 font-medium text-ink">
                        GPS verification for Location {idx + 1}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={geoBusyId === loc.id}
                        onClick={() => handleGpsCheckIn(loc)}
                      >
                        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                        {loc.geo ? 'Re-check GPS' : 'GPS check-in'}
                      </Button>
                    </div>
                    {loc.distanceM !== undefined && loc.distanceM > 500 && (
                      <Field
                        id={`dist-reason-${loc.id}`}
                        label={`GPS is ${loc.distanceM} m from declared address (> 500 m). Reason required`}
                        required
                      >
                        <input
                          id={`dist-reason-${loc.id}`}
                          type="text"
                          value={loc.distanceReason || ''}
                          onChange={(e) =>
                            upsertLocation({ ...loc, distanceReason: e.target.value })
                          }
                          placeholder="e.g. New warehouse wing across the industrial estate"
                          className={inputBaseClass}
                        />
                      </Field>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        <div className="hidden sm:flex justify-between">
          <Button variant="outline" onClick={() => navigate('/sv/details')}>
            Back
          </Button>
          <Button onClick={() => navigate('/sv/photos')}>
            Next: Photos &amp; annotation <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
