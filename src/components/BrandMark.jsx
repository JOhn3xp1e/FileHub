import { useId } from 'react'

// The FileHub app mark: the simplified "Stack" icon (same art as
// public/favicon.svg), drawn inline so it stays crisp at any size.
export default function BrandMark({ size = 34, className = '' }) {
  const id = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      aria-hidden="true"
      className={`shrink-0 rounded-[22.6%] dark:ring-1 dark:ring-white/15 ${className}`}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="731.429" y2="731.429" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3A3A3C" />
          <stop offset="1" stopColor="#0B0B0C" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="232" fill={`url(#${id})`} />
      <path
        d="M644 150H380C330.294 150 290 190.294 290 240V620C290 669.706 330.294 710 380 710H644C693.706 710 734 669.706 734 620V240C734 190.294 693.706 150 644 150Z"
        fill="#636366"
      />
      <path
        d="M330 250H600L770 420V790C770 840 730 880 680 880H330C280 880 240 840 240 790V340C240 290 280 250 330 250Z"
        fill="#fff"
      />
      <path d="M600 250V360C600 393 627 420 660 420H770L600 250Z" fill="#AEAEB2" />
    </svg>
  )
}
