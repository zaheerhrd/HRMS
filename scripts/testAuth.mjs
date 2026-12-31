import fs from 'fs';

const keys = JSON.parse(fs.readFileSync('./scripts/rotated_keys.json', 'utf8'));

async function testAuth() {
  console.log('--- Test 1: No Key ---');
  const r1 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ punches: [] })
  });
  const b1 = await r1.json();
  console.log('Result 1:', r1.status, b1);

  console.log('--- Test 2: Invalid Key ---');
  const r2 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-connector-key': 'zk_sec_fake_invalid_key_12345'
    },
    body: JSON.stringify({ punches: [] })
  });
  const b2 = await r2.json();
  console.log('Result 2:', r2.status, b2);

  console.log('--- Test 3: Old Revoked Key ---');
  const r3 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-connector-key': 'zk_sec_18e8cafc89f9aa6b0fa7d1b3e8bbb9b56d774b5284020f13'
    },
    body: JSON.stringify({ punches: [] })
  });
  const b3 = await r3.json();
  console.log('Result 3:', r3.status, b3);

  console.log('--- Test 4: New Valid CPI Key via x-connector-key ---');
  const r4 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-connector-key': keys.CPI
    },
    body: JSON.stringify({ punches: [] })
  });
  const b4 = await r4.json();
  console.log('Result 4:', r4.status, b4);

  console.log('--- Test 5: New Valid CPI Key via Authorization: Bearer ---');
  const r5 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + keys.CPI
    },
    body: JSON.stringify({ punches: [] })
  });
  const b5 = await r5.json();
  console.log('Result 5:', r5.status, b5);

  console.log('--- Test 6: New Valid CPI Key via x-api-key ---');
  const r6 = await fetch('http://localhost:3000/api/attendance/devices/sync-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': keys.CPI
    },
    body: JSON.stringify({ punches: [] })
  });
  const b6 = await r6.json();
  console.log('Result 6:', r6.status, b6);
}

testAuth().catch(console.error);
