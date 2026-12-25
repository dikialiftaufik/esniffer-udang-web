/** Ikon garis navbar v2 (24×24, stroke currentColor). Selalu dekoratif. */
const PATHS = {
  chevronDown: "m6 9 6 6 6-6",
  check: "m5 12 5 5 9-10",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4",
  checkAll: "M2 12l5 5L17 7M12 16l1 1L22 7",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  sun: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  signOut: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
  clipboard: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2",
  room: "M3 9.5 12 4l9 5.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-6h6v6",
  shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z",
  user: "M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  zoomIn: "m21 21-5.2-5.2M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15ZM10.5 7.5v6m3-3h-6",
  zoomOut: "m21 21-5.2-5.2M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15ZM13.5 10.5h-6",
  expand: "M15 3.75h5.25V9m0-5.25L14.25 9.75M9 20.25H3.75V15m0 5.25 6-6",
  pencil: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  trash: "m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 20h16",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  info: "M12 11v5M12 8v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  checkCircle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6",
  xCircle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9l6 6M15 9l-6 6",
  hourglass: "M6 3h12M6 21h12M7 3v3.5c0 1.6 1 2.6 2.5 3.5L12 12l2.5-2c1.5-.9 2.5-1.9 2.5-3.5V3M7 21v-3.5c0-1.6 1-2.6 2.5-3.5L12 12l2.5 2c1.5.9 2.5 1.9 2.5 3.5V21",
  dash: "M5 12h14",
  search: "M21 21l-4.3-4.3M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  eyeOff: "M10.7 5.1A11 11 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20",
  shuffle: "M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
  copy: "M8 8h12v12H8zM4 16V4h12",
  play: "M7 4l13 8-13 8z",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  arrowDown: "M12 5v14M19 12l-7 7-7-7",
  chart: "M3 3v18h18M7 15l4-5 3 3 5-7",
  stopCircle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9h6v6H9z",
  database: "M21 5c0 1.7-4 3-9 3S3 6.7 3 5s4-3 9-3 9 1.3 9 3M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  timer: "M10 2h4M12 14l3-3M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
  chevronLeft: "m15 18-6-6 6-6",
  chevronRight: "m9 18 6-6-6-6",
  refresh: "M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5",
  download: "M12 3v12m0 0-5-5m5 5 5-5M4 21h16",
  menu: "M4 6h16M4 12h16M4 18h16",
  calendar: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4",
  typeLine: "M3 17l6-7 4 4 8-9",
  typeLineMarkers: "M4 18l5-7 4 4 7-9M5.5 17a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0M10.5 11a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0M14.5 15a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0",
  typeStep: "M3 18h4v-6h4v4h4V7h6",
  typeArea: "M3 20V14l5-5 4 3 8-7v15zM3 14l5-5 4 3 8-7",
  typeBaseline: "M3 12h2M8 12h2M13 12h2M18 12h3M3 17l4-5 3 3 4-8 3 4 4-4",
  typeColumns: "M5 20v-7M10 20V6M15 20v-9M20 20V4",
  typeRange: "M6 4v8M12 9v10M18 3v13M4 4h4M4 12h4M10 9h4M10 19h4M16 3h4M16 16h4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      /* Ikon tidak pernah tergencet oleh teks panjang di sampingnya. */
      className={className ? `shrink-0 ${className}` : "shrink-0"}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
