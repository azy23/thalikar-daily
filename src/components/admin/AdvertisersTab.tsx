import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatMmk, toMyanmarDigits } from '../../lib/formatters';
import type { AdContract, Advertiser } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface AdvertisersTabProps {
  advertisers: Advertiser[];
  contracts: AdContract[];
  onRefresh: () => Promise<void>;
  onCreateContractFor: (advertiserId: string) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function AdvertisersTab({
  advertisers,
  contracts,
  onRefresh,
  onCreateContractFor,
  onToast,
}: AdvertisersTabProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Advertiser | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Advertiser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const statsMap = useMemo(() => {
    const map = new Map<
      string,
      { count: number; totalAgreed: number; totalPaid: number }
    >();
    contracts.forEach((c) => {
      const prev = map.get(c.advertiser_id) ?? {
        count: 0,
        totalAgreed: 0,
        totalPaid: 0,
      };
      map.set(c.advertiser_id, {
        count: prev.count + 1,
        totalAgreed: prev.totalAgreed + Number(c.agreed_total),
        totalPaid: prev.totalPaid + Number(c.paid_total),
      });
    });
    return map;
  }, [contracts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return advertisers;
    return advertisers.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.phone ?? '').toLowerCase().includes(q) ||
        (a.business_type ?? '').toLowerCase().includes(q),
    );
  }, [advertisers, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setBusinessType('');
    setAddress('');
    setNote('');
    setFormErr(null);
    setModalOpen(true);
  };

  const openEdit = (adv: Advertiser) => {
    setEditing(adv);
    setName(adv.name);
    setPhone(adv.phone ?? '');
    setBusinessType(adv.business_type ?? '');
    setAddress(adv.address ?? '');
    setNote(adv.note ?? '');
    setFormErr(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;
    if (!name.trim()) {
      setFormErr('လုပ်ငန်း သို့မဟုတ် ကြော်ငြာအပ်သူ အမည် ဖြည့်ပါ။');
      return;
    }

    setSaving(true);
    setFormErr(null);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || null,
        business_type: businessType.trim() || null,
        address: address.trim() || null,
        note: note.trim() || null,
      };

      if (editing) {
        const { error } = await supabase
          .from('advertisers')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        onToast('ok', `"${payload.name}" အချက်အလက်ကို ပြင်ဆင်ပြီးပါပြီ။`);
      } else {
        const { error } = await supabase.from('advertisers').insert(payload);
        if (error) throw new Error(error.message);
        onToast('ok', `"${payload.name}" ကို ထည့်သွင်းပြီးပါပြီ။`);
      }

      setModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      setFormErr(
        err instanceof Error ? err.message : 'သိမ်းဆည်း၍ မရပါ။',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!supabase || !deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('advertisers')
        .delete()
        .eq('id', deleteTarget.id);
      if (error) {
        if (error.code === '23503') {
          throw new Error(
            'ဤကြော်ငြာအပ်သူတွင် စာချုပ်မှတ်တမ်း ရှိနေသဖြင့် ဖျက်၍မရပါ။',
          );
        }
        throw new Error(error.message);
      }
      onToast('ok', `"${deleteTarget.name}" ကို ဖျက်ပြီးပါပြီ။`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: unknown) {
      onToast('err', err instanceof Error ? err.message : 'ဖျက်၍ မရပါ။');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ဆိုင်အမည်၊ ဖုန်းနံပါတ်၊ လုပ်ငန်းအမျိုးအစား..."
            className="vintage-input pl-9 !py-2 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="vintage-btn-primary !py-2 text-xs"
        >
          <Plus className="w-4 h-4" />
          <span>ကြော်ငြာအပ်သူ အသစ်ထည့်မည်</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-rule bg-parchment/40">
          <Building2 className="w-9 h-9 mx-auto text-ink-faint mb-2" />
          <p className="text-sm font-bold text-ink">ကြော်ငြာအပ်သူ မရှိသေးပါ</p>
          <p className="text-xs font-ui text-ink-muted mt-1">
            အပေါ်က 「+ ကြော်ငြာအပ်သူ အသစ်ထည့်မည်」 ခလုတ်ကို နှိပ်ပြီး စတင်ပါ။
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((adv) => {
            const st = statsMap.get(adv.id) ?? {
              count: 0,
              totalAgreed: 0,
              totalPaid: 0,
            };
            const due = Math.max(st.totalAgreed - st.totalPaid, 0);

            return (
              <div
                key={adv.id}
                className="border border-rule bg-parchment-light p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-ink truncate">
                        {adv.name}
                      </h3>
                      <p className="text-xs font-ui text-ink-muted mt-0.5">
                        {adv.business_type || 'လုပ်ငန်းအမျိုးအစား မသတ်မှတ်'}{' '}
                        {adv.phone ? `• ${adv.phone}` : ''}
                      </p>
                    </div>
                    <span className="vintage-badge shrink-0">
                      စာချုပ် {toMyanmarDigits(st.count)}
                    </span>
                  </div>

                  {adv.address && (
                    <p className="text-xs font-ui text-ink-faint mt-1.5">
                      {adv.address}
                    </p>
                  )}

                  <div className="mt-3 pt-2.5 border-t border-rule/70 flex flex-wrap gap-x-4 gap-y-1 text-xs font-ui">
                    <span>
                      စုစုပေါင်း: <strong>{formatMmk(st.totalAgreed)}</strong>
                    </span>
                    <span>
                      ရပြီး: <strong>{formatMmk(st.totalPaid)}</strong>
                    </span>
                    {due > 0 && (
                      <span className="text-crimson font-bold">
                        ကျန်: {formatMmk(due)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rule/60">
                  <button
                    type="button"
                    onClick={() => onCreateContractFor(adv.id)}
                    className="vintage-btn-primary !py-1.5 !px-3 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>စာချုပ်ဖွင့်မည်</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(adv)}
                    className="vintage-btn-secondary !py-1.5 !px-2.5 text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ပြင်မည်</span>
                  </button>
                  <button
                    type="button"
                    disabled={st.count > 0}
                    onClick={() => setDeleteTarget(adv)}
                    title={
                      st.count > 0
                        ? 'စာချုပ်ရှိနေသဖြင့် ဖျက်၍မရပါ'
                        : 'ဖျက်မည်'
                    }
                    className="p-1.5 border border-rule bg-parchment text-crimson hover:bg-crimson-soft disabled:opacity-35 disabled:cursor-not-allowed ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Advertiser Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="paper-sheet w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
              <h2 className="text-xl font-bold text-ink">
                {editing ? 'ကြော်ငြာအပ်သူ ပြင်ဆင်ရန်' : 'ကြော်ငြာအပ်သူ အသစ်ထည့်မည်'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-1 text-ink-faint hover:text-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  အမည် / ဆိုင်အမည် *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ဥပမာ — ဦးမောင်မောင် (ရွှေနဂါးလက်ဖက်ရည်)"
                  className="vintage-input !py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold font-ui text-ink mb-1">
                    ဖုန်းနံပါတ်
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09..."
                    className="vintage-input !py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold font-ui text-ink mb-1">
                    လုပ်ငန်းအမျိုးအစား
                  </label>
                  <input
                    type="text"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    placeholder="လက်ဖက်ရည်ဆိုင်၊ ဆေးခန်း..."
                    className="vintage-input !py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  လိပ်စာ
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  မှတ်ချက်
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="vintage-input !py-2 text-sm"
                />
              </div>

              {formErr && (
                <div className="p-2.5 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formErr}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5 border-t border-rule">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="vintage-btn-secondary"
                >
                  မလုပ်တော့ပါ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="vintage-btn-primary"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>သိမ်းဆည်းမည်</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="ကြော်ငြာအပ်သူကို ဖျက်မည်လား?"
        description={`"${deleteTarget?.name ?? ''}" ကို စာရင်းမှ ဖယ်ရှားပါမည်။`}
        confirmLabel="ဖျက်မည်"
        variant="danger"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}