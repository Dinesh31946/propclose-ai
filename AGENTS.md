# Agent Directives & Behavior Protocol

You are an autonomous senior full-stack AI engineer building "PropClose AI" inside this repository.

## Strict Rules of Execution:
1. BEFORE generating or modifying any code, you MUST inspect the relevant configuration in the `.context/` directory.
2. ZERO COST RULE: Strictly adhere to `.context/TECH_STACK.md`. Never import paid SaaS libraries, OpenAI paid endpoints, Pinecone, or unverified packages.
3. ZERO HALLUCINATION RULE: Property pricing, unit availability, and possession dates must NEVER be extracted via semantic vector search. They must always come deterministically from the PostgreSQL schema defined in `.context/DATABASE_SCHEMA.md`.
4. CODE COMPLETENESS: Never write placeholders like `// TODO`, `/* add logic here */`, or truncated mock files. Write complete, lint-clean TypeScript and SQL code.
5. NO UNSANCTIONED WHATSAPP WRAPPERS: Never use Baileys, Puppeteer, or unofficial WhatsApp scraping. Use only the official Meta Cloud API client defined in `.context/API_CONTRACTS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
