// Drive-by-wire controller firmware for the rev 1 PCB.
// Based on ControllerReader.ino. Same controls, new pin map, and hardware failsafes.
//
// Arduino settings: Bluepad32 ESP32-S3 board, "USB CDC On Boot: Enabled", PSRAM: Disabled.

#include <Adafruit_MCP4728.h>
#include <Bluepad32.h>
#include <Wire.h>

// --- PIN MAP (rev 1 PCB) ---
const int PIN_RLY_ACC = 4;      // K1, active HIGH
const int PIN_RLY_BRK = 5;      // K2, active HIGH
const int PIN_RLY_STR = 6;      // K3, active HIGH
const int PIN_WDT_KICK = 7;     // each rising edge restarts the ~100 ms hardware timer
const int PIN_COIL_SENSE = 15;  // HIGH = E-stop closed AND watchdog running
const int PIN_LED = 16;
const int relayPins[3] = {PIN_RLY_ACC, PIN_RLY_BRK, PIN_RLY_STR};

// --- TIMING ---
// Some controllers only send data when an input changes, so silence is not proof of a fault.
// After this long without data the gas goes to idle. Brake and steering hold, because
// dropping to manual here would let go of a brake the operator is still holding.
const uint32_t STALE_GAS_MS = 1000;
const uint32_t LOOP_GAP_MS = 80;     // loop stalled this long -> manual
const uint32_t COIL_SETTLE_MS = 20;  // relay power must be good this long before engaging
const int BRAKE_OVER_GAS = 40;       // brake trigger above this forces gas to idle
const int TRIGGER_RELEASED = 20;     // both triggers must be below this to engage

// --- CALIBRATION, in millivolts ---
// The DACs use their internal 2.048 V reference with gain 2: full scale 4.096 V, 1 count = 1 mV.
// These are the voltages from the original build. MEASURE every channel at TP6-TP11
// and correct the numbers before connecting the car.
const int accA_Idle = 430, accA_Max = 1980;
const int accB_Idle = 790, accB_Max = 3900;
const int brkA_Idle = 3520, brkA_Max = 2090;
const int brkB_Idle = 1530, brkB_Max = 3000;
const int strA_Center = 2500, strA_Left = 1110, strA_Right = 4095;  // target 4.10 V, DAC limit 4.095 V
const int strB_Center = 2570, strB_Left = 4000, strB_Right = 1110;

Adafruit_MCP4728 mcpPedals;
Adafruit_MCP4728 mcpSteer;
TwoWire WireSteer = TwoWire(1);

ControllerPtr myController = nullptr;
bool dacsOk = false;
bool autonomousMode = false;
bool lastRbState = false;
bool gasCut = false;
uint32_t lastPacketMs = 0, lastLoopMs = 0, coilGoodSinceMs = 0, lastPlotMs = 0;

bool writeDac(Adafruit_MCP4728 &dac, MCP4728_channel_t ch, int mv) {
  return dac.setChannelValue(ch, constrain(mv, 0, 4095), MCP4728_VREF_INTERNAL, MCP4728_GAIN_2X);
}

bool writePedals(int accA, int accB, int brkA, int brkB) {
  bool ok = writeDac(mcpPedals, MCP4728_CHANNEL_A, accA);
  ok &= writeDac(mcpPedals, MCP4728_CHANNEL_B, accB);
  ok &= writeDac(mcpPedals, MCP4728_CHANNEL_C, brkA);
  ok &= writeDac(mcpPedals, MCP4728_CHANNEL_D, brkB);
  return ok;
}

bool writeSteering(int a, int b) {
  bool ok = writeDac(mcpSteer, MCP4728_CHANNEL_A, a);
  ok &= writeDac(mcpSteer, MCP4728_CHANNEL_B, b);
  return ok;
}

bool setIdle() {
  bool ok = writePedals(accA_Idle, accB_Idle, brkA_Idle, brkB_Idle);
  ok &= writeSteering(strA_Center, strB_Center);
  return ok;
}

// Relays drop FIRST, so the car is back on its own sensors before the DACs move.
void goManual(const char *why) {
  for (int p : relayPins) digitalWrite(p, LOW);
  if (autonomousMode) {
    Serial.print("MANUAL: ");
    Serial.println(why);
  }
  autonomousMode = false;
  if (dacsOk) setIdle();
}

bool coilPowerGood() {
  return coilGoodSinceMs != 0 && millis() - coilGoodSinceMs >= COIL_SETTLE_MS;
}

void tryEngage(int rt, int lt) {
  const char *refuse = nullptr;
  if (!dacsOk) refuse = "a DAC is missing";
  else if (!coilPowerGood()) refuse = "E-stop open or watchdog not running";
  else if (rt > TRIGGER_RELEASED || lt > TRIGGER_RELEASED) refuse = "release both triggers first";
  else if (!setIdle()) refuse = "DAC write failed";
  if (refuse) {
    Serial.print("REFUSED: ");
    Serial.println(refuse);
    return;
  }
  delay(5);  // let the outputs settle at idle before the car sees them
  for (int p : relayPins) digitalWrite(p, HIGH);
  autonomousMode = true;
  gasCut = false;
  Serial.println("AUTONOMOUS");
}

