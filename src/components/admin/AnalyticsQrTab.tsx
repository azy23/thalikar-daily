import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Edit3,
  Eye,
  Loader2,
  MapPin,
  MousePointerClick,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { toMyanmarDigits } from '../../lib/formatters';
import { addDaysIso, getLocalTodayIso } from '../../lib/newspaperConstants';
import type {
  AdContract,
  Advertiser,
  AnalyticsDailyRow,
  Edition,
  QrLocation,
} from '../../types/database';
import { QrStandeeModal } from './QrStandeeModal';

type RangeDays = 7 | 30 | 90 | 0;

interface AnalyticsQrTabProps {
  contracts: AdContract[];
  advertisers: Advertiser[];
  refreshToken: number;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const MAX_ANALYTICS_ROWS = 5000;

export function AnalyticsQrTab({
  contracts,
  advertisers,
  refreshToken,
  onToast,
}: AnalyticsQrTabProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [locations, setLocations] = useState<QrLocation[]>([]);
  const [analyticsRows, setAnalyticsRows] = useState<AnalyticsDailyRow[]>([]);
  const [editionsMap, setEditionsMap] = useState<
    Map<string, Pick<Edition, 'id' | 'edition_date' | 'issue_no'>>
  >(() => new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hitRowLimit, setHitRowLimit] = useState(false);

  // Location modal
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<QrLocation | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingLoc, setSavingLoc] = useState(false);
  const [locErr, setLocErr] = useState<string | null>(null);

