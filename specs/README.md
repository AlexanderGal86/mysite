# Specs

Все планировочные документы проекта; код появится только после `kickoff-branch`.

- `state.yaml` — сессионная кабина: активный поток, следующий навык, handoff.
- `planning-status.yaml` — статусы навыков планирования; `planning-context.yaml` — краткий контекст от `elaborate-spec`.
- `release-plan.yaml` — эпики релиза; `execution-status.yaml` — статусы эпиков, историй и задач.
- `product/` — `VISION_LATEST.yaml`, `SCOPE_LATEST.yaml`, `GLOSSARY_LATEST.yaml`; `PLAN-AUDIT_LATEST.md` — аудит плана (READY/NOT READY).
- `epics/e01-landing-page/` — капсула эпика e01: `epic.yaml`, пять спецификаций историй и пять `*-tasks.yaml`; `epics/archive/` — завершённые эпики.
- `tech-architecture/` — `tech-stack.md` и пустые шаблоны планов (security, test, design, refactor, impact); `adr/` — архитектурные решения.
- `verifications/` — доказательства проверок историй (`eNNsYY-verify.yaml`); `bugs/registry.yaml` — реестр дефектов.
