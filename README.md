# MakeShift

- Carl Xu
- Harry Deng
- Jadden Picardal
- Francis Ozua

Play MakeShift at the official address, **<https://make-shift-chi.vercel.app>**.
Other domains are not run by the team, and HTTPS alone does not prove a site is
MakeShift. Report lookalike sites in [issues](https://github.com/Kakrl/MakeShift/issues);
see [the official address and impersonation response](docs/deployment.md#official-address-and-impersonation-response-199).

The browser app plays a sampled Salamander grand piano locally through an
AudioWorklet, with the selected +6 dB bass balance and velocity-sensitive gain.
Turn on sound once to preload the recordings; live notes need no network.
See [playback, licensing and limits](docs/browser_audio.md#sampled-production-piano-and-register-balance-210).

## Latest release

- [Latest GitHub Release](https://github.com/Kakrl/MakeShift/releases/latest)
- [Setup and access instructions for the latest release](docs/deployment.md#run-a-published-build)
- [Version Traceability](docs/dev_process.md#version-traceability)

## Project documentation

- [Complete documentation directory](docs/)
- [System explanation: architecture, design decisions, and tradeoffs](docs/explanation.md)
- [Tutorial: play and record with MakeShift](docs/tutorial.md)
- [How-To: how-to guide on contributing to Makeshift](docs/how-to.md)
- [Reference: APIs, configuration, schemas, and lookup tables](docs/reference.md)
- [Print and assemble the actual-size piano sheets](docs/piano_sheet.md)
- [Testing guide, known defects, and RCA log](tests/README.md)
- [Verification Test Inventory](tests/verification_test_inventory.md)
- [Development process](docs/dev_process.md)
- [Frontend setup](frontend/README.md)
- Contributor and coding agent instructions: [AGENTS.md](AGENTS.md)

## Known Issues

- Hovering or partially obscuring a fingertip can still produce a false or
  missed note. Good lighting and a clear view of the paper help. See [#142](https://github.com/Kakrl/MakeShift/issues/142).
- The paper can move between marker scans without an immediate alignment
  warning. Keep the sheet still and recheck alignment after moving it.
  See [tracking limitations](docs/explanation.md#tradeoffs-and-limitations).
- Mobile browsers are outside the supported scope. Manual camera and audio
  verification for desktop Firefox and Safari is pending.
  See the [browser support checklist](docs/deployment.md#compatibility-checklist).

See the [full defect log](tests/README.md#known-defects) for status and verification.
