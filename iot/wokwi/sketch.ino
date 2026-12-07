#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const char* MQTT_HOST = "broker.hivemq.com";
const int MQTT_PORT = 1883;
const char* MQTT_TOPIC = "pabrik/lampu";

const int NUM_MIXERS = 13;
const char* MIXERS[NUM_MIXERS] = {
  "MD 01", "MD 02", "ME 03", "ME 04", "MPD", "MPE", "MF",
  "MB 02", "MC 01", "MC 02", "MC 03", "MPC 01", "MPC 02"
};
const int LED_PINS[NUM_MIXERS] = {
  4, 13, 14, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33
};

const unsigned long LAMP_ON_MS = 5000;
unsigned long lampOffAt[NUM_MIXERS] = {0};

WiFiClient espClient;
PubSubClient client(espClient);

int findMixer(const char* name) {
  for (int i = 0; i < NUM_MIXERS; i++) {
    if (strcmp(MIXERS[i], name) == 0) return i;
  }
  return -1;
}

void onMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) return;

  const char* mixer = doc["mixer"] | "";
  int idx = findMixer(mixer);
  if (idx < 0) return;

  digitalWrite(LED_PINS[idx], HIGH);
  lampOffAt[idx] = millis() + LAMP_ON_MS;
  Serial.print("Lampu ON: ");
  Serial.println(mixer);
}

void reconnect() {
  while (!client.connected()) {
    String clientId = "esp32-lampu-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    if (client.connect(clientId.c_str())) {
      client.subscribe(MQTT_TOPIC);
      Serial.println("MQTT connected");
    } else {
      Serial.print("MQTT retry: ");
      Serial.println(client.state());
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < NUM_MIXERS; i++) {
    pinMode(LED_PINS[i], OUTPUT);
    digitalWrite(LED_PINS[i], LOW);
  }

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  client.setServer(MQTT_HOST, MQTT_PORT);
  client.setCallback(onMessage);
}

void loop() {
  if (!client.connected()) reconnect();
  client.loop();

  unsigned long now = millis();
  for (int i = 0; i < NUM_MIXERS; i++) {
    if (lampOffAt[i] != 0 && now >= lampOffAt[i]) {
      lampOffAt[i] = 0;
      digitalWrite(LED_PINS[i], LOW);
    }
  }
}
