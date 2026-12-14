import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LocateFixed, MapPin, Plus, Trash2 } from 'lucide-react';
import { svApi } from '../../lib/api';
import { captureCurrentGeo } from '../../lib/geo';
import { useVisitStore } from '../../store/visitStore';
import type { SiteVisitLocation } from '../../types/sv';
import { AppShell } from '../../app/AppShell';
import { Button } from '../../components/Button';
import { ChipSelect } from '../../components/ChipSelect';
import { Field, inputBaseClass } from '../../components/Field';
import { StickyBar } from '../../components/StickyBar';

/** Location purposes listed in the RM Portal BRD (3.9.1). */
const LOCATION_PURPOSES = ['Main operating office', 'Sales office', 'Warehouse', 'Factory'];
const MAX_LOCATIONS = 5;

export function LocationsList() {
  const navigate = useNavigate();
  const context = useVisitStore((s) => s.context);
  const draft = useVisitStore((s) => s.draft);
  const updateDetails = useVisitStore((s) => s.updateDetails);
  const upsertLocation = useVisitStore((s) => s.upsertLocation);
  const removeLocation = useVisitStore((s) => s.removeLocation);
  const [geoBusyId, setGeoBusyId] = useState<string | null>(null);

  if (!context || !draft) return null;

  const addLocation = () => {
    if (draft.locations.length >= MAX_LOCATIONS) return;
    const isFirst = draft.locations.length === 0;
    upsertLocation({
      id: `loc-${Date.now()}`,
      address: isFirst ? context.declared.operatingAddress : '',
      source: isFirst ? 'OPERATING' : 'NEW',
      types: isFirst ? ['Main operating office'] : [],
      ownership: 'OTHER',
      condition: 'GOOD',
      signage: true,
      licence: true,
      stock: 'ADEQUATE',
    });
  };

  const useCurrentLocation = async (loc: SiteVisitLocation) => {
    setGeoBusyId(loc.id);
    const geo = await captureCurrentGeo();
    try {
      const rev = await svApi.reverseGeocode(geo.lat ?? 3.1512, geo.lng ?? 101.5881);
      upsertLocation({ ...loc, address: rev.address, source: 'NEW', geo });
    } catch {
      upsertLocation({ ...loc, geo });
    } finally {
      setGeoBusyId(null);
    }
  };

  const nav = (
    <>
      <Button variant="outline" onClick={() => navigate('/sv')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>
      <Button fullWidth onClick={() => navigate('/sv/photos')}>
        Next: Site photos
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  );

  return (
    <AppShell stickyBar={<StickyBar>{nav}</StickyBar>}>
      <div className="space-y-5">
        <div>
          <h1 className="text-22 font-semibold text-ink">1. Business &amp; locations</h1>
          <p className="text-14 text-muted">
            Describe the customer&apos;s business and the premises visited.
          </p>
        </div>

        <section className="rounded-card border border-line bg-surface p-5">
          <Field
            id="nob"
            label="Nature of business"
            hint="What the business does, as observed on site"
            required
          >
            <textarea
              id="nob"
              rows={4}
              value={draft.details.natureOfBusiness}
              onChange={(e) => updateDetails({ natureOfBusiness: e.target.value })}
              placeholder="e.g. Provides engineering services and technical consultancy to clients in the Klang Valley..."
              className={inputBaseClass}
            />
          </Field>
        </section>

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-16 font-semibold text-ink">
            Site locations ({draft.locations.length})
          </h2>
          {draft.locations.length > 0 && draft.locations.length < MAX_LOCATIONS && (
            <Button size="sm" variant="outline" onClick={addLocation}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add location
            </Button>
          )}
        </div>

        {draft.locations.length === 0 ? (
          <div className="rounded-card border border-dashed border-line bg-surface p-8 text-center space-y-3">
            <MapPin className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
            <p className="text-14 text-muted">Start with the customer&apos;s main operating premises.</p>
            <Button onClick={addLocation}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Location 1
            </Button>
          </div>
        ) : (
          draft.locations.map((loc, idx) => (
            <section key={loc.id} className="rounded-card border border-line bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-16 font-semibold text-ink">Location {idx + 1}</h3>
                <button
                  type="button"
                  onClick={() => removeLocation(loc.id)}
                  aria-label={`Delete Location ${idx + 1}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-card text-muted hover:bg-bg hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-14 font-medium text-ink block">Address *</span>
                <textarea
                  aria-label={`Address for Location ${idx + 1}`}
                  rows={2}
                  value={loc.address}
                  onChange={(e) => upsertLocation({ ...loc, address: e.target.value, source: 'NEW' })}
                  className={inputBaseClass}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      upsertLocation({ ...loc, source: 'OPERATING', address: context.declared.operatingAddress })
                    }
                  >
                    Use declared address
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={geoBusyId === loc.id}
                    onClick={() => useCurrentLocation(loc)}
                  >
                    <LocateFixed className="h-4 w-4 text-primary" aria-hidden="true" />
                    Use my current location
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-14 font-medium text-ink block">Used as *</span>
                <ChipSelect
                  label={`Location ${idx + 1} type`}
                  options={LOCATION_PURPOSES}
                  selected={loc.types}
                  onChange={(types) => upsertLocation({ ...loc, types })}
                />
              </div>
            </section>
          ))
        )}

        <div className="hidden sm:flex justify-between gap-3">{nav}</div>
      </div>
    </AppShell>
  );
}
