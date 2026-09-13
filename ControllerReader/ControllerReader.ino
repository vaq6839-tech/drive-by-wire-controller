#include <Adafruit_MCP4728.h>
#include <Bluepad32.h>
#include <Wire.h>

// --- DAC INSTANCES ---
Adafruit_MCP4728 mcpPedals;
Adafruit_MCP4728 mcpSteer;

// Define the second I2C bus for Steering
TwoWire WireSteer = TwoWire(1); 

ControllerPtr myControllers[BP32_MAX_GAMEPADS];

// --- RELAY CONFIGURATION (Pins 42 down to 37) ---
const int relayPins[6] = {42, 41, 40, 39, 38, 37};
bool autonomousMode = false; // Tracks if DACs are controlling the car
bool lastRbState = false;    // Tracks previous bumper state to prevent rapid toggling

// --- YOUR CALIBRATED TARGETS (DO NOT CHANGE) ---
int accA_Idle = 372, accA_Max = 1746; // 0.43V to 1.98V
int accB_Idle = 710, accB_Max = 3475; // 0.79V to 3.9V
int brkA_Idle = 3112, brkA_Max = 1860; // 3.52V down to 2.09
int brkB_Idle = 1360, brkB_Max = 2675; // 1.53V to 3V

// --- STEERING TARGETS (5V Supply) ---
int strA_Center = 2230; // 2.50V
int strA_Left   = 993;  // 1.11V
int strA_Right  = 3650; // 4.10V

int strB_Center = 2273; // 2.57V
int strB_Left   = 3539; // 4.00V
int strB_Right  = 979;  // 1.11V

void setIdle() {
  // Reset Pedals
  mcpPedals.setChannelValue(MCP4728_CHANNEL_A, accA_Idle); // Black
  mcpPedals.setChannelValue(MCP4728_CHANNEL_B, accB_Idle); // Orange
  mcpPedals.setChannelValue(MCP4728_CHANNEL_C, brkA_Idle); // White
  mcpPedals.setChannelValue(MCP4728_CHANNEL_D, brkB_Idle); // Purple

  // Reset Steering to Centered
  mcpSteer.setChannelValue(MCP4728_CHANNEL_A, strA_Center); // Blue Wire (Sig A)
  mcpSteer.setChannelValue(MCP4728_CHANNEL_B, strB_Center); // Gray Wire (Sig B)
}

void onConnectedController(ControllerPtr ctl) {
  if (myControllers[0] == nullptr) {
     Serial.println("CALLBACK: Xbox Controller connected!");
      myControllers[0] = ctl;
  }
}

void onDisconnectedController(ControllerPtr ctl) {
  myControllers[0] = nullptr;
  setIdle(); 
  
  // SAFETY FALLBACK: Instantly drop back to manual mode if controller dies
  autonomousMode = false;
  for (int i = 0; i < 6; i++) {
      digitalWrite(relayPins[i], HIGH); 
  }
  
  Serial.println("CALLBACK: Controller lost - Resetting to Safe Idle & Manual Mode");
}

void processGamepad(ControllerPtr ctl) {
  // 1. Read Inputs
  int rt = ctl->throttle(); // Gas (0 to 1023)
  int lt = ctl->brake();    // Brake (0 to 1023)
  uint8_t dpad = ctl->dpad(); 
  bool currentRbState = ctl->r1(); // Read Right Bumper

  // 2. Relay Toggle Logic (Edge Detection)
  // Only trigger when the bumper goes from NOT pressed to PRESSED
  if (currentRbState && !lastRbState) {
      autonomousMode = !autonomousMode; // Flip the mode state
      
      // Update all 6 relays
      // Active LOW: If autonomousMode is true, send LOW to engage relays.
      for (int i = 0; i < 6; i++) {
          digitalWrite(relayPins[i], autonomousMode ? LOW : HIGH);
      }
      
      Serial.print("MODE SWITCH: ");
      Serial.println(autonomousMode ? "AUTONOMOUS (Relays ON)" : "MANUAL (Relays OFF)");
  }
  lastRbState = currentRbState; // Save current state for the next loop

  // 3. Map Pedal Values
  int vAccA = map(rt, 0, 1023, accA_Idle, accA_Max);
  int vAccB = map(rt, 0, 1023, accB_Idle, accB_Max);
  int vBrkA = map(lt, 0, 1023, brkA_Idle, brkA_Max);
  int vBrkB = map(lt, 0, 1023, brkB_Idle, brkB_Max);

  // 4. Determine Steering Values based on D-Pad state
  int vStrA = strA_Center;
  int vStrB = strB_Center;

  if (dpad & 0x08) { 
      // DPAD LEFT is pressed
      vStrA = strA_Left;
      vStrB = strB_Left;
  } else if (dpad & 0x04) { 
      // DPAD RIGHT is pressed
      vStrA = strA_Right;
      vStrB = strB_Right;
  }

  // 5. Write to Pedal DAC (Bus 0: Pins 8,9)
  mcpPedals.setChannelValue(MCP4728_CHANNEL_A, vAccA);
  mcpPedals.setChannelValue(MCP4728_CHANNEL_B, vAccB);
  mcpPedals.setChannelValue(MCP4728_CHANNEL_C, vBrkA);
  mcpPedals.setChannelValue(MCP4728_CHANNEL_D, vBrkB);

  // 6. Write to Steering DAC (Bus 1: Pins 10,11)
  mcpSteer.setChannelValue(MCP4728_CHANNEL_A, vStrA);
  mcpSteer.setChannelValue(MCP4728_CHANNEL_B, vStrB);

  // 7. Output to Serial Plotter
  Serial.print("Acc_A:"); Serial.print(vAccA * 5.0 / 4095.0); Serial.print(",");
  Serial.print("Brk_A:"); Serial.print(vBrkA * 5.0 / 4095.0); Serial.print(",");
  Serial.print("Steer_A:"); Serial.print(vStrA * 5.0 / 4095.0); Serial.print(",");
  Serial.print("Steer_B:"); Serial.println(vStrB * 5.0 / 4095.0);
}

void setup() {
  Serial.begin(115200);
  
  // Setup Relays (Must be done first for safety)
  for (int i = 0; i < 6; i++) {
      pinMode(relayPins[i], OUTPUT);
      digitalWrite(relayPins[i], HIGH); // Start in Manual Mode (Relays OFF)
  }

  // Setup Bus 0 (Pedals) - SDA=8, SCL=9
  Wire.begin(8, 9); 
  if (!mcpPedals.begin(0x60, &Wire)) {
    Serial.println("Pedal MCP4728 Not Found on Pins 8/9!");
  }

  // Setup Bus 1 (Steering) - SDA=10, SCL=11
  WireSteer.begin(10, 11);
  if (!mcpSteer.begin(0x60, &WireSteer)) {
    Serial.println("Steering MCP4728 Not Found on Pins 10/11!");
  }

  setIdle();
  
  BP32.setup(&onConnectedController, &onDisconnectedController);
  BP32.forgetBluetoothKeys(); 
  
  Serial.println("Dual DAC System Ready. RT=Gas, LT=Brake, D-Pad=Steer, RB=Toggle Mode.");
}

void loop() {
  bool dataUpdated = BP32.update(); 
  if (dataUpdated && myControllers[0] && myControllers[0]->isConnected()) {
    processGamepad(myControllers[0]);
  }
  delay(10);
}