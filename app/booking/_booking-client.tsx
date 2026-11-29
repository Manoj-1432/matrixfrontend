'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, type Slot, type CheckoutConfig } from '@/lib/api';
import { parseBookingItems, encodeBookingItems, useBookingTyres, tyreBrand, tyreSizeLabel, type BookingLine } from '@/lib/bookingItems';
import BookingProgress from '@/components/BookingProgress';

const DAY_ABBR   = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
const MON_ABBR   = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const DAY_NAMES  = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const PHONE      = '07721570075';
const DAYS_AHEAD = 21;

function fmt12(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function BookingInner() {
  const router = useRouter();
  const params = useSearchParams();
  // Every tyre chosen in the cart (id + quantity); details are loaded from the API
  const [lines, setLines] = useState<BookingLine[]>(() => parseBookingItems(params));
  const { tyres } = useBookingTyres(lines);

  const [allSlots, setAllSlots]     = useState<Slot[]>([]);
  const [today, setToday]           = useState('');
  const [occupiedKeys, setOccupied] = useState<Set<string>>(new Set());
  const [selectedDate, setSelDate]  = useState<string | null>(null);
  const [selectedSlot, setSelSlot]  = useState<Slot | null>(null);
  const [loadingSlots, setLoadSlots]= useState(false);

  function setLineQty(tyreId: number, qty: number) {
    setLines(ls => ls.map(l => l.tyre_id === tyreId ? { ...l, qty } : l));
  }

  useEffect(() => {
    const now = new Date();
    const t = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    setToday(t);
    Promise.all([
      api.get<{ slots: Slot[] }>('/api/public/slots'),
      api.get<CheckoutConfig>('/api/public/checkout-config'),
    ]).then(([sData, cfg]) => {
      setAllSlots(sData.slots ?? []);
      // Open on the first date that has a free slot, so the customer just taps a time
      if (cfg?.next_fitting_date) pickDate(cfg.next_fitting_date);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dates = Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const d = new Date(today + 'T00:00:00');
    d.setDate(d.getDate() + i + 1);
    return d;
  });

  async function pickDate(iso: string) {
    setSelDate(iso); setSelSlot(null); setLoadSlots(true);
    try {
      const data = await api.get<{ occupancy: { slot_id: number; date: string }[] }>(
        `/api/public/slots/occupancy?from=${iso}&to=${iso}`
      );
      setOccupied(new Set((data.occupancy ?? []).map(o => `${o.slot_id}_${o.date}`)));
    } finally { setLoadSlots(false); }
  }

  function proceed() {
    if (!selectedDate || !selectedSlot) return;
    const p = new URLSearchParams({
      slot_id: String(selectedSlot.id),
      fitting_date: selectedDate,
    });
    if (lines.length > 0) p.set('items', encodeBookingItems(lines));
    // Pass on vehicle details found from the reg plate search (DVLA)
    for (const k of ['vehicle_registration', 'vehicle_make', 'vehicle_model', 'vehicle_year']) {
      const v = params.get(k);
      if (v) p.set(k, v);
    }
    router.push(`/checkout?${p}`);
  }

  const selectedDayName = selectedDate ? DAY_NAMES[new Date(selectedDate + 'T00:00:00').getDay()] : null;
  const daySlots = selectedDate
    ? allSlots.filter(s => s.day === selectedDayName)
    : [];

  function isTooSoon(dateIso: string, startTime: string): boolean {
    const [h, m] = startTime.split(':').map(Number);
    const slotDate = new Date(dateIso + 'T00:00:00');
    slotDate.setHours(h, m, 0, 0);
    return slotDate.getTime() - Date.now() < 24 * 60 * 60 * 1000;
  }


  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-[#0d1b3e] text-white py-10 px-4">
        <div className="max-w-4xl mx-auto">
          <BookingProgress step={1} />
          <h1 className="text-2xl lg:text-3xl font-black">Select Fitting Date &amp; Slot</h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* No tyres chosen yet — send them to the tyre search first (otherwise checkout can't price it) */}
        {lines.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div>
              <p className="font-bold text-amber-900">First, choose your tyres</p>
              <p className="text-sm text-amber-800 mt-0.5">Enter your reg or tyre size to see prices — then pick a fitting time.</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Link href="/tyres" className="inline-flex items-center justify-center text-white font-bold px-5 py-2.5 rounded-xl text-sm"
                style={{ background: 'linear-gradient(135deg,#1e3a8a,#4f46e5)' }}>
                Find My Tyres
              </Link>
              <a href={`tel:${PHONE}`} className="inline-flex items-center justify-center bg-white border border-amber-300 text-amber-900 font-bold px-5 py-2.5 rounded-xl text-sm">
                Call Us
              </a>
            </div>
          </div>
        )}

        {/* Tyre summary — one row per tyre type in the cart */}
        {lines.length > 0 && (
          <div className="bg-white border border-slate-100 rounded-2xl p-5 mb-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600 mb-3">
              {lines.length === 1 ? 'Selected Tyre' : 'Selected Tyres'}
            </p>
            <div className="flex flex-col divide-y divide-slate-100">
              {lines.map(line => {
                const t = tyres[line.tyre_id];
                return (
                  <div key={line.tyre_id} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">{t ? `${tyreBrand(t)} ${t.model}` : 'Loading…'}</p>
                      {t && <p className="text-sm text-slate-500 font-mono">{tyreSizeLabel(t)}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      {t && Number(t.price) > 0 && <p className="text-lg font-black text-slate-900">£{Number(t.price).toFixed(2)}</p>}
                      <div className="flex items-center gap-2 mt-1 justify-end">
                        <label className="text-xs text-slate-500 font-medium">Qty:</label>
                        <select value={line.qty} onChange={e => setLineQty(line.tyre_id, Number(e.target.value))}
                          aria-label={`Quantity${t ? ` for ${tyreBrand(t)} ${t.model}` : ''}`}
                          className="border border-slate-200 rounded-lg px-2 py-1 text-sm font-bold text-slate-700 outline-none focus:border-blue-400">
                          {Array.from({ length: Math.max(4, line.qty) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-6">
          {/* Date picker */}
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">Select a Date</p>
            <div className="grid grid-cols-5 gap-1.5">
              {!today ? (
                <div className="col-span-5 flex justify-center py-8">
                  <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : dates.map(d => {
                const iso  = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
                const isSel = iso === selectedDate;
                // Disable date if the end of the day (23:59) is within 24 hours
                const dayEnd = new Date(iso + 'T23:59:00');
                const dateDisabled = dayEnd.getTime() - Date.now() < 24 * 60 * 60 * 1000;
                return (
                  <button key={iso} onClick={() => !dateDisabled && pickDate(iso)} disabled={dateDisabled}
                    className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border text-xs font-semibold transition-all duration-150 ${
                      dateDisabled ? 'opacity-30 cursor-not-allowed bg-slate-50 border-slate-100 text-slate-400' :
                      isSel ? 'bg-[#0d1b3e] border-[#0d1b3e] text-white shadow-md' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                    }`}>
                    <span className={`text-[0.6rem] font-bold tracking-wide ${isSel ? 'text-blue-300' : 'text-slate-400'}`}>
                      {DAY_ABBR[d.getDay()]}
                    </span>
                    <span className="text-sm font-black leading-tight">{d.getDate()}</span>
                    <span className={`text-[0.6rem] ${isSel ? 'text-blue-300' : 'text-slate-400'}`}>
                      {MON_ABBR[d.getMonth()]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <svg className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
              </svg>
              <p className="text-xs text-amber-800 leading-relaxed">
                <strong>Same-day fitting?</strong> Call or{' '}
                <a href="https://wa.me/447721570075" className="font-bold underline" target="_blank" rel="noopener noreferrer">WhatsApp</a> us directly on{' '}
                <a href={`tel:${PHONE}`} className="font-bold underline">{PHONE}</a>.
              </p>
            </div>
          </div>

          {/* Slot picker */}
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">
              {selectedDate
                ? `Available Slots — ${new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`
                : 'Available Slots'}
            </p>

            {!selectedDate && (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <svg className="w-10 h-10 text-slate-200 mb-3" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5" />
                </svg>
                <p className="text-slate-400 text-sm">Select a date on the left to see available time slots.</p>
              </div>
            )}

            {loadingSlots && (
              <div className="flex justify-center py-10">
                <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              </div>
            )}

            {!loadingSlots && selectedDate && daySlots.length === 0 && (
              <div className="text-center py-10 text-slate-400 text-sm">No slots available on this day.<br />Please choose another date.</div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {!loadingSlots && daySlots.map(slot => {
                const booked = occupiedKeys.has(`${slot.id}_${selectedDate}`);
                const tooSoon = selectedDate ? isTooSoon(selectedDate, slot.start_time) : false;
                const disabled = booked || tooSoon;
                const isSel  = selectedSlot?.id === slot.id;
                return (
                  <button key={slot.id} disabled={disabled} onClick={() => setSelSlot(slot)}
                    className={`flex flex-col items-center py-3 px-2 rounded-xl border text-sm font-semibold transition-all ${
                      disabled ? 'opacity-30 cursor-not-allowed bg-slate-50 border-slate-200' :
                      isSel   ? 'border-blue-500 bg-blue-50 text-blue-800 shadow-md' :
                      'bg-white border-slate-200 hover:border-slate-400 text-slate-700 cursor-pointer'
                    }`}>
                    <span className="font-bold">{fmt12(slot.start_time)}</span>
                    <span className="text-xs text-slate-400">{fmt12(slot.end_time)}</span>
                    {booked && <span className="text-[10px] text-red-400 font-medium mt-0.5">Booked</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-6">
          <button onClick={() => router.back()}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:border-slate-400 hover:bg-slate-50 transition-all">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/></svg>
            Back
          </button>
          <button disabled={!selectedDate || !selectedSlot || lines.length === 0} onClick={proceed}
            className="flex items-center gap-2 text-white font-bold px-8 py-3 rounded-xl text-sm transition-all hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            style={{ background: 'linear-gradient(135deg,#1e3a8a,#4f46e5)', boxShadow: '0 4px 16px rgba(79,70,229,0.3)' }}>
            Continue to Checkout
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BookingClient() {
  return <Suspense><BookingInner /></Suspense>;
}
