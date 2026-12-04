import Link from "next/link";

type NavPage = "calibration" | "tutorial" | "about";

// Each page has its own color; the held-down tab shows it.
const TABS: { page: NavPage; href: string; label: string; active: string }[] = [
  { page: "calibration", href: "/calibration", label: "Calibration", active: "bg-green-soft" },
  { page: "tutorial", href: "/?tutorial=1", label: "Tutorial", active: "bg-yellow-soft" },
  { page: "about", href: "/about", label: "About", active: "bg-blue-soft" },
];

// Below lg the tabs sit in a row under the camera; from lg up they stack in
// the 267px right sidebar with the piano-key decoration.
const TAB_CLASS =
  "flex-1 lg:flex-none border border-black h-12 lg:h-[72px] flex items-center justify-center lg:justify-end px-1 sm:px-2 lg:pr-[19px] lg:pl-[100px] relative shadow-[inset_0px_4px_0px_0px_rgba(255,255,255,0.25),inset_0px_-15px_17.6px_0px_rgba(53,21,21,0.07)] " +
  "not-first:-ml-px lg:not-first:ml-0 lg:not-first:-mt-px first:rounded-bl-[8px] last:rounded-br-[8px] lg:first:rounded-bl-none lg:first:rounded-tr-[8px] " +
  // Keyboard focus: the shared ring, lifted above the black-key bars so it stays whole.
  "focus-visible:outline-none focus-visible:z-20 focus-visible:shadow-[inset_0px_4px_0px_0px_rgba(255,255,255,0.25),inset_0px_-15px_17.6px_0px_rgba(53,21,21,0.07),var(--halo)]";
const TAB_LINK_CLASS = `${TAB_CLASS} bg-surface hover:bg-black/5 transition-colors`;
const TAB_LABEL_CLASS = "text-[17px] lg:text-[20px] text-black font-sans whitespace-nowrap";

export default function SideNav({
  active,
  onCalibrationClick,
  onTutorialClick,
  calibrationDisabled = false,
  showPianoSheetDownload = false,
  children,
}: {
  active?: NavPage;
  /** Replaces the Calibration link with a button (home page). */
  onCalibrationClick?: () => void;
  /** Replaces the Tutorial link with a button (home page). */
  onTutorialClick?: () => void;
  /** Dev mode (`?dev=1`) skips calibration, so the tab is inert. */
  calibrationDisabled?: boolean;
  showPianoSheetDownload?: boolean;
  children?: React.ReactNode;
}) {
  const onClicks: Partial<Record<NavPage, () => void>> = { calibration: onCalibrationClick, tutorial: onTutorialClick };
  return (
    <div className="w-full lg:w-[267px] relative flex flex-col shrink-0">
      {/* Piano key bars */}
      <div className="hidden lg:flex absolute left-0 top-[50px] flex-col gap-[24px] z-10 pointer-events-none">
        <div className="bg-black h-[46px] w-[140px] rounded-tr-[4px] rounded-br-[4px] shadow-[2px_1px_1px_0px_rgba(0,0,0,0.1)]" />
        <div className="bg-black h-[46px] w-[140px] rounded-tr-[4px] rounded-br-[4px] shadow-[2px_1px_1px_0px_rgba(0,0,0,0.1)]" />
      </div>

      {/* Nav tabs */}
      <nav aria-label="Main" className="flex flex-row lg:flex-col">
        {TABS.map(({ page, href, label, active: activeColor }) => {
          const text = (
            <span className={`${TAB_LABEL_CLASS} ${showPianoSheetDownload ? "max-sm:text-sm" : ""}`}>{label}</span>
          );
          if (page === active) {
            return (
              <div key={page} aria-current="page" className={`${TAB_CLASS} ${activeColor}`}>
                {text}
              </div>
            );
          }
          if (page === "calibration" && calibrationDisabled) {
            return (
              <button key={page} data-tour={page} disabled title="Calibration is off in dev mode" className={`${TAB_CLASS} bg-surface opacity-50 cursor-not-allowed`}>
                {text}
              </button>
            );
          }
          if (onClicks[page]) {
            return (
              <button key={page} data-tour={page} onClick={onClicks[page]} className={TAB_LINK_CLASS}>
                {text}
              </button>
            );
          }
          return (
            <Link key={page} href={href} className={TAB_LINK_CLASS}>
              {text}
            </Link>
          );
        })}
        {showPianoSheetDownload && (
          <a href="/piano-sheets.zip" download data-tour="print" className={TAB_LINK_CLASS}>
            <span className={`${TAB_LABEL_CLASS} max-sm:text-sm max-sm:whitespace-normal max-sm:text-center max-sm:leading-tight`}>
              Print piano sheets
            </span>
          </a>
        )}
      </nav>

      {children}
    </div>
  );
}
