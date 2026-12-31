import fs from 'fs';
import path from 'path';

const keys = JSON.parse(fs.readFileSync('./scripts/rotated_keys.json', 'utf8'));

async function testConnectorAuth(connectorName, compCode, key) {
  const dummyPunch = {
    enrollNumber: '10098',
    deviceUserId: '10098',
    punchTime: new Date().toISOString(),
    recordTime: new Date().toISOString(),
    deviceIp: '192.168.1.14',
    deviceName: 'Plant In',
    companyCode: compCode,
    inOutMode: 0,
    verifyMode: 1
  };

  const res = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-connector-key': key,
      'x-api-key': key,
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify({
      deviceId: null,
      deviceIp: '192.168.1.14',
      deviceName: `${connectorName} Ingestion`,
      companyCode: compCode,
      punches: [dummyPunch]
    })
  });

  const body = await res.json();
  console.log(`[${connectorName}] [${compCode}] Status: ${res.status}, Success: ${body.success}, Inserted: ${body.insertedCount}, Skipped: ${body.skippedCount}`);
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`Failed auth for ${connectorName} ${compCode}: ` + JSON.stringify(body));
  }
}

async function run() {
  console.log('Testing ZKTecoConnector Authentication:');
  await testConnectorAuth('ZKTecoConnector', 'CPI', keys.CPI);
  await testConnectorAuth('ZKTecoConnector', 'GPI', keys.GPI);
  await testConnectorAuth('ZKTecoConnector', 'NEX', keys.NEX);

  console.log('\nTesting ZKDbConnector Authentication:');
  await testConnectorAuth('ZKDbConnector', 'CPI', keys.CPI);
  await testConnectorAuth('ZKDbConnector', 'GPI', keys.GPI);
  await testConnectorAuth('ZKDbConnector', 'NEX', keys.NEX);

  console.log('\nALL CONNECTOR AUTH TESTS PASSED!');
}

run().catch(console.error);
