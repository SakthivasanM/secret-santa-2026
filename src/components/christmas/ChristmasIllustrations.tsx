import { cn } from "@/lib/utils";

export function SantaCrestLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={cn("h-9 w-9", className)}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="14" fill="#B91C31" />
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="12"
        stroke="#D6A84B"
        strokeWidth="1.5"
        strokeOpacity="0.7"
      />
      <path
        d="M24 9L26.5 14.2L32 15L28 18.8L29 24.2L24 21.6L19 24.2L20 18.8L16 15L21.5 14.2L24 9Z"
        fill="#D6A84B"
      />
      <path
        d="M14 27C14 23.5 18.5 21 24 21C29.5 21 34 23.5 34 27V33C34 34.6569 32.6569 36 31 36H17C15.3431 36 14 34.6569 14 33V27Z"
        fill="#FFFFFF"
      />
      <rect x="22" y="21" width="4" height="15" fill="#D6A84B" />
      <rect x="14" y="27" width="20" height="3.5" fill="#D6A84B" />
    </svg>
  );
}

export function ChristmasTreeIllustration({
  className,
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 260 280"
      fill="none"
      className={cn("h-64 w-64", className)}
      aria-hidden="true"
    >
      {/* Ambient glow */}
      <circle cx="130" cy="145" r="105" fill="#D6A84B" fillOpacity="0.09" />
      {/* Trunk */}
      <rect x="114" y="215" width="32" height="38" rx="6" fill="#6D4C41" />
      <rect x="88" y="248" width="84" height="10" rx="5" fill="#101827" fillOpacity="0.18" />

      {/* Tree tiers */}
      <path d="M130 96L42 222H218L130 96Z" fill="#14532D" />
      <path d="M130 62L58 164H202L130 62Z" fill="#166534" />
      <path d="M130 30L78 110H182L130 30Z" fill="#15803D" />

      {/* Gold garlands */}
      <path
        d="M84 106C106 122 154 122 176 106"
        stroke="#D6A84B"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="6 6"
      />
      <path
        d="M66 158C100 180 160 180 194 158"
        stroke="#D6A84B"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="7 7"
      />
      <path
        d="M50 212C95 234 165 234 210 212"
        stroke="#D6A84B"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="8 7"
      />

      {/* Star topper */}
      <path
        d="M130 8L135.2 19.6L148 21.1L138.4 29.8L141 42.4L130 36L119 42.4L121.6 29.8L112 21.1L124.8 19.6L130 8Z"
        fill="#D6A84B"
        className="animate-twinkle origin-center"
      />

      {/* Ornaments */}
      <circle cx="115" cy="90" r="6" fill="#B91C31" />
      <circle cx="148" cy="100" r="5" fill="#FFFFFF" />
      <circle cx="98" cy="144" r="7" fill="#D6A84B" />
      <circle cx="156" cy="142" r="7" fill="#B91C31" />
      <circle cx="130" cy="166" r="6" fill="#FFFFFF" />
      <circle cx="82" cy="196" r="7.5" fill="#B91C31" />
      <circle cx="130" cy="202" r="7" fill="#D6A84B" />
      <circle cx="176" cy="194" r="7.5" fill="#B91C31" />

      {/* Mini gifts under tree */}
      <rect x="64" y="226" width="34" height="26" rx="5" fill="#B91C31" />
      <rect x="78" y="226" width="6" height="26" fill="#D6A84B" />
      <rect x="160" y="222" width="38" height="30" rx="5" fill="#101827" />
      <rect x="176" y="222" width="6" height="30" fill="#D6A84B" />
      <rect x="160" y="234" width="38" height="6" fill="#D6A84B" />
    </svg>
  );
}

export function GiftBoxIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 180"
      fill="none"
      className={cn("h-40 w-40", className)}
      aria-hidden="true"
    >
      <circle cx="90" cy="95" r="72" fill="#D6A84B" fillOpacity="0.14" />
      {/* Bow */}
      <path
        d="M90 48C74 28 52 34 56 48C60 60 80 54 90 48Z"
        fill="#D6A84B"
      />
      <path
        d="M90 48C106 28 128 34 124 48C120 60 100 54 90 48Z"
        fill="#D6A84B"
      />
      {/* Lid */}
      <rect x="34" y="48" width="112" height="24" rx="7" fill="#991527" />
      {/* Body */}
      <rect x="42" y="72" width="96" height="72" rx="10" fill="#B91C31" />
      {/* Ribbons */}
      <rect x="82" y="48" width="16" height="96" fill="#D6A84B" />
      <rect x="42" y="98" width="96" height="14" fill="#D6A84B" />
      {/* Highlight */}
      <rect
        x="50"
        y="80"
        width="10"
        height="52"
        rx="5"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />
    </svg>
  );
}

export function FestiveDivider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 my-4">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D6A84B]/50 to-transparent" />
      {label ? (
        <span className="text-xs font-semibold uppercase tracking-widest text-[#D6A84B]">
          {label}
        </span>
      ) : (
        <span className="h-2 w-2 rotate-45 bg-[#D6A84B]" />
      )}
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D6A84B]/50 to-transparent" />
    </div>
  );
}
