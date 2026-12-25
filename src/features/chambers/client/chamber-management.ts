/**
 * Aturan domain murni untuk manajemen Ruang Deteksi (`/chambers`, `/chambers/new`,
 * `/chambers/[chamberId]/edit`): filter status, hitungan tab, saran kode/ID
 * berikutnya, topik MQTT, pembuat kata sandi aman, dan validasi formulir.
 */

export const CHAMBER_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
export const MQTT_DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
export const CHAMBERS_CHANGED_EVENT = "esniffer:chambers-changed";

export type ChamberListStatus = "all" | "online" | "offline";
export const CHAMBER_LIST_STATUSES: readonly ChamberListStatus[] = [
  "all",
  "online",
  "offline",
];

export type CreateDeviceMode = "new" | "existing" | "none";
export type EditDeviceMode = "keep" | "replace" | "detach";

export interface ChamberSummaryItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  deviceId: string | null;
  deviceName: string | null;
  isOnline: boolean;
  activeBatchId: string | null;
  hasData: boolean;
}

export interface AvailableDeviceItem {
  id: string;
  mqttDeviceId: string;
  name: string;
  connectionState: string;
  activeAssignment?: {
    id: string;
    chamber?: { id: string; code: string; name: string } | null;
  } | null;
}

export interface CreateChamberInput {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  deviceMode: CreateDeviceMode;
  newMqttDeviceId: string;
  newDeviceName: string;
  newDevicePassword: string;
  selectedDeviceId: string;
}

export interface EditChamberInput {
  name: string;
  description: string;
  isActive: boolean;
  deviceMode: EditDeviceMode;
  currentDeviceName: string;
  replaceSource: "new" | "existing";
  selectedDeviceId: string;
  newMqttDeviceId: string;
  newDeviceName: string;
  newDevicePassword: string;
}

export type ChamberErrorKey =
  | "chambers.error.codeRequired"
  | "chambers.error.codeLength"
  | "chambers.error.codeFormat"
  | "chambers.error.nameRequired"
  | "chambers.error.nameLength"
  | "chambers.error.descriptionLength"
  | "chambers.error.mqttIdRequired"
  | "chambers.error.mqttIdLength"
  | "chambers.error.mqttIdFormat"
  | "chambers.error.passwordMin"
  | "chambers.error.deviceRequired";

export interface ChamberFormErrors {
  code?: ChamberErrorKey;
  name?: ChamberErrorKey;
  description?: ChamberErrorKey;
  newMqttDeviceId?: ChamberErrorKey;
  newDevicePassword?: ChamberErrorKey;
  selectedDeviceId?: ChamberErrorKey;
}

/** Hitung jumlah ruang deteksi aktif untuk tiap tab status. */
export function countChambersByStatus(
  items: readonly ChamberSummaryItem[],
): Record<ChamberListStatus, number> {
  let online = 0;
  let offline = 0;
  for (const item of items) {
    if (item.isOnline) online += 1;
    else offline += 1;
  }
  return { all: items.length, online, offline };
}

/** Saring ruang deteksi menurut tab status yang dipilih. */
export function filterChambersByStatus(
  items: readonly ChamberSummaryItem[],
  status: ChamberListStatus,
): ChamberSummaryItem[] {
  if (status === "online") return items.filter((item) => item.isOnline);
  if (status === "offline") return items.filter((item) => !item.isOnline);
  return [...items];
}

/** Saran kode, nama tampilan, dan MQTT device ID yang belum terpakai. */
export function nextSuggestedChamber(existingCodes: readonly string[]) {
  const taken = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let num = 1;
  while (taken.has(`CH-${String(num).padStart(2, "0")}`)) {
    num += 1;
  }
  return {
    code: `CH-${String(num).padStart(2, "0")}`,
    name: `Chamber ${num}`,
    mqttDeviceId: `esp32-${String(num).padStart(3, "0")}`,
  };
}

/** Format topik telemetri MQTT dari MQTT device ID; mengembalikan "—" bila kosong. */
export function formatMqttTopic(mqttDeviceId: string | null | undefined): string {
  const clean = mqttDeviceId?.trim();
  return clean ? `esniffer/${clean}/telemetry` : "—";
}

const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Buat kata sandi perangkat MQTT secara acak memakai Web Crypto API
 * (`crypto.getRandomValues`) tanpa bias modulo.
 */
