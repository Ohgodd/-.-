const shapes = {
  heart: (
    <path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0L12 5.8l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.5a5.5 5.5 0 0 0 0-7.8Z" />
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="12" rx="2" />
      <path d="M8 10V6a4 4 0 0 1 8 0v4M12 15v3" />
    </>
  ),
  save: (
    <>
      <path d="M5 2h14v20l-7-5-7 5Z" />
    </>
  ),
  scales: (
    <>
      <path d="M12 2v19M7 22h10M3 6h18M6 6 2 16h8L6 6Zm12 0-4 10h8L18 6Z" />
    </>
  ),
  chat: (
    <path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-1l-6 3 2-6a9 9 0 1 1 17-5Z" />
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8" cy="8" r="1.5" />
      <path d="m3 17 6-6 4 4 3-3 5 5" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
    </>
  ),
  home: (
    <>
      <path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z" />
    </>
  ),
  file: (
    <>
      <path d="M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h6" />
    </>
  ),
  files: (
    <>
      <path d="M8 2h9l4 4v13H8ZM3 7v15h12M16 2v5h5M12 11h5M12 15h5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 22v-3a8 8 0 0 1 16 0v3Z" />
    </>
  ),
  search: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="m15 15 6 6" />
    </>
  ),
  bell: (
    <>
      <path d="M4 17h16l-2-4V8a6 6 0 0 0-12 0v5ZM9 21h6M12 1v2" />
    </>
  ),
  arrow: <path d="M3 12h18m-6-6 6 6-6 6" />,
  back: <path d="M21 12H3m6-6-6 6 6 6" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 3" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m7 12 3 3 7-7" />
    </>
  ),
  hourglass: (
    <>
      <path d="M5 2h14M5 22h14M7 2v5l10 10v5M17 2v5L7 17v5" />
    </>
  ),
  case: (
    <>
      <rect x="2" y="7" width="20" height="14" rx="2" />
      <path d="M8 7V3h8v4M2 12q10 5 20 0M12 12v5" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5v2" />
    </>
  ),
  cap: (
    <>
      <path d="m2 8 10-5 10 5-10 5ZM5 10v8q7 6 14 0v-8M22 8v8" />
    </>
  ),
  bank: (
    <>
      <path d="m2 8 10-6 10 6ZM3 22h18M4 19h16M6 11v6m6-6v6m6-6v6" />
    </>
  ),
  support: (
    <>
      <path d="M3 13v-2a9 9 0 0 1 18 0v7q0 4-7 4M3 12H1v7h4v-7Zm16 0h4v7h-4Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6m0-10v1" />
    </>
  ),
  upload: (
    <>
      <path d="M7 18H5a4 4 0 0 1-1-8 8 8 0 0 1 16-1 5 5 0 0 1-1 10M12 22V10m-4 4 4-4 4 4" />
    </>
  ),
  clip: (
    <path d="m8 12 7-7a4 4 0 0 1 6 6L10 22a6 6 0 0 1-8-8L13 3m-7 13 10-10" />
  ),
  edit: (
    <>
      <path d="m14 4 6 6M4 20l5-1L22 6l-5-5L4 14ZM3 22h18" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="17" rx="2" />
      <path d="M7 2v6m10-6v6M3 11h18" />
    </>
  ),
  plus: <path d="M12 3v18M3 12h18" />,
  logout: (
    <>
      <path d="M10 3H3v18h7M8 12h14m-5-5 5 5-5 5" />
    </>
  ),
  close: <path d="m5 5 14 14M5 19 19 5" />,
}

export default function CabinetIcon({ name = 'file', className = '' }) {
  return (
    <svg
      className={`lk-icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[name] || shapes.file}
    </svg>
  )
}
