# Diagram policy

Choose the diagram that explains the fact; do not require every type. Read the relevant section of [diagram-examples.md](diagram-examples.md) when authoring a diagram; examples are fictional, not project contracts.

| Purpose | Mermaid |
| --- | --- |
| Processing, decisions, pipelines | `flowchart` |
| Calls/messages over time | `sequenceDiagram` |
| Types and relationships | `classDiagram` |
| Activity across roles | `flowchart` with `subgraph` lanes, labeled as a UML Activity approximation |
| Lifecycle / transitions | `stateDiagram-v2` |
| Database entities | `erDiagram` |
| Architecture boundaries (context/container/component) | `flowchart` per C4 level; native C4 syntax only after checking target viewer support |

Mermaid syntax does not certify ISO 5807 or UML conformance; label approximations as such.

## Quality rules
- One purpose and one detail level per diagram; at most ~10-15 nodes. Split by domain, flow or level and link between them.
- Use names that match code symbols; explain aliases.
- Label every decision branch, including error/default. No unexplained dead ends (this applies to decisions, not every leaf).
- Keep arrow meaning consistent (sync call, async message, data read/write); add a legend when ambiguous.
- When a sequence diagram is useful, show observed failure paths (`alt`/`opt`/`loop`). Do not invent timeouts or retries; mark unknown handling.
- Link owned nodes to detail pages. Flowcharts: `click NodeId href "#doc=modules/<slug>.md"`. Other diagram types: use adjacent Markdown links, never flowchart-only commands. Linked pages must exist.
- Keep diagrams consistent with text and other views: validation order, lifecycle edges, cardinalities and async boundaries must agree with source. Do not infer a guarantee from an omitted branch.
- Native C4: Context shows actors/external systems; Container shows deployable units; Component shows internals of one container; Code is optional and can use class diagrams. Never require all four.
- Diagram click links depend on viewer security and routing. Keep adjacent Markdown links available; do not loosen security settings to enable clicks. In plain Markdown use page-relative paths; use #doc= routing only for the toolkit viewer.
- Rendering the HTML does not prove the diagram is correct; check labels, branches, links and source evidence.
