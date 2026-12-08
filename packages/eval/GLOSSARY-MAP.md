# Glossary map

Each skill is a context. Its glossary ships inside the skill, because the agent reads it at runtime. Its Decision records stay in this repo, under `docs/decision-records/<skill>/`, because the installer ships every file in a skill folder. Records that span the whole repo sit directly in `docs/decision-records/`.

## Contexts

- **Drive**: how an Orchestrator runs a Workflow with the Operator and Subagents. Glossary: [skills/drive/GLOSSARY.md](./skills/drive/GLOSSARY.md). Records: [docs/decision-records/drive/](./docs/decision-records/drive/).
- **Learnings**: how every skill records what went wrong and files it upstream. Glossary: [skills/learnings/GLOSSARY.md](./skills/learnings/GLOSSARY.md). Records: [docs/decision-records/drive/0008-learnings-move-to-the-learnings-skill.md](./docs/decision-records/drive/0008-learnings-move-to-the-learnings-skill.md).
- **Refine**: how a Refiner turns a Source into a ticket through four Phases and an optional fifth on vanilla infrastructure skills. Glossary: [skills/refine/GLOSSARY.md](./skills/refine/GLOSSARY.md). Records: [docs/decision-records/refine/](./docs/decision-records/refine/).

A skill with no glossary and no records has no row. Add one when its first term or decision settles.
