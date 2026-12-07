require('dotenv').config();

const fs = require('fs');
const admin = require('firebase-admin');
const mqtt = require('mqtt');

const serviceAccountPath = process.env.SERVICE_ACCOUNT_PATH;
if (!serviceAccountPath || !fs.existsSync(serviceAccountPath)) {
  console.error('SERVICE_ACCOUNT_PATH tidak ditemukan. Salin .env.example ke .env lalu arahkan ke file service account JSON.');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const MQTT_URL = process.env.MQTT_URL || 'mqtt://broker.hivemq.com:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || 'pabrik/lampu';

const client = mqtt.connect(MQTT_URL, {
  clientId: 'bridge-' + Math.random().toString(16).slice(2, 10),
  reconnectPeriod: 3000,
});

const lastSeq = {};
let watching = false;
let initialized = false;

client.on('connect', () => {
  console.log(`[mqtt] connected: ${MQTT_URL}`);
  console.log(`[mqtt] topic: ${MQTT_TOPIC}`);
  watchMixers();
});

client.on('error', (err) => {
  console.error('[mqtt] error:', err.message);
});

function publishLamp(line, mixer, type) {
  const payload = { line, mixer, type, ts: Date.now() };
  client.publish(MQTT_TOPIC, JSON.stringify(payload), { qos: 0 }, (err) => {
    if (err) {
      console.error('[mqtt] publish error:', err.message);
      return;
    }
    console.log('[lampu]', mixer, type);
  });
}

function watchMixers() {
  if (watching) return;
  watching = true;

  db.collection('mixers').onSnapshot((snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'removed') return;

      const key = change.doc.id;
      const data = change.doc.data();
      const sig = data.lampSignal;
      if (!sig || typeof sig.seq === 'undefined') return;

      const prev = lastSeq[key];
      lastSeq[key] = sig.seq;

      if (!initialized) return;
      if (typeof prev !== 'undefined' && prev === sig.seq) return;

      const line = data.line || key.split('-')[0];
      const mixer = data.mixerName || key.split('-').slice(1).join('-');
      publishLamp(line, mixer, sig.type || 'sampling');
    });

    initialized = true;
  }, (err) => {
    console.error('[firestore] listen error:', err.message);
  });
}
