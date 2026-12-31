interface ThalikarEmblemProps {
  className?: string;
}

export function ThalikarEmblem({ className = 'w-14 h-14' }: ThalikarEmblemProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="သာလိကာ သတင်းစဉ် တံဆိပ်"
    >
      {/* Double woodcut seal ring */}
      <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="41" stroke="currentColor" strokeWidth="1" />

      {/* Small vintage corner stars */}
      <circle cx="50" cy="13.5" r="1.6" fill="currentColor" />
      <circle cx="15" cy="50" r="1.4" fill="currentColor" />
      <circle cx="85" cy="50" r="1.4" fill="currentColor" />

      {/* Perched branch & leaves */}
      <path
        d="M20 71 C36 67, 64 67, 80 73"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M26 70 C24 64, 29 60, 34 62 C32 67, 29 69, 26 70 Z"
        fill="currentColor"
      />
      <path
        d="M72 70 C74 64, 78 63, 81 66 C78 69, 75 71, 72 70 Z"
        fill="currentColor"
      />

      {/* Thalikar (Myna) bird body */}
      <path
        d="M39 59 C36 49, 41 37, 50 32 C55 29, 61 29, 64 33 C66 36, 65 40, 62 43 C63 49, 59 57, 51 61 C46 63, 41 62, 39 59 Z"
        fill="currentColor"
      />
      {/* Head crest */}
      <path
        d="M55 29 C53 24, 57 21, 61 23 C59 26, 58 28, 59 30"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Beak */}
      <path d="M64 33 L73 35 L64 38 Z" fill="currentColor" />
      {/* Eye */}
      <circle cx="60" cy="33.5" r="1.5" fill="#FAF4E6" />
      {/* Carved wing highlight */}
      <path
        d="M44 49 C47 43, 53 41, 57 44 C54 50, 49 54, 43 54"
        stroke="#FAF4E6"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M42 54 C46 53, 51 50, 54 46"
        stroke="#FAF4E6"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Tail feathers */}
      <path
        d="M40 57 L24 63 L27 66 L41 60 Z"
        fill="currentColor"
      />
      <path
        d="M42 60 L29 67 L32 69 L44 62 Z"
        fill="currentColor"
      />
      {/* Legs */}
      <path
        d="M47 61 L46 68 M53 60 L54 68"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}