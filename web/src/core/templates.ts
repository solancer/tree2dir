import type { ProjectTemplate } from './types';

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'react-vite-ts',
    name: 'React + Vite + TS',
    category: 'Frontend',
    description: 'Clean feature-based SPA layout with hooks, services, and tests.',
    tree: `my-react-app/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── ui/
│   │   │   ├── Button.tsx
│   │   │   └── Input.tsx
│   │   └── Layout.tsx
│   ├── features/
│   │   └── dashboard/
│   │       ├── DashboardPage.tsx
│   │       └── useDashboard.ts
│   ├── hooks/
│   │   └── useDebounce.ts
│   ├── services/
│   │   └── api.ts
│   ├── styles/
│   │   └── global.css
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md`,
  },
  {
    id: 'nextjs-app',
    name: 'Next.js App Router',
    category: 'Full-Stack',
    description: 'Modern Next.js app/ directory with route handlers and shared lib.',
    tree: `my-next-app/
├── public/
│   └── og-image.png
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   │   └── page.tsx
│   │   ├── api/
│   │   │   └── health/
│   │   │       └── route.ts
│   │   ├── dashboard/
│   │   │   ├── loading.tsx
│   │   │   └── page.tsx
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── components/
│   │   ├── Navbar.tsx
│   │   └── Footer.tsx
│   └── lib/
│       ├── db.ts
│       └── env.ts
├── .env.example
├── next.config.ts
├── package.json
├── tsconfig.json
└── README.md`,
  },
  {
    id: 'node-express-api',
    name: 'Node + Express API',
    category: 'Backend',
    description: 'Layered REST API with routes, controllers, services, and tests.',
    tree: `express-api/
├── src/
│   ├── config/
│   │   └── env.ts
│   ├── controllers/
│   │   └── user.controller.ts
│   ├── middleware/
│   │   ├── auth.ts
│   │   └── errorHandler.ts
│   ├── routes/
│   │   ├── index.ts
│   │   └── user.routes.ts
│   ├── services/
│   │   └── user.service.ts
│   ├── app.ts
│   └── server.ts
├── tests/
│   └── user.test.ts
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md`,
  },
  {
    id: 'python-fastapi',
    name: 'Python FastAPI',
    category: 'Backend',
    description: 'Production-ready FastAPI service layout with routers and schemas.',
    tree: `fastapi-service/
├── app/
│   ├── __init__.py
│   ├── main.py
│   ├── api/
│   │   ├── __init__.py
│   │   └── routes/
│   │       ├── health.py
│   │       └── items.py
│   ├── core/
│   │   └── config.py
│   ├── models/
│   │   └── item.py
│   └── schemas/
│       └── item.py
├── tests/
│   └── test_items.py
├── .env.example
├── Dockerfile
├── pyproject.toml
└── README.md`,
  },
  {
    id: 'go-standard',
    name: 'Go Service Layout',
    category: 'Backend',
    description: 'Idiomatic cmd/ and internal/ Go microservice structure.',
    tree: `go-service/
├── cmd/
│   └── server/
│       └── main.go
├── internal/
│   ├── config/
│   │   └── config.go
│   ├── handler/
│   │   └── http.go
│   ├── service/
│   │   └── service.go
│   └── store/
│       └── postgres.go
├── pkg/
│   └── logger/
│       └── logger.go
├── .gitignore
├── Dockerfile
├── Makefile
├── go.mod
└── README.md`,
  },
  {
    id: 'rust-cli',
    name: 'Rust CLI Tool',
    category: 'Systems',
    description: 'Cargo crate layout for a CLI binary with library tests.',
    tree: `rust-cli/
├── src/
│   ├── commands/
│   │   ├── mod.rs
│   │   └── run.rs
│   ├── config.rs
│   ├── error.rs
│   ├── lib.rs
│   └── main.rs
├── tests/
│   └── integration.rs
├── .gitignore
├── Cargo.toml
├── LICENSE
└── README.md`,
  },
  {
    id: 'monorepo',
    name: 'Full-Stack Monorepo',
    category: 'Full-Stack',
    description: 'Shared packages with separate web, api, and tooling apps.',
    tree: `workspace/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   └── App.tsx
│   │   └── package.json
│   └── api/
│       ├── src/
│       │   └── index.ts
│       └── package.json
├── packages/
│   ├── ui/
│   │   ├── src/
│   │   │   └── Button.tsx
│   │   └── package.json
│   └── shared/
│       ├── src/
│       │   └── types.ts
│       └── package.json
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── README.md`,
  },
  {
    id: 'chrome-ext',
    name: 'Chrome Ext',
    category: 'Frontend',
    description: 'Manifest V3 extension with popup, content script, and worker.',
    tree: `my-extension/
├── public/
│   ├── icons/
│   │   ├── icon-16.png
│   │   ├── icon-48.png
│   │   └── icon-128.png
│   └── manifest.json
├── src/
│   ├── background/
│   │   └── service-worker.ts
│   ├── content/
│   │   └── inject.ts
│   └── popup/
│       ├── index.html
│       └── popup.tsx
├── package.json
├── tsconfig.json
└── README.md`,
  },
  {
    id: 'docs-site',
    name: 'Docs Site',
    category: 'Docs',
    description: 'Structured docs repository with guides, API reference, and assets.',
    tree: `project-docs/
├── docs/
│   ├── getting-started/
│   │   ├── installation.md
│   │   └── quick-start.md
│   ├── guides/
│   │   └── deployment.md
│   ├── api/
│   │   └── reference.md
│   └── assets/
│       └── architecture.png
├── index.md
├── package.json
└── README.md`,
  },
  {
    id: 'tree2dir-sample',
    name: 'tree2dir Sample',
    category: 'Example',
    description: 'The classic sample tree straight from the tree2dir README.',
    tree: `myProject/
├── README.md
├── src/
│   ├── main.js
│   ├── components/
│   │   ├── Header.js
│   │   ├── Footer.js
│   │   └── shared/
│   │       ├── Button.js
│   │       └── Slider.js
│   └── utils/
│       ├── helpers.js
│       └── test/
│           ├── helper.test.js
│           └── mockData.js
├── lib/
│   ├── middleware.js
│   └── database.js
├── tests/
│   ├── main.test.js
│   └── components/
│       ├── Header.test.js
│       └── Footer.test.js
└── package.json`,
  },
];
