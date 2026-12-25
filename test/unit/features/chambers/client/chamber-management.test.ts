import assert from "node:assert/strict";
import test from "node:test";
import {
  countChambersByStatus,
  filterChambersByStatus,
  formatMqttTopic,
  generateDevicePassword,
  hasEditChamberChanges,
  nextSuggestedChamber,
  validateCreateChamberForm,
  validateEditChamberForm,
  type ChamberSummaryItem,
  type CreateChamberInput,
  type EditChamberInitial,
  type EditChamberInput,
} from "../../../../../src/features/chambers/client/chamber-management.ts";

const sampleChambers: ChamberSummaryItem[] = [
  {
    id: "1",
    code: "CH-01",
    name: "Chamber 1",
    description: null,
    isActive: true,
    deviceId: "esp32-001",
    deviceName: "Alat 1",
    isOnline: true,
    activeBatchId: "BT-20261106-01",
    hasData: true,
  },
  {
    id: "2",
    code: "CH-02",
    name: "Chamber 2",
    description: null,
    isActive: true,
    deviceId: null,
    deviceName: null,
    isOnline: false,
    activeBatchId: null,
    hasData: false,
  },
];

test("countChambersByStatus dan filterChambersByStatus menghitung dan menyaring dengan benar", () => {
  assert.deepEqual(countChambersByStatus(sampleChambers), {
    all: 2,
    online: 1,
    offline: 1,
  });
  assert.equal(filterChambersByStatus(sampleChambers, "all").length, 2);
  assert.deepEqual(
    filterChambersByStatus(sampleChambers, "online").map((c) => c.code),
    ["CH-01"],
  );
  assert.deepEqual(
    filterChambersByStatus(sampleChambers, "offline").map((c) => c.code),
    ["CH-02"],
  );
});

test("nextSuggestedChamber memilih nomor berikutnya yang belum terpakai", () => {
  assert.deepEqual(nextSuggestedChamber(["CH-01", "CH-02"]), {
    code: "CH-03",
    name: "Chamber 3",
    mqttDeviceId: "esp32-003",
  });
  assert.deepEqual(nextSuggestedChamber(["ch-01", "CH-03"]), {
    code: "CH-02",
    name: "Chamber 2",
    mqttDeviceId: "esp32-002",
  });
});

test("formatMqttTopic dan generateDevicePassword menghasilkan format yang aman", () => {
  assert.equal(formatMqttTopic("esp32-003"), "esniffer/esp32-003/telemetry");
  assert.equal(formatMqttTopic("  "), "—");
  assert.equal(formatMqttTopic(null), "—");

  const p1 = generateDevicePassword(16);
  const p2 = generateDevicePassword(16);
  assert.equal(p1.length, 16);
  assert.match(p1, /^[A-Za-z0-9]+$/);
  assert.notEqual(p1, p2);
});

test("validateCreateChamberForm memeriksa kode, nama, dan perangkat sesuai mode", () => {
  const validNew: CreateChamberInput = {
    code: "CH-03",
    name: "Chamber 3",
    description: "",
    isActive: true,
    deviceMode: "new",
    newMqttDeviceId: "esp32-003",
    newDeviceName: "",
    newDevicePassword: "securePassword123",
    selectedDeviceId: "",
  };
  assert.deepEqual(validateCreateChamberForm(validNew), {});

  const badCode = validateCreateChamberForm({ ...validNew, code: "CH 03!" });
  assert.equal(badCode.code, "chambers.error.codeFormat");

  const badPassword = validateCreateChamberForm({
    ...validNew,
    newDevicePassword: "123",
  });
  assert.equal(badPassword.newDevicePassword, "chambers.error.passwordMin");

  const skipMode = validateCreateChamberForm({
    ...validNew,
    deviceMode: "none",
    newMqttDeviceId: "",
    newDevicePassword: "",
  });
  assert.deepEqual(skipMode, {});

  const existingEmpty = validateCreateChamberForm({
    ...validNew,
    deviceMode: "existing",
    selectedDeviceId: "",
  });
  assert.equal(existingEmpty.selectedDeviceId, "chambers.error.deviceRequired");
});

test("validateEditChamberForm dan hasEditChamberChanges mendeteksi perubahan dengan tepat", () => {
  const initial: EditChamberInitial = {
    name: "Chamber 1",
    description: "Ruang utama",
    isActive: true,
    currentDeviceName: "Alat chamber 1",
    hasDevice: true,
  };
  const current: EditChamberInput = {
    name: "Chamber 1",
    description: "Ruang utama",
    isActive: true,
    deviceMode: "keep",
    currentDeviceName: "Alat chamber 1",
    replaceSource: "existing",
    selectedDeviceId: "",
    newMqttDeviceId: "",
    newDeviceName: "",
    newDevicePassword: "",
  };

  assert.equal(hasEditChamberChanges(initial, current), false);
  assert.equal(
    hasEditChamberChanges(initial, { ...current, name: "Chamber 1A" }),
    true,
  );
  assert.equal(
    hasEditChamberChanges(initial, { ...current, deviceMode: "detach" }),
    true,
  );
  assert.equal(
    hasEditChamberChanges(initial, {
      ...current,
      currentDeviceName: "Alat baru",
    }),
    true,
  );

  assert.deepEqual(validateEditChamberForm(current), {});
  assert.equal(
    validateEditChamberForm({ ...current, name: "" }).name,
    "chambers.error.nameRequired",
  );
  assert.equal(
    validateEditChamberForm({
      ...current,
      deviceMode: "replace",
      replaceSource: "new",
      newMqttDeviceId: "bad id",
      newDevicePassword: "short",
    }).newMqttDeviceId,
    "chambers.error.mqttIdFormat",
  );
});
