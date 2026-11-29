'use client';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { CART_EVENT, CART_OPEN_EVENT, cartCount } from '@/lib/cart';

/** Re-render when the cart changes on this page or in another tab. */
function subscribe(onChange: () => void) {
  window.addEventListener(CART_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CART_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

const getCount = () => {
  try { return cartCount(); } catch { return 0; }
};

/**
 * Basket icon for the top menu, with the number of tyres in the cart.
 * Opens the tyre page with the basket showing (or just the tyre page if empty).
 */
export default function CartButton({ className = '' }: { className?: string }) {
  const count = useSyncExternalStore(subscribe, getCount, () => 0);
  const pathname = usePathname();
  const label = count > 0 ? `Basket, ${count} tyre${count === 1 ? '' : 's'}` : 'Basket (empty)';

  return (
    <Link href={count > 0 ? '/tyres?cart=open' : '/tyres'} aria-label={label} title={label}
      onClick={e => {
        // Already on the tyre page: just open the basket panel
        if (pathname === '/tyres' && count > 0) {
          e.preventDefault();
          window.dispatchEvent(new Event(CART_OPEN_EVENT));
        }
      }}
      className={`relative inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 hover:text-[#0d1b3e] hover:bg-slate-50 transition-colors ${className}`}>
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-black flex items-center justify-center ring-2 ring-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
