# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
El prototipo todavía no tiene releases: lo nuevo vive en Unreleased.

## [Unreleased]

### Added

- Specs de la fase F0: outcome, arquitectura, reglas de negocio, contrato con prefijo explícito `/api/v1` (REST y `GET /api/v1/ws`), criterios de aceptación, modelo de datos y AI Development Log.
- `GET /api/v1/health` queda en el contrato con el cuerpo plano del PR #28: `200` si Postgres responde y `503` si no.
- Interruptores de datos simulados alineados con el PR #30: `MAPS_PROVIDER`, `PAYMENTS_PROVIDER`, `EMAIL_PROVIDER`, `VITE_USE_MOCKS` y `EXPO_PUBLIC_USE_MOCKS`. La guía de claves es `docs/api-keys-setup.md`.
- Mocks JSON en `docs/mocks/` para que web y móvil construyan sin la API, incluido el recorrido de Ciudad de Panamá.
- Diagrama de arquitectura original en `docs/architecture/`.
- `AGENTS.md`, un skill por rol y plantillas de issue y de PR.
- Identidad de marca en `branding/` (logo, avatar, tokens y guía).
