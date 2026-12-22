# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the AfterShip integration, created from the Gladys JavaScript template.
- AfterShip account device: shipments not delivered (like the Home Assistant sensor), one counter per status and the latest shipment update, refreshed at a configurable interval (15 minutes by default) through the AfterShip Tracking API (`2026-07`).
- Scene triggers `shipment_status_changed` and `shipment_checkpoint_added`, filtered by status and tracking number; changes made while the integration was stopped are caught from a snapshot kept in `/data`.
- Scene actions `add_tracking`, `remove_tracking` and `refresh_trackings`, and the matching Configuration screen buttons (with a connection test).
- `shipments` dashboard widget: live counters, the shipments on their way (most urgent first) with their tracking link, and a refresh button.
- Manifest, messages and documentation in English, French, German and Spanish; integration cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).
- `transports` set to `cloud` only: AfterShip is an online service.

### Removed

- Template example code: demo devices (weather station, switch, light, plug, motion sensor, camera), the Open-Meteo driver, their manifest entries, tests and documentation.

[Unreleased]: https://github.com/prohand/gladys-aftership/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-aftership/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-aftership/releases/tag/v1.1.0
