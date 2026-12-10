# Frontend (Angular 21)

## Structure
```
src/app/
  app.ts, app.config.ts, app.routes.ts   root, providers, top-level routes (lazy features)
  core/        singletons: http interceptors, API services, auth state/guard
  layout/      shell (top bar + router outlet)
  features/    one folder per page/feature, lazy-loaded (home, login, zaps list, zap editor, copilot)
  shared/      reusable presentational components
src/styles.scss   design tokens as CSS variables
```

## Conventions
- Standalone components only; file names without `.component` suffix (Angular 21 style): `zap-editor.ts`.
- State with signals (`signal`, `computed`, `input()`, `output()`); `toSignal` for one-off HTTP reads.
- Template control flow `@if / @for / @switch`, not `*ngIf`.
- Use `inject()` instead of constructor injection.
- Forms: Reactive Forms with typed `FormGroup`.
- HTTP goes through services in `core/api/`; components never call `HttpClient` directly.
- API calls use relative `/api/...` paths; `proxy.conf.json` forwards to the backend in dev.
- Styles: use the CSS variables from `styles.scss`; keep component styles small and local. No UI library unless agreed.
- Keep types for API payloads in `core/api/*.ts` next to the service, mirroring backend responses.