void onConnectedController(ControllerPtr ctl) {
  if (myController == nullptr) {
    myController = ctl;
    lastRbState = true;  // a bumper already held while connecting must not engage
    Serial.println("Controller connected");
  }
}

void onDisconnectedController(ControllerPtr ctl) {
  if (ctl != myController) return;
  myController = nullptr;
  goManual("controller lost");
}

void processGamepad(ControllerPtr ctl) {
  int rt = ctl->throttle();  // 0 to 1023
  int lt = ctl->brake();     // 0 to 1023
  uint8_t dpad = ctl->dpad();

  bool rb = ctl->r1();
  if (rb && !lastRbState) {
    if (autonomousMode) goManual("driver request");
    else tryEngage(rt, lt);
  }
  lastRbState = rb;

  if (!autonomousMode) return;

  if (lt > BRAKE_OVER_GAS) rt = 0;  // brake always wins

  int vStrA = strA_Center, vStrB = strB_Center;
  if (dpad & 0x08) {
    vStrA = strA_Left;
    vStrB = strB_Left;
  } else if (dpad & 0x04) {
    vStrA = strA_Right;
    vStrB = strB_Right;
  }

  int vAccA = map(rt, 0, 1023, accA_Idle, accA_Max);
  int vAccB = map(rt, 0, 1023, accB_Idle, accB_Max);
  int vBrkA = map(lt, 0, 1023, brkA_Idle, brkA_Max);
  int vBrkB = map(lt, 0, 1023, brkB_Idle, brkB_Max);

  bool ok = writePedals(vAccA, vAccB, vBrkA, vBrkB);
  ok &= writeSteering(vStrA, vStrB);
  if (!ok) {
    dacsOk = false;  // locked out until reset
    goManual("DAC write failed");
    return;
  }

  if (millis() - lastPlotMs >= 50) {
    lastPlotMs = millis();
    Serial.printf("Acc_A:%.3f,Brk_A:%.3f,Steer_A:%.3f,Steer_B:%.3f\n",
                  vAccA / 1000.0, vBrkA / 1000.0, vStrA / 1000.0, vStrB / 1000.0);
  }
}

void setup() {
  // Relays first. Hardware pull-downs already hold them off during reset.
  for (int p : relayPins) {
    digitalWrite(p, LOW);
    pinMode(p, OUTPUT);
  }
  pinMode(PIN_WDT_KICK, OUTPUT);
  digitalWrite(PIN_WDT_KICK, LOW);
  pinMode(PIN_COIL_SENSE, INPUT);
  pinMode(PIN_LED, OUTPUT);

  Serial.begin(115200);
  Serial.setTxTimeoutMs(0);  // never let a missing USB host stall the loop

  Wire.begin(8, 9);
  Wire.setTimeOut(10);
  WireSteer.begin(10, 11);
  WireSteer.setTimeOut(10);
  bool pedals = mcpPedals.begin(0x60, &Wire);
  bool steer = mcpSteer.begin(0x60, &WireSteer);
  if (!pedals) Serial.println("Pedal DAC (U6) not found. Is 12 V connected?");
  if (!steer) Serial.println("Steering DAC (U7) not found. Is 12 V connected?");
  dacsOk = pedals && steer && setIdle();
  if (!dacsOk) Serial.println("LOCKED IN MANUAL MODE. Fix the DAC and reset.");

  BP32.setup(&onConnectedController, &onDisconnectedController);
  BP32.forgetBluetoothKeys();
  lastLoopMs = millis();
  Serial.println("Ready. RT=Gas, LT=Brake, D-Pad=Steer, RB=Toggle mode.");
}

void loop() {
  uint32_t now = millis();
  if (now - lastLoopMs > LOOP_GAP_MS) goManual("firmware stalled");
  lastLoopMs = now;

  // Kicked only here, so any hang stops the pulses and the hardware drops the relays.
  digitalWrite(PIN_WDT_KICK, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_WDT_KICK, LOW);

  if (digitalRead(PIN_COIL_SENSE)) {
    if (coilGoodSinceMs == 0) coilGoodSinceMs = now ? now : 1;
  } else {
    coilGoodSinceMs = 0;
    // Releasing the E-stop must never put the car back under remote control by itself.
    if (autonomousMode) goManual("E-stop or watchdog opened relay power");
  }

  bool updated = BP32.update();
  if (updated && myController && myController->isConnected()) {
    lastPacketMs = millis();
    gasCut = false;
    processGamepad(myController);
  }
  if (autonomousMode && !gasCut && millis() - lastPacketMs > STALE_GAS_MS) {
    gasCut = true;
    bool ok = writeDac(mcpPedals, MCP4728_CHANNEL_A, accA_Idle);
    ok &= writeDac(mcpPedals, MCP4728_CHANNEL_B, accB_Idle);
    if (!ok) {
      dacsOk = false;
      goManual("DAC write failed");
    }
  }

  digitalWrite(PIN_LED, autonomousMode ? HIGH : (dacsOk ? (now / 500) % 2 : (now / 100) % 2));
  delay(10);
}
