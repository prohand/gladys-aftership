# AfterShip

Track the parcels of all your carriers (USPS, UPS, FedEx, DHL, Royal Mail, Amazon… more than 1,100 carriers) in Gladys with [AfterShip](https://www.aftership.com). The integration reads the shipments of your AfterShip account, counts those not delivered yet, starts your scenes when a parcel changes status and shows the shipments on their way on the dashboard.

## Requirements

- An AfterShip account whose plan includes the **Tracking API** (Pro plan or higher: AfterShip removed it from the free and Essentials plans).
- An API key: in the AfterShip admin, open **Settings > API keys** and create a key.

AfterShip is an online service: the integration needs Internet access and works in every country.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **AfterShip** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

- **API key**: paste the key created in AfterShip.
- **Refresh interval**: how often the shipments are read, in seconds (900 by default, i.e. 15 minutes; 5 minutes to 1 hour).

Save, then click **Test the connection**: the number of shipments of the account shows under the button. Two more buttons **track a shipment** (tracking number, optional name, optional carrier code: AfterShip detects it when empty) and **stop tracking a shipment**.

## Device

In the **Discovery** tab, add the **AfterShip** device. It carries:

- **Shipments not delivered**: the number of shipments not in the "Delivered" status (like the Home Assistant sensor), with history;
- one counter per status: pending, info received, in transit, out for delivery, to pick up, attempt failed, exception, expired, delivered;
- **Latest shipment update**: a text describing the most recently updated shipment.

## Scenes and dashboards

**Triggers** ("AfterShip" card of the scene editor):

- **Shipment status changed**: a shipment moved to a new status. Filter by status (for example "Out for delivery" or "To pick up") and, if needed, by tracking number. Variables: shipment name, number, carrier, status, previous status, carrier message, expected delivery, tracking link.
- **New shipment update**: the carrier recorded a new checkpoint. Same filters; extra variables: checkpoint location and time.

An added shipment triggers nothing: only the changes of the shipments already known count. A change that happened during a restart is still reported at the next refresh.

**Actions**:

- **Track a shipment**: adds a tracking number; returns the AfterShip id, the carrier and the status. A number already tracked is not an error.
- **Stop tracking a shipment**: removes a number; returns the number of shipments removed (0 when none).
- **Refresh the shipments**: reads the account at once; returns the number of shipments not delivered, out for delivery and to pick up.

**"Shipments" widget**: two live counters (not delivered, out for delivery), the list of the shipments on their way, the most urgent first (out for delivery, to pick up, attempt failed, exception…), with their latest checkpoint, expected date and tracking link, and a **Refresh** button. The "Show delivered shipments" option adds them to the list.

Example: "when a shipment moves to Out for delivery, send me a message with `{{triggerEvent.data.title}}`".

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-aftership/issues).

If the configuration says "AfterShip refused the API key", check the key and that your plan includes the Tracking API.
