# Mobile Local AI Framework

[日本語](README.ja.md)

**Build. Run. Publish. Monetize.**

An open-source, mobile-first, local-first application development framework. The initial target is iPhone with a-Shell and Codex App Server, using a PWA interface. AI inference may require an external service; local-first refers to development execution and workspace storage, not offline AI inference.

## Status

Pre-alpha / Phase 0. Codex CLI 0.160.0 launches and ChatGPT authentication has succeeded on the target iPhone. App Server inference, browser transport, file modification, background execution and PWA persistence remain unverified. No production readiness is claimed.

## Scope

- Codex App Server-first, with a replaceable agent adapter.
- Local workspace, editor, changes, approvals, diagnostics and PWA preview.
- React, Ionic, TypeScript and npm workspaces are proposed defaults.
- English is canonical; Japanese companion documents are maintained alongside it.
- Commercial features are maintained separately; this repository must work independently.

## Documentation

- [Architecture and product specification](docs/ARCHITECTURE.md)
- [Phase 0 validation](docs/PHASE_0_VALIDATION.md)
- [Roadmap](docs/ROADMAP.md)
- [Japanese technical guide](docs/ja/OVERVIEW.md)
- [Agent instructions](AGENTS.md)
- [Phase 0 implementation plan and evidence](PHASE0_PLAN.md)
- [Phase 0 iPhone device runbook](docs/PHASE_0_DEVICE_RUNBOOK.md)
- [Security architecture](docs/SECURITY_ARCHITECTURE.md)
- [Japanese security guide](docs/ja/SECURITY_ARCHITECTURE.md)

## License

Apache-2.0. Third-party services and trademarks have separate terms. This is an independent project, not an official OpenAI or Apple product.
