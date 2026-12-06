import SideNav from "../SideNav";
import PageTopBar from "../PageTopBar";
import { getLatestRelease, REPO_URL } from "../../lib/release";

function ExternalIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M5.5 3H3.25A1.25 1.25 0 0 0 2 4.25v6.5A1.25 1.25 0 0 0 3.25 12h6.5A1.25 1.25 0 0 0 11 10.75V8.5M8 2h4v4M12 2 6.5 7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function About() {
  const release = await getLatestRelease();
  return (
    <div className="flex-1 bg-surface flex flex-col">
      <PageTopBar />
      <div className="ms-stage-row flex flex-col lg:flex-row pl-(--gutter-l) pr-(--gutter-r)">
        {/* Locked to 16:9 from lg up, like the camera on Home. */}
        <div className="ms-stage w-full min-w-0 lg:w-auto lg:flex-1 min-h-[260px] lg:min-h-0 lg:aspect-video bg-surface-dark relative overflow-hidden flex">
          {release && (
            <p className="ms-pill absolute top-3 right-3 py-1.5 px-3 text-[12px] font-semibold">Release {release}</p>
          )}
          <div className="m-auto flex max-w-[620px] flex-col items-center px-6 py-14 text-center">
            <h1 className="ms-rise font-display text-white text-[32px] sm:text-[48px] font-bold leading-[1.05] tracking-tight">
              About MakeShift
            </h1>
            <p className="ms-rise mt-4 text-ink-inverse text-[17px] sm:text-[20px] leading-relaxed [--i:1]">
              MakeShift turns paper into a piano. Your webcam watches your fingers and plays the notes.
            </p>
          </div>
        </div>

        <SideNav active="about" showPianoSheetDownload>
          <section aria-labelledby="open-source-title" className="pt-4 lg:pt-6 lg:pl-6">
            <h2 id="open-source-title" className="text-[18px] leading-[1.3] font-semibold tracking-[-0.01em] text-ink">
              Open source
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">Anyone can help build MakeShift.</p>
            {/* New tab, so an active camera session here is not interrupted. */}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="ms-key mt-4 w-full gap-2 py-2.5 text-[15px]">
              See the code on GitHub
              <ExternalIcon />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </section>
        </SideNav>
      </div>

      <div className="pb-[clamp(12px,3dvh,36px)] pt-[clamp(8px,2dvh,24px)]" />
    </div>
  );
}
