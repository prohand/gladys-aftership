# AfterShip

Track parcels from all your carriers in [Gladys Assistant](https://gladysassistant.com) with [AfterShip](https://www.aftership.com): a counter of the shipments not delivered (and one per status), scene triggers when a shipment changes status or gets a new checkpoint, scene actions to add, remove or refresh shipments, and a dashboard widget listing the shipments on their way.

_Suivez les colis de tous vos transporteurs avec AfterShip dans Gladys._

Requires an AfterShip account whose plan includes the Tracking API (Pro or higher). Cloud service: works worldwide.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-aftership/issues).

## Install

From Gladys: **Integrations** → external integrations store → **AfterShip** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-aftership · Open in a codespace: https://codespaces.new/prohand/gladys-aftership

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-aftership:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