export function generateDevicePassword(length = 16): string {
  const size = PASSWORD_ALPHABET.length;
  const maxValid = Math.floor(256 / size) * size;
  const chars: string[] = [];
  const buf = new Uint8Array(length * 2);

  while (chars.length < length) {
    crypto.getRandomValues(buf);
    for (const byte of buf) {
      if (byte < maxValid) {
        chars.push(PASSWORD_ALPHABET[byte % size]);
        if (chars.length === length) break;
      }
    }
  }
  return chars.join("");
}

/** Validasi formulir Tambah Ruang Deteksi; mengembalikan kunci i18n per kolom. */
export function validateCreateChamberForm(
  input: CreateChamberInput,
): ChamberFormErrors {
  const errors: ChamberFormErrors = {};
  const code = input.code.trim();
  const name = input.name.trim();

  if (!code) {
    errors.code = "chambers.error.codeRequired";
  } else if (code.length < 2 || code.length > 32) {
    errors.code = "chambers.error.codeLength";
  } else if (!CHAMBER_CODE_PATTERN.test(code)) {
    errors.code = "chambers.error.codeFormat";
  }

  if (!name) {
    errors.name = "chambers.error.nameRequired";
  } else if (name.length < 2 || name.length > 100) {
    errors.name = "chambers.error.nameLength";
  }

  if (input.description.trim().length > 500) {
    errors.description = "chambers.error.descriptionLength";
  }

  if (input.deviceMode === "new") {
    const mqttId = input.newMqttDeviceId.trim();
    if (!mqttId) {
      errors.newMqttDeviceId = "chambers.error.mqttIdRequired";
    } else if (mqttId.length < 3 || mqttId.length > 64) {
      errors.newMqttDeviceId = "chambers.error.mqttIdLength";
    } else if (!MQTT_DEVICE_ID_PATTERN.test(mqttId)) {
      errors.newMqttDeviceId = "chambers.error.mqttIdFormat";
    }
    if (input.newDevicePassword.trim().length < 8) {
      errors.newDevicePassword = "chambers.error.passwordMin";
    }
  } else if (input.deviceMode === "existing" && !input.selectedDeviceId) {
    errors.selectedDeviceId = "chambers.error.deviceRequired";
  }

  return errors;
}

/** Validasi formulir Edit Ruang Deteksi; mengembalikan kunci i18n per kolom. */
export function validateEditChamberForm(
  input: EditChamberInput,
): ChamberFormErrors {
  const errors: ChamberFormErrors = {};
  const name = input.name.trim();

  if (!name) {
    errors.name = "chambers.error.nameRequired";
  } else if (name.length < 2 || name.length > 100) {
    errors.name = "chambers.error.nameLength";
  }

  if (input.description.trim().length > 500) {
    errors.description = "chambers.error.descriptionLength";
  }

  if (input.deviceMode === "replace") {
    if (input.replaceSource === "new") {
      const mqttId = input.newMqttDeviceId.trim();
      if (!mqttId) {
        errors.newMqttDeviceId = "chambers.error.mqttIdRequired";
      } else if (mqttId.length < 3 || mqttId.length > 64) {
        errors.newMqttDeviceId = "chambers.error.mqttIdLength";
      } else if (!MQTT_DEVICE_ID_PATTERN.test(mqttId)) {
        errors.newMqttDeviceId = "chambers.error.mqttIdFormat";
      }
      if (input.newDevicePassword.trim().length < 8) {
        errors.newDevicePassword = "chambers.error.passwordMin";
      }
    } else if (!input.selectedDeviceId) {
      errors.selectedDeviceId = "chambers.error.deviceRequired";
    }
  }

  return errors;
}

export interface EditChamberInitial {
  name: string;
  description: string;
  isActive: boolean;
  currentDeviceName: string;
  hasDevice: boolean;
}

/** Periksa apakah formulir Edit Ruang Deteksi memiliki perubahan yang belum disimpan. */
export function hasEditChamberChanges(
  initial: EditChamberInitial,
  current: EditChamberInput,
): boolean {
  if (current.name.trim() !== initial.name.trim()) return true;
  if (current.description.trim() !== initial.description.trim()) return true;
  if (current.isActive !== initial.isActive) return true;
  if (current.deviceMode === "detach" && initial.hasDevice) return true;
  if (current.deviceMode === "replace") return true;
  if (
    current.deviceMode === "keep" &&
    initial.hasDevice &&
    current.currentDeviceName.trim() !== initial.currentDeviceName.trim()
  ) {
    return true;
  }
  return false;
}

/** Beri tahu navbar (`DashboardHeader`) agar memuat ulang daftar ruang deteksi. */
export function notifyChambersChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHAMBERS_CHANGED_EVENT));
  }
}