  // Standee modal
  const [standeeTarget, setStandeeTarget] = useState<{
    code: string | null;
    label: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const client = supabase;
    setLoading(true);
    setError(null);
    setHitRowLimit(false);

    try {
      const locPromise = client
        .from('qr_locations')
        .select('*')
        .order('created_at', { ascending: false });

      let anaQuery = client
        .from('analytics_daily')
        .select('*')
        .order('event_date', { ascending: false })
        .limit(MAX_ANALYTICS_ROWS);

      if (rangeDays > 0) {
        const startDate = addDaysIso(getLocalTodayIso(), -(rangeDays - 1));
        anaQuery = anaQuery.gte('event_date', startDate);
      }

      const [locRes, anaRes] = await Promise.all([locPromise, anaQuery]);
      if (locRes.error) throw new Error(locRes.error.message);
      if (anaRes.error) throw new Error(anaRes.error.message);

      const loadedRows = (anaRes.data as AnalyticsDailyRow[]) ?? [];
      setLocations((locRes.data as QrLocation[]) ?? []);
      setAnalyticsRows(loadedRows);
      setHitRowLimit(loadedRows.length >= MAX_ANALYTICS_ROWS);

      const editionIds = Array.from(
        new Set(loadedRows.map((r) => r.edition_id)),
      );
      const nextEdMap = new Map<
        string,
        Pick<Edition, 'id' | 'edition_date' | 'issue_no'>
      >();

      if (editionIds.length > 0) {
        const { data: edData, error: edErr } = await client
          .from('editions')
          .select('id, edition_date, issue_no')
          .in('id', editionIds);
        if (edErr) throw new Error(edErr.message);

        (
          (edData as Array<
            Pick<Edition, 'id' | 'edition_date' | 'issue_no'>
          >) ?? []
        ).forEach((ed) => {
          nextEdMap.set(ed.id, ed);
        });
      }
      setEditionsMap(nextEdMap);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'QR နှင့် Analytics အချက်အလက်များ ဖတ်၍မရပါ။',
      );
    } finally {
      setLoading(false);
    }
  }, [rangeDays]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshToken]);

  const locationLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    map.set('direct', 'တိုက်ရိုက်ဝင်ရောက် (Direct / General QR)');
    locations.forEach((loc) => map.set(loc.code, loc.label));
    return map;
  }, [locations]);

  const contractMap = useMemo(() => {
    const map = new Map<string, AdContract>();
    contracts.forEach((c) => map.set(c.id, c));
    return map;
  }, [contracts]);

  const advertiserMap = useMemo(() => {
    const map = new Map<string, Advertiser>();
    advertisers.forEach((a) => map.set(a.id, a));
    return map;
  }, [advertisers]);

  const totals = useMemo(() => {
    let scans = 0;
    let impressions = 0;
    let clicks = 0;
    analyticsRows.forEach((row) => {
      if (row.event_type === 'scan') scans += row.count;
      else if (row.event_type === 'impression') impressions += row.count;
      else if (row.event_type === 'click') clicks += row.count;
    });
    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    return { scans, impressions, clicks, ctr };
  }, [analyticsRows]);

  const byLocation = useMemo(() => {
    const map = new Map<
      string,
      { tag: string; label: string; scans: number; impressions: number; clicks: number }
    >();
    analyticsRows.forEach((row) => {
      const prev = map.get(row.source_tag) ?? {
        tag: row.source_tag,
        label: locationLabelMap.get(row.source_tag) ?? row.source_tag,
        scans: 0,
        impressions: 0,
        clicks: 0,
      };
      if (row.event_type === 'scan') prev.scans += row.count;
      else if (row.event_type === 'impression') prev.impressions += row.count;
      else if (row.event_type === 'click') prev.clicks += row.count;
      map.set(row.source_tag, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.scans - a.scans);
  }, [analyticsRows, locationLabelMap]);

  const byAd = useMemo(() => {
    const map = new Map<
      string,
      {
        contractId: string;
        title: string;
        advertiser: string;
        impressions: number;
        clicks: number;
      }
    >();
    analyticsRows.forEach((row) => {
      if (!row.ad_contract_id) return;
      const contract = contractMap.get(row.ad_contract_id);
      const adv = contract
        ? advertiserMap.get(contract.advertiser_id)
        : undefined;
      const prev = map.get(row.ad_contract_id) ?? {
        contractId: row.ad_contract_id,
        title: contract?.title ?? 'ကြော်ငြာစာချုပ်',
        advertiser: adv?.name ?? '—',
        impressions: 0,
        clicks: 0,
      };
      if (row.event_type === 'impression') prev.impressions += row.count;
      else if (row.event_type === 'click') prev.clicks += row.count;
      map.set(row.ad_contract_id, prev);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.clicks - a.clicks || b.impressions - a.impressions,
    );
  }, [analyticsRows, contractMap, advertiserMap]);

  const byEdition = useMemo(() => {
    const map = new Map<
      string,
      {
        editionId: string;
        issueNo: number;
        editionDate: string;
        scans: number;
        clicks: number;
      }
    >();
    analyticsRows.forEach((row) => {
      const ed = editionsMap.get(row.edition_id);
      const prev = map.get(row.edition_id) ?? {
        editionId: row.edition_id,
        issueNo: ed?.issue_no ?? 0,
        editionDate: ed?.edition_date ?? '—',
        scans: 0,
        clicks: 0,
      };
      if (row.event_type === 'scan') prev.scans += row.count;
      else if (row.event_type === 'click') prev.clicks += row.count;
      map.set(row.edition_id, prev);
    });
    return Array.from(map.values()).sort((a, b) =>
      b.editionDate.localeCompare(a.editionDate),
    );
  }, [analyticsRows, editionsMap]);

  const openCreateLoc = () => {
    setEditingLoc(null);
    setCodeInput('');
    setLabelInput('');
    setAddressInput('');
    setNoteInput('');
    setLocErr(null);
    setLocModalOpen(true);
  };

  const openEditLoc = (loc: QrLocation) => {
    setEditingLoc(loc);
    setCodeInput(loc.code);
    setLabelInput(loc.label);
    setAddressInput(loc.address ?? '');
    setNoteInput(loc.note ?? '');
    setLocErr(null);
    setLocModalOpen(true);
  };

  const handleSaveLoc = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanCode = codeInput.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(cleanCode)) {
      setLocErr(
        'QR ကုဒ်သည် အင်္ဂလိပ်စာလုံးသေး/ဂဏန်း/-/_ သာ ပါဝင်ပြီး ၂–၄၀ လုံး ရှိရပါမည် (ဥပမာ teashop_01)။',
      );
      return;
    }
    if (!labelInput.trim()) {
      setLocErr('ဆိုင် / နေရာ အမည် ဖြည့်သွင်းပေးပါ။');
      return;
    }

    setSavingLoc(true);
    setLocErr(null);

    try {
      const payload = {
        code: cleanCode,
        label: labelInput.trim(),
        address: addressInput.trim() || null,
        note: noteInput.trim() || null,
      };

      if (editingLoc) {
        const { error: err } = await supabase
          .from('qr_locations')
          .update(payload)
          .eq('id', editingLoc.id);
        if (err) throw new Error(err.message);
        onToast('ok', `"${payload.label}" QR နေရာကို ပြင်ဆင်ပြီးပါပြီ။`);
      } else {
        const { error: err } = await supabase
          .from('qr_locations')
          .insert({ ...payload, is_active: true });
        if (err) {
          if (err.code === '23505') {
            throw new Error(`"${cleanCode}" ကုဒ်သည် ရှိပြီးသား ဖြစ်ပါသည်။`);
          }
          throw new Error(err.message);
        }
        onToast('ok', `"${payload.label}" QR နေရာ အသစ်ထည့်ပြီးပါပြီ။`);
      }

      setLocModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      setLocErr(err instanceof Error ? err.message : 'သိမ်းဆည်း၍ မရပါ။');
    } finally {
      setSavingLoc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Date Range & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { val: 7, label: '၇ ရက်' },
              { val: 30, label: '၃၀ ရက်' },
              { val: 90, label: '၉၀ ရက်' },
              { val: 0, label: 'အားလုံး' },
            ] as Array<{ val: RangeDays; label: string }>
          ).map((r) => (
            <button
              key={r.val}
              type="button"
              onClick={() => setRangeDays(r.val)}
              className={`px-3 py-1.5 text-xs font-bold font-ui border ${
                rangeDays === r.val
                  ? 'bg-ink text-parchment-light border-ink'
                  : 'bg-parchment text-ink-muted border-rule hover:border-ink'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setStandeeTarget({
                code: null,
                label: 'ယေဘုယျ / အထွေထွေ ဖတ်ရှုရန်',
              })
            }
            className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
          >
            <QrCode className="w-3.5 h-3.5 text-crimson" />
            <span>General QR Standee</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadData()}
            className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
            aria-label="ပြန်စစ်"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {hitRowLimit && (
        <div className="p-3 border border-brass bg-brass-soft text-xs font-ui text-ink">
          မှတ်တမ်း {MAX_ANALYTICS_ROWS} ကြောင်း ပြည့်နေသဖြင့် ရက်အပိုင်းအခြားကို
          လျှော့ရွေးပြီး စစ်ဆေးပါ။
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="border border-rule bg-parchment/70 p-4">
          <p className="text-xs font-ui text-ink-muted flex items-center gap-1">
            <ScanLine className="w-3.5 h-3.5 text-crimson" />
            <span>QR Scan / ဖတ်ရှုမှု</span>
          </p>
          <p className="text-3xl font-bold text-ink mt-1">
            {toMyanmarDigits(totals.scans)}
          </p>
        </div>

        <div className="border border-rule bg-parchment/70 p-4">
          <p className="text-xs font-ui text-ink-muted flex items-center gap-1">
            <Eye className="w-3.5 h-3.5 text-crimson" />
            <span>ကြော်ငြာ မြင်တွေ့မှု</span>
          </p>
          <p className="text-3xl font-bold text-ink mt-1">
            {toMyanmarDigits(totals.impressions)}
          </p>
        </div>

        <div className="border border-rule bg-parchment/70 p-4">
          <p className="text-xs font-ui text-ink-muted flex items-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5 text-crimson" />
            <span>ကြော်ငြာ နှိပ်မှု (Click)</span>
          </p>
          <p className="text-3xl font-bold text-crimson mt-1">
            {toMyanmarDigits(totals.clicks)}
          </p>
        </div>

        <div className="border border-rule bg-parchment/70 p-4">
          <p className="text-xs font-ui text-ink-muted flex items-center gap-1">
            <BarChart3 className="w-3.5 h-3.5 text-crimson" />
            <span>Click-Through Rate (CTR)</span>
          </p>
          <p className="text-3xl font-bold text-ink mt-1">
            {totals.ctr.toFixed(1)}%
          </p>
        </div>
      </div>

      {loading && analyticsRows.length === 0 && locations.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm font-ui text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-crimson" />
          <span>အစီရင်ခံစာ တွက်ချက်နေပါသည်...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* By Advertiser / Ad Contract */}
          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-ink pb-1.5 border-b border-ink">
              ကြော်ငြာရှင်အလိုက် အစီရင်ခံစာ (Renewal Report)
            </h3>
            {byAd.length === 0 ? (
              <p className="text-xs font-ui text-ink-muted py-6 text-center border border-dashed border-rule">
                ကြော်ငြာ မြင်တွေ့မှု/နှိပ်မှု မှတ်တမ်း မရှိသေးပါ။
              </p>
            ) : (
              <div className="overflow-x-auto border border-rule">
                <table className="w-full text-left text-xs font-ui">
                  <thead className="bg-parchment border-b border-ink font-bold text-ink">
                    <tr>
                      <th className="p-2.5">ကြော်ငြာ / ဆိုင်</th>
                      <th className="p-2.5 text-right">မြင်</th>
                      <th className="p-2.5 text-right">နှိပ်</th>
                      <th className="p-2.5 text-right">CTR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-parchment-light">
                    {byAd.map((row) => {
                      const ctr =
                        row.impressions > 0
                          ? (row.clicks / row.impressions) * 100
                          : 0;
                      return (
                        <tr key={row.contractId}>
                          <td className="p-2.5">
                            <p className="font-bold text-ink">{row.title}</p>
                            <p className="text-[11px] text-ink-faint">
                              {row.advertiser}
                            </p>
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {toMyanmarDigits(row.impressions)}
                          </td>
                          <td className="p-2.5 text-right font-bold text-crimson whitespace-nowrap">
                            {toMyanmarDigits(row.clicks)}
                          </td>
                          <td className="p-2.5 text-right whitespace-nowrap">
                            {ctr.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* By QR Location */}
          <section className="space-y-2.5">
            <h3 className="text-base font-bold text-ink pb-1.5 border-b border-ink">
              ဆိုင် / နေရာ (`?loc=`) အလိုက် Scan ဝင်ရောက်မှု
            </h3>
            {byLocation.length === 0 ? (
              <p className="text-xs font-ui text-ink-muted py-6 text-center border border-dashed border-rule">
                Scan မှတ်တမ်း မရှိသေးပါ။
              </p>
            ) : (
              <div className="overflow-x-auto border border-rule">
                <table className="w-full text-left text-xs font-ui">
                  <thead className="bg-parchment border-b border-ink font-bold text-ink">
                    <tr>
                      <th className="p-2.5">နေရာ / ကုဒ်</th>
                      <th className="p-2.5 text-right">Scan</th>
                      <th className="p-2.5 text-right">မြင်</th>
                      <th className="p-2.5 text-right">နှိပ်</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule bg-parchment-light">
                    {byLocation.map((row) => (
                      <tr key={row.tag}>
                        <td className="p-2.5">
                          <p className="font-bold text-ink">{row.label}</p>
                          <p className="text-[11px] text-ink-faint">
                            ?loc={row.tag}
                          </p>
                        </td>
                        <td className="p-2.5 text-right font-bold whitespace-nowrap">
                          {toMyanmarDigits(row.scans)}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          {toMyanmarDigits(row.impressions)}
                        </td>
                        <td className="p-2.5 text-right font-bold text-crimson whitespace-nowrap">
                          {toMyanmarDigits(row.clicks)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* By Edition */}
      {byEdition.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-base font-bold text-ink pb-1.5 border-b border-ink">
            စာစောင်အမှတ်အလိုက် ဖတ်ရှုမှု
          </h3>
          <div className="overflow-x-auto border border-rule">
            <table className="w-full text-left text-xs font-ui">
              <thead className="bg-parchment border-b border-ink font-bold text-ink">
                <tr>
                  <th className="p-2.5">အမှတ်စဉ်</th>
                  <th className="p-2.5">ထုတ်ဝေရက်စွဲ</th>
                  <th className="p-2.5 text-right">Scan</th>
                  <th className="p-2.5 text-right">ကြော်ငြာ Click</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule bg-parchment-light">
                {byEdition.map((row) => (
                  <tr key={row.editionId}>
                    <td className="p-2.5 font-bold text-ink whitespace-nowrap">
                      အမှတ် ({toMyanmarDigits(row.issueNo)})
                    </td>
                    <td className="p-2.5 text-ink-muted whitespace-nowrap">
                      {row.editionDate}
                    </td>
                    <td className="p-2.5 text-right font-bold whitespace-nowrap">
                      {toMyanmarDigits(row.scans)}
                    </td>
                    <td className="p-2.5 text-right font-bold text-crimson whitespace-nowrap">
                      {toMyanmarDigits(row.clicks)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* QR Placement Locations CRUD */}
      <section className="pt-4 border-t-2 border-ink space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-crimson" />
              <span>QR ကပ်ထားမည့် ဆိုင် / နေရာများ</span>
            </h3>
            <p className="text-xs font-ui text-ink-muted mt-0.5">
              ဆိုင်တစ်ဆိုင်ချင်းစီအတွက် သီးသန့် `?loc=` QR Standee ထုတ်ပေးနိုင်ပါသည်။
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateLoc}
            className="vintage-btn-primary !py-1.5 !px-3 text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>QR နေရာ အသစ်ထည့်မည်</span>
          </button>
        </div>

        {locations.length === 0 ? (
          <div className="p-6 text-center border border-dashed border-rule bg-parchment/40 text-xs font-ui text-ink-muted">
            ဆိုင်အမည်အလိုက် QR ခွဲထုတ်လိုပါက 「+ QR နေရာ အသစ်ထည့်မည်」 ကို နှိပ်ပါ
            (ဥပမာ — `teashop_01`)။
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="p-3.5 border border-rule bg-parchment-light flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-ink">{loc.label}</h4>
                    <span className="vintage-badge shrink-0">
                      ?loc={loc.code}
                    </span>
                  </div>
                  {loc.address && (
                    <p className="text-xs font-ui text-ink-muted mt-1">
                      {loc.address}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-rule/60">
                  <button
                    type="button"
                    onClick={() =>
                      setStandeeTarget({ code: loc.code, label: loc.label })
                    }
                    className="vintage-btn-primary !py-1 !px-2.5 text-xs"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Standee ထုတ်မည်</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditLoc(loc)}
                    className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ပြင်မည်</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit QR Location Modal */}
      {locModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="paper-sheet w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
              <h2 className="text-xl font-bold text-ink">
                {editingLoc ? 'QR နေရာ ပြင်ဆင်ရန်' : 'QR နေရာ အသစ်ထည့်မည်'}
              </h2>
              <button
                type="button"
                disabled={savingLoc}
                onClick={() => setLocModalOpen(false)}
                className="p-1 text-ink-faint hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveLoc(e)}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  QR ကုဒ် (URL Slug) *
                </label>
                <input
                  type="text"
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="teashop_01"
                  className="vintage-input !py-2 text-sm"
                />
                <p className="text-[10px] font-ui text-ink-faint mt-1">
                  အင်္ဂလိပ်စာလုံးသေး၊ ဂဏန်း၊ `_` နှင့် `-` သာ သုံးပါ။
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  ဆိုင် / နေရာ အမည် *
                </label>
                <input
                  type="text"
                  required
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="ရွှေနဂါး လက်ဖက်ရည်ဆိုင်"
                  className="vintage-input !py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  လိပ်စာ
                </label>
                <input
                  type="text"
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  မှတ်ချက်
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                />
              </div>

              {locErr && (
                <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{locErr}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5 border-t border-rule">
                <button
                  type="button"
                  disabled={savingLoc}
                  onClick={() => setLocModalOpen(false)}
                  className="vintage-btn-secondary"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  disabled={savingLoc}
                  className="vintage-btn-primary"
                >
                  {savingLoc && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>သိမ်းဆည်းမည်</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QrStandeeModal
        open={standeeTarget !== null}
        locCode={standeeTarget?.code ?? null}
        locLabel={standeeTarget?.label ?? ''}
        onClose={() => setStandeeTarget(null)}
      />
    </div>
  );
}