# Kids-Club

Kids-Club is the private runtime workspace for the Sneat platform extension that
provides paperless kids-club registration and management for hospitality and
education settings. It is an active product workspace with its public DTOs and
service tokens published separately as
[`@sneat/extension-kidsclub-contract`](https://www.npmjs.com/package/@sneat/extension-kidsclub-contract).

## Stack

- **Nx** workspace (`@nx/angular` 22)
- **Angular 21** + **Ionic 8**
- **Firebase** auth via the shared Sneat platform packages (`@sneat/app`,
  `@sneat/auth-ui`, …)
- **Vitest** unit tests, **Playwright** e2e

## Layout

```
apps/
  kidsclub-app/        # the Ionic app (composition root)
  kidsclub-app-e2e/    # Playwright e2e
libs/extensions/kidsclub/
  runtime/             # @sneat/extension-kidsclub — service implementations + providers
  ui/                  # @sneat/extension-kidsclub-ui — pages and components
landings/              # static Astro marketing site
```

## Wiring extension services (DI)

Consumers depend only on published **contract** tokens; the private **runtime** lib binds those
tokens to implementations. There are two places to bind, and the choice matters
for startup cost. Full rationale in the
[frontend-apps standard](https://github.com/sneat-co/sneat-libs/blob/main/docs/extension-standards/frontend-apps.md).

**1. Root register function — `provideKidsclub()` (default).** One function
binds **every** always-on contract token; the app calls it once at bootstrap
(`apps/kidsclub-app/src/main.ts`). Single wiring call, single audit site, no
unbound-token crashes.

```ts
// libs/extensions/kidsclub/runtime/src/lib/provide-kidsclub.ts
export function provideKidsclub(): Provider[] {
  return [ListService, { provide: KIDSCLUB_SERVICE, useExisting: ListService }];
}
```

**2. Lazy, route-scoped providers (for heavy, route-only capabilities).** When a
capability is reached on **one route** and drags in a **heavy or cross-extension
dependency** (e.g. a sibling extension's service that is *not* `providedIn:'root'`),
do **not** bind it at root — a user who never opens that route would pay for it.
Ship a route bundle whose `providers` create a child injector, so those services
load **only when the route activates**. `internal` may import `shared`, so the
route can lazy-load the shared page while the page still injects only the token:

```ts
// libs/extensions/kidsclub/runtime/src/lib/provide-kidsclub-<feature>.ts
export function provideKidsclub<Feature>(): Provider[] {
  return [
    HeavyDep,                                       // not providedIn:'root'
    <Feature>Service,
    { provide: <FEATURE>_SERVICE, useExisting: <Feature>Service },
  ];
}

export const template<Feature>Routes: Route[] = [
  {
    path: '<feature>/:id',
    providers: [...provideKidsclub<Feature>()],     // route-scoped, lazy
    loadComponent: () =>
      import('@sneat/extension-kidsclub-ui').then((m) => m.<Feature>PageComponent),
  },
];
```

The host mounts `...template<Feature>Routes` under its space shell; the same export
serves both `kidsclub-app` and the main Sneat.app application. Rule of thumb: **bind in
`provideKidsclub()` by default; move a binding to a route-scoped bundle
when it is used on one route only *and* pulls in a heavy/cross-extension dep.**

## Develop

```sh
pnpm install
pnpm exec nx serve kidsclub-app          # dev server
pnpm exec nx build kidsclub-app          # production build -> dist/apps/kidsclub-app/browser
pnpm exec nx run-many -t lint test build
```

## Landing site (`landings/`)

A static **Astro** marketing site that owns the public apex domain. The Angular
app is mounted at the **root of the same origin**; Cloudflare static
assets (no Worker script: `landings/public/_redirects` + the SPA fallback) serve
the landing at `/`, `/{locale}/*` and static files, and the app shell for
everything else. `pnpm build` produces the
combined distribution. The scaffold is apex-only by default with `example.com`
placeholders. See the routing model in [`docs/HOSTING.md`](docs/HOSTING.md).

```sh
cd landings && pnpm install && pnpm dev
```

**Read [`docs/HOSTING.md`](docs/HOSTING.md) before deploying** — it covers custom
domains, the apex-only recommendation, how to add a `www → apex` redirect (a zone
Redirect Rule, *not* a worker), and the exact Cloudflare token scopes each step
needs. Reference implementations: `surpriseless` and `requoter`.

## Notes

- The app's `appId` is cast `as SneatApp` because the placeholder id isn't in
  `@sneat/core`'s `SneatApp` union. Once your id is registered (or `SneatApp`
  accepts any string), the cast can be dropped.
- Dependency updates are managed by Renovate via `.github/renovate.json`
  (`extends: github>sneat-co/sneat-renovate-nx`).

## Standards

This is a **Sneat platform extension** — build it against the shared platform standards:

- **[Sneat platform extension standards](https://github.com/sneat-co/sneat-libs/blob/main/docs/extension-standards/README.md)** — backend wiring, frontend apps, and UX conventions.
- **[Frontend UX standards](https://github.com/sneat-co/sneat-specs/blob/main/standards/frontend-ux/README.md)** — cards, buttons, lists, page layout, forms, modals, and loading/empty/error states.
- **[Screen flows & the UI component checklist](https://github.com/sneat-co/sneat-specs/blob/main/standards/frontend-ux/flows.md)** — read **before** building any form, page, or wizard: it covers how screens connect (entry → action → exit) so they don't end up orphaned.
