# Glossary

Ticket authors write in Portuguese; code is in English. This table is the
bridge.

| Term (pt-BR) | Meaning | In code |
| ------------ | ------- | ------- |
| Ministério | A team that serves at services: louvor, mídia… | `Ministry` (`packages/core/src/types.ts`) |
| Função | A role in a ministry, with how many people each service needs | `Role` (`needed`) |
| Voluntário | A person who serves in one or more roles. Only id and first name | `Volunteer` |
| Culto | A service on a day and time | `Service` (`date` YYYY-MM-DD, `time` HH:MM) |
| Vaga | One person-sized place: a role at a service | `Seat` |
| Escala | The assignments of a service or a month | `Assignment[]`, `Proposal` |
| Proposta | A schedule the optimizer built, not saved yet | `Proposal` |
| Travar | The leader fixes an assignment; the optimizer keeps it | `locked` (H6) |
| Ausência / indisponibilidade | A day someone said **in advance** they cannot serve | `Unavailability` |
| Falta | Someone was scheduled and **did not come** — known only after the service | `AttendanceRecord` (`status: "absent"`) |
| Limite do mês | Maximum services per person per month | `Ministry.monthlyLimit`, `Volunteer.monthlyLimit` (H4) |
| Combinação | Two roles one person may hold at one service (voz + violão) | `Ministry.allowedCombos` (H5) |
| Carga | Services a person serves in the plan | `metrics.load` |
| Disponibilidade (capacidade) | Planned services a person could serve at | `metrics.capacity` |
| Rodízio justo | Each person's share (carga ÷ disponibilidade) as even as possible | S2 |
| Parceria | Two people who served at the same service | — (analysis, planned) |
| Líder | Who builds the schedule and sees attendance | church-ops leader token |
