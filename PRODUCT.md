# Chaski · Product Context

## Register
`product`

## Product Purpose
Chaski is an internal developer portal and DevSecOps operations platform built on Backstage. It gives engineering teams a single place to scaffold standardized services, govern GitHub repositories, inspect pipeline quality gates and signed security evidence, monitor deployments and DORA delivery metrics, and run bounded remediation or maintenance operations.

## Users
- **Developer (`developer`)**: Scaffolds microservices, APIs, and functions from templates, checks repository protection, reviews pipeline runs and quality gates, and applies bounded fix proposals via draft PRs.
- **Operator (`operator`)**: Oversees repository governance, pipeline execution, incident recovery, evidence retention/holds, manifest validation, sequential maintenance campaigns, and local credential rotation.
- **Approver (`approver`)**: Reviews and approves environment promotions with separation of duties.
- **Viewer (`viewer`)**: Reads catalog documentation and permitted service metadata without mutating resources.

## Brand & Tone
- **Voice**: Calm, direct, empathetic, technical Spanish. Speaks like a dependable engineering colleague, not a marketing landing page or an academic lab demo.
- **Principles**:
  1. **Finished tool, not a presentation**: Every screen serves real daily engineering work. Internal test scripts, lab caveats, or boilerplate instructions never belong in primary copy.
  2. **Earned familiarity**: Standard product patterns (clean tables, predictable forms, clear status badges, accessible buttons) outperform decorative novelty.
  3. **Honest provenance**: Real execution results (`REAL_LOCAL`) and optional simulation sandboxes (`SIMULATED`) are always clearly separated and explicitly labeled, without letting demo tools crowd out real operations.
  4. **Empathy in every state**: Loading, empty, error, and disabled states explain what is happening and what the user can do next.

## Anti-References
- Generic SaaS marketing heroes ("Dale vida a tu proxima idea") placed above an engineering console.
- Unstyled native browser buttons, inputs, selects, or raw JSON textareas floating inside a themed portal.
- Walls of repetitive cards dumping raw UUIDs and git SHAs without hierarchy or filtering.
- Unedited Backstage boilerplate ("My Company Catalog", "Welcome to Backstage!").
- Decorative side-stripe or top-stripe card accents, pulsing SVG beacons, glassmorphism, or gradient text.
