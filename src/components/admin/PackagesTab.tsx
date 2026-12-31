import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Edit3,
  Loader2,
  Package,
  Plus,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { SLOT_LABELS, formatMmk } from '../../lib/formatters';
import { SLOT_OPTIONS } from '../../lib/adminConstants';
import type { AdPackage, SlotType } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface PackagesTabProps {
  packages: AdPackage[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function PackagesTab({
  packages,
  onRefresh,
  onToast,
}: PackagesTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdPackage | null>(null);
  const [slotType, setSlotType] = useState<SlotType>('inline_box');
  const [label, setLabel] = useState('');
  const [rate, setRate] = useState('10000');
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdPackage | null>(null);
  const [toggling, setToggling] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setSlotType('inline_box');
    setLabel('');
    setRate('10000');
    setFormErr(null);
    setModalOpen(true);
  };

  const openEdit = (pkg: AdPackage) => {
    setEditing(pkg);
    setSlotType(pkg.slot_type);
    setLabel(pkg.label);
    setRate(String(pkg.rate_per_issue));
    setFormErr(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;
    const parsedRate = Number(rate);
    if (!label.trim()) {
      setFormErr('Package အမည် ဖြည့်ပါ။');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setFormErr('တစ်စောင်နှုန်းထား မမှန်ကန်ပါ။');
      return;
    }

    setSaving(true);
    setFormErr(null);
    try {
      if (editing) {
        const { error } = await supabase
          .from('ad_packages')
          .update({
            slot_type: slotType,
            label: label.trim(),
            rate_per_issue: parsedRate,
          })
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        onToast('ok', `"${label.trim()}" နှုန်းထားကို ပြင်ဆင်ပြီးပါပြီ။`);
      } else {
        const { error } = await supabase.from('ad_packages').insert({
          slot_type: slotType,
          label: label.trim(),
          rate_per_issue: parsedRate,
          is_active: true,
        });
        if (error) throw new Error(error.message);
        onToast('ok', `"${label.trim()}" Package အသစ်ထည့်ပြီးပါပြီ။`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      setFormErr(err instanceof Error ? err.message : 'သိမ်းဆည်း၍ မရပါ။');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!supabase || !toggleTarget) return;
    setToggling(true);
    try {
      const nextActive = !toggleTarget.is_active;
      const { error } = await supabase
        .from('ad_packages')
        .update({ is_active: nextActive })
        .eq('id', toggleTarget.id);
      if (error) throw new Error(error.message);
      onToast(
        'ok',
        `"${toggleTarget.label}" ကို ${nextActive ? 'ပြန်ဖွင့်' : 'ပိတ်ထား'}ပြီးပါပြီ။`,
      );
      setToggleTarget(null);
      await onRefresh();
    } catch (err: unknown) {
      onToast('err', err instanceof Error ? err.message : 'ပြောင်းလဲ၍ မရပါ။');
      setToggleTarget(null);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-ui text-ink-muted">
          စာချုပ်အသစ် ဖွင့်ချိန်နှင့် +၄/+၅ စောင် သက်တမ်းတိုးချိန်တွင် ဤနှုန်းထားများကို
          အလိုအလျောက် တွက်ချက်ပေးပါမည်။
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="vintage-btn-primary !py-2 text-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Package အသစ်ထည့်မည်</span>
        </button>
      </div>

      {packages.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-rule bg-parchment/40">
          <Package className="w-9 h-9 mx-auto text-ink-faint mb-2" />
          <p className="text-sm font-bold text-ink">Package များ မရှိသေးပါ</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-rule">
          <table className="w-full text-left text-xs font-ui">
            <thead className="bg-parchment border-b border-ink text-ink font-bold">
              <tr>
                <th className="p-3">နေရာအမျိုးအစား</th>
                <th className="p-3">Package အမည်</th>
                <th className="p-3">တစ်စောင်နှုန်းထား</th>
                <th className="p-3">အခြေအနေ</th>
                <th className="p-3 text-right">လုပ်ဆောင်ချက်</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule bg-parchment-light">
              {packages.map((pkg) => (
                <tr key={pkg.id} className={!pkg.is_active ? 'opacity-60' : ''}>
                  <td className="p-3 whitespace-nowrap">
                    <span className="vintage-badge">
                      {SLOT_LABELS[pkg.slot_type]}
                    </span>
                  </td>
                  <td className="p-3 font-bold text-ink">{pkg.label}</td>
                  <td className="p-3 font-bold text-crimson whitespace-nowrap">
                    {formatMmk(Number(pkg.rate_per_issue))}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 border font-bold text-[10px] ${
                        pkg.is_active
                          ? 'border-brass bg-brass-soft text-ink'
                          : 'border-rule bg-parchment-dark text-ink-muted'
                      }`}
                    >
                      {pkg.is_active ? 'အသုံးပြုနေ' : 'ပိတ်ထားသည်'}
                    </span>
                  </td>
                  <td className="p-3 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(pkg)}
                        className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>ပြင်မည်</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setToggleTarget(pkg)}
                        className="vintage-btn-secondary !py-1 !px-2.5 text-xs"
                      >
                        {pkg.is_active ? 'ပိတ်ထားမည်' : 'ပြန်ဖွင့်မည်'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="paper-sheet w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-ink">
              <h2 className="text-xl font-bold text-ink">
                {editing ? 'Package နှုန်းထား ပြင်ရန်' : 'Package အသစ်ထည့်မည်'}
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
                  ကြော်ငြာနေရာ (Slot)
                </label>
                <select
                  value={slotType}
                  onChange={(e) => setSlotType(e.target.value as SlotType)}
                  className="vintage-input !py-2 text-sm"
                >
                  {SLOT_OPTIONS.map((slot) => (
                    <option key={slot} value={slot}>
                      {SLOT_LABELS[slot]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  Package အမည် *
                </label>
                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="ဥပမာ — သတင်းကြား အကွက်ကြော်ငြာ (၁ စောင်)"
                  className="vintage-input !py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold font-ui text-ink mb-1">
                  တစ်စောင်နှုန်းထား (ကျပ်) *
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  className="vintage-input !py-2 text-sm font-bold"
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
        open={toggleTarget !== null}
        title={
          toggleTarget?.is_active
            ? 'Package ကို ပိတ်ထားမည်လား?'
            : 'Package ကို ပြန်ဖွင့်မည်လား?'
        }
        description={`"${toggleTarget?.label ?? ''}" ၏ အခြေအနေကို ပြောင်းလဲပါမည်။ (ဖွင့်ပြီးသား စာချုပ်ဟောင်းများကို မထိခိုက်ပါ။)`}
        confirmLabel="အတည်ပြုမည်"
        busy={toggling}
        onConfirm={() => void handleConfirmToggle()}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}