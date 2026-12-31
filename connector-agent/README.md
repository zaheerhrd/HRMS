# Enterprise HRMS - ZKTeco Biometric Site Connector Agent

This is the official, zero-dependency Node.js edge connector agent for integrating on-premise ZKTeco biometric terminals (**CL2010A**, **CL4000A**, **MB460/ID**) and **Fingerprint Attendance System V2011 (version 4.8.0 Build 157, SDK 6.2.5.7)** with the cloud/central HRMS.

---

## 1. Network Topologies Supported

### Location 1 & Location 2 (Direct Network Accessibility)
- Terminals have accessible IP addresses via corporate LAN or Site-to-Site VPN.
- Central HRMS can poll them directly over TCP port `4370`, OR this connector agent can be run locally for added offline disk buffering.

### Location 3 (Behind NAT / Firewall with Local PC)
- Terminals are on a local LAN connected to a local PC running Windows.
- The terminals do **not** have public IP addresses or port forwarding.
- **Solution**: Install this agent on the local PC. The agent reaches the biometric terminals locally on LAN (TCP port 4370) or monitors the local `AttLog.dat` export from V2011, and pushes batches outbound over secure HTTPS to the HRMS server. No inbound ports or firewall holes are needed.

---

## 2. Hardware Compatibility Matrix

| Hardware Model | Transport Protocol | Default Port | Verification Modes | Recommended Setup |
|---|---|---|---|---|
| **CL2010A** | ZK Standalone Socket | 4370 | Fingerprint, RFID, PIN | Polled via LAN TCP 4370 or V2011 `att2000.mdb` |
| **CL4000A** | ZK Standalone Socket | 4370 | Fingerprint, RFID, PIN | Polled via LAN TCP 4370 or V2011 `att2000.mdb` |
| **MB460/ID** | ZK Standalone Socket / ADMS Push | 4370 / HTTP | Face, Fingerprint, RFID, PIN | Polled via LAN TCP 4370 or ADMS Cloud Push |
| **V2011 Software (4.8.0)** | Local File / Database Sync | N/A | All | Agent reads `AttLog.dat` or DB every 30 minutes |

---

## 3. Quick Setup Instructions

1. **Install Node.js (v18+)** on the local Windows PC (from https://nodejs.org).
2. Copy this `connector-agent` folder to `C:\ZKTecoConnector`.
3. In the HRMS web application:
   - Navigate to **Attendance & Time &rarr; Device Integration &rarr; Site Connectors**.
   - Click **Add Site Connector**, select the location (e.g. *Location 3*), and copy the generated **API Key** (`zk_sec_...`).
4. Copy `config.json.example` to `config.json` and configure:
   - `"serverUrl"`: URL of your HRMS (e.g. `https://hrms.yourcompany.com`)
   - `"apiKey"`: The key copied from HRMS.
   - `"syncIntervalMinutes"`: `30` (or your preferred interval).
   - `"devices"`: Local LAN IP addresses of the machines at that location.
5. Double-click `run-agent.bat` to verify the connection and see live logs.
6. Run `install-service.bat` as Administrator to have it run silently in the background whenever Windows starts.

---

## 4. Offline Resilience & Reliability

- **Network Downtime Protection**: If internet connection to the HRMS drops, punches are automatically saved into `punch_buffer.json` on the local disk.
- **Safe Automatic Retries**: Once internet returns, buffered punches are uploaded in batches of 200 without duplicates.
- **Heartbeat Monitoring**: The agent sends a lightweight heartbeat to HRMS every 5 minutes so IT administrators can see real-time online/offline status in the HRMS Dashboard.
