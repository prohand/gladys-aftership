# AfterShip

Verfolgen Sie in Gladys die Pakete aller Ihrer Versanddienste (DHL, Hermes, DPD, UPS, Amazon… über 1.100 Versanddienste) mit [AfterShip](https://www.aftership.com). Die Integration liest die Sendungen Ihres AfterShip-Kontos, zählt die noch nicht zugestellten, startet Ihre Szenen, wenn ein Paket seinen Status ändert, und zeigt die laufenden Sendungen im Dashboard an.

## Voraussetzungen

- Ein AfterShip-Konto, dessen Tarif die **Tracking-API** enthält (Pro-Tarif oder höher: AfterShip hat sie aus dem kostenlosen und dem Essentials-Tarif entfernt).
- Ein API-Schlüssel: Öffnen Sie in der AfterShip-Verwaltung **Settings > API keys** und erstellen Sie einen Schlüssel.

AfterShip ist ein Onlinedienst: Die Integration benötigt Internet und funktioniert in allen Ländern.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **AfterShip** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

- **API-Schlüssel**: Fügen Sie den in AfterShip erstellten Schlüssel ein.
- **Aktualisierungsintervall**: Wie oft die Sendungen gelesen werden, in Sekunden (Standard 900, also 15 Minuten; 5 Minuten bis 1 Stunde).

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Anzahl der Sendungen des Kontos erscheint unter der Schaltfläche. Zwei weitere Schaltflächen dienen dazu, **eine Sendung zu verfolgen** (Sendungsnummer, optionaler Name, optionaler Code des Versanddienstes: AfterShip erkennt ihn, wenn er leer ist) und **eine Sendung nicht mehr zu verfolgen**.

## Gerät

Fügen Sie im Reiter **Erkennung** das Gerät **AfterShip** hinzu. Es enthält:

- **Nicht zugestellte Sendungen**: die Anzahl der Sendungen, die nicht den Status „Zugestellt“ haben (wie der Sensor von Home Assistant), mit Verlauf;
- einen Zähler pro Status: ausstehend, Info erhalten, unterwegs, in Zustellung, abholbereit, Fehlversuch, Problem, abgelaufen, zugestellt;
- **Letzter Sendungsschritt**: ein Text, der die zuletzt aktualisierte Sendung beschreibt.

## Szenen und Dashboards

**Auslöser** (Karte „AfterShip“ im Szeneneditor):

- **Status einer Sendung geändert**: Eine Sendung hat einen neuen Status. Filtern Sie nach Status (zum Beispiel „In Zustellung“ oder „Abholbereit“) und bei Bedarf nach Sendungsnummer. Variablen: Name der Sendung, Nummer, Versanddienst, Status, vorheriger Status, Meldung des Versanddienstes, voraussichtliche Zustellung, Sendungsverfolgungslink.
- **Neuer Sendungsschritt**: Der Versanddienst hat einen neuen Schritt erfasst. Gleiche Filter; zusätzliche Variablen: Ort und Zeitpunkt des Schritts.

Eine hinzugefügte Sendung löst nichts aus: Nur Änderungen bereits bekannter Sendungen zählen. Eine Änderung während eines Neustarts wird bei der nächsten Aktualisierung gemeldet.

**Aktionen**:

- **Sendung verfolgen**: fügt eine Sendungsnummer hinzu; gibt die AfterShip-Kennung, den Versanddienst und den Status zurück. Eine bereits verfolgte Nummer ist kein Fehler.
- **Sendung nicht mehr verfolgen**: entfernt eine Nummer; gibt die Anzahl der entfernten Sendungen zurück (0, wenn keine).
- **Sendungen aktualisieren**: liest das Konto sofort; gibt die Anzahl der nicht zugestellten, der in Zustellung befindlichen und der abholbereiten Sendungen zurück.

**Widget „Sendungen“**: zwei Live-Zähler (nicht zugestellt, in Zustellung), die Liste der laufenden Sendungen, die dringendsten zuerst (in Zustellung, abholbereit, Fehlversuch, Problem…), mit letztem Schritt, voraussichtlichem Datum und Sendungsverfolgungslink, sowie eine Schaltfläche **Aktualisieren**. Die Option „Zugestellte Sendungen anzeigen“ nimmt sie in die Liste auf.

Beispiel: „Wenn eine Sendung „In Zustellung“ ist, schicke mir eine Nachricht mit `{{triggerEvent.data.title}}`“.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-aftership/issues).

Meldet die Konfiguration „AfterShip lehnt den API-Schlüssel ab“, prüfen Sie den Schlüssel und ob Ihr Tarif die Tracking-API enthält.
