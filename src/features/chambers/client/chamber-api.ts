import type { MessageKey } from "../../../client/i18n/translate";
import type {
  CreateChamberInput,
  EditChamberInitial,
  EditChamberInput,
} from "./chamber-management";
import type { CreatedChamberResult } from "../components/manage/CreatedCredentialsCard";

type ApiFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/** Kirim pembuatan ruang deteksi + perangkat/assignment opsional ke API eksisting. */
export async function submitCreateChamber(
  apiFetch: ApiFetch,
  t: Translate,
  form: CreateChamberInput,
  selectedDeviceMqttId: string | null,
): Promise<CreatedChamberResult> {
  const cleanCode = form.code.trim().toUpperCase();
  const cleanName = form.name.trim();

  const chRes = await apiFetch("/api/v1/chambers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: cleanCode,
      name: cleanName,
      description: form.description.trim() || undefined,
      isActive: form.isActive,
    }),
  });
  const chJson = await chRes.json().catch(() => ({}));
  if (!chRes.ok) {
    throw new Error(
      chJson?.error?.message ??
        t("chambers.createFailed", { status: chRes.status }),
    );
  }

  const chamberId: string = chJson.data.id;
  let mqttProvisioned: boolean | undefined;
  let mqttMessage: string | null | undefined;
  let createdMqttId: string | null = null;

  if (form.deviceMode === "new") {
    const cleanMqttId = form.newMqttDeviceId.trim();
    let devId = cleanMqttId;
    const devRes = await apiFetch("/api/v1/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mqttDeviceId: cleanMqttId,
        name: form.newDeviceName.trim() || `Sensor Node ${cleanCode}`,
        password: form.newDevicePassword.trim(),
      }),
    });
    if (devRes.ok) {
      const devJson = await devRes.json();
      devId = devJson.data.id;
      mqttProvisioned = devJson.data.mqttProvisioned;
      mqttMessage = devJson.data.mqttMessage;
    } else if (devRes.status !== 409) {
      const devErr = await devRes.json().catch(() => ({}));
      throw new Error(
        devErr?.error?.message ??
          t("chambers.deviceCreateFailed", { status: devRes.status }),
      );
    }
    const assignRes = await apiFetch("/api/v1/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: devId, chamberId }),
    });
    if (!assignRes.ok) {
      const assignErr = await assignRes.json().catch(() => ({}));
      throw new Error(
        assignErr?.error?.message ?? t("chambers.assignFailed"),
      );
    }
    createdMqttId = cleanMqttId;
  } else if (form.deviceMode === "existing" && form.selectedDeviceId) {
    const assignRes = await apiFetch("/api/v1/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: form.selectedDeviceId, chamberId }),
    });
    if (!assignRes.ok) {
      const assignErr = await assignRes.json().catch(() => ({}));
      throw new Error(
        assignErr?.error?.message ?? t("chambers.assignFailed"),
      );
    }
    createdMqttId = selectedDeviceMqttId;
  }

  return {
    code: cleanCode,
    name: cleanName,
    mqttDeviceId: createdMqttId,
    devicePassword:
      form.deviceMode === "new" ? form.newDevicePassword.trim() : undefined,
    mqttProvisioned,
    mqttMessage,
  };
}

export interface EditChamberContext {
  chamberId: string;
  chamberCode: string;
  currentAssignmentId: string | null;
  currentDeviceId: string | null;
}

/** Simpan perubahan ruang deteksi + pertahankan/ganti/lepas perangkat ESP32. */
export async function submitEditChamber(
  apiFetch: ApiFetch,
  t: Translate,
  ctx: EditChamberContext,
  initial: EditChamberInitial,
  form: EditChamberInput,
): Promise<CreatedChamberResult | null> {
  const chamberChanged =
    form.name.trim() !== initial.name.trim() ||
    form.description.trim() !== initial.description.trim() ||
    form.isActive !== initial.isActive;

  if (chamberChanged) {
    const res = await apiFetch(
      `/api/v1/chambers/${encodeURIComponent(ctx.chamberId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || null,
          isActive: form.isActive,
        }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err?.error?.message ?? t("chambers.editFailed", { status: res.status }),
      );
    }
  }

  if (
    form.deviceMode === "keep" &&
    ctx.currentDeviceId &&
    form.currentDeviceName.trim() &&
    form.currentDeviceName.trim() !== initial.currentDeviceName.trim()
  ) {
    const res = await apiFetch(
      `/api/v1/devices/${encodeURIComponent(ctx.currentDeviceId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.currentDeviceName.trim() }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message ?? t("chambers.deviceUpdateFailed"));
    }
  }

  if (form.deviceMode === "detach" && ctx.currentAssignmentId) {
    const res = await apiFetch(
      `/api/v1/assignments/${encodeURIComponent(ctx.currentAssignmentId)}/end`,
      { method: "POST" },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message ?? t("chambers.detachFailed"));
    }
  }

  if (form.deviceMode === "replace") {
    if (ctx.currentAssignmentId) {
      const endRes = await apiFetch(
        `/api/v1/assignments/${encodeURIComponent(ctx.currentAssignmentId)}/end`,
        { method: "POST" },
      );
      if (!endRes.ok) {
        const err = await endRes.json().catch(() => ({}));
        throw new Error(err?.error?.message ?? t("chambers.detachFailed"));
      }
    }

    let targetDeviceId = form.selectedDeviceId;
    let provisionedOk: boolean | undefined;
    let provisionedMsg: string | null | undefined;

    if (form.replaceSource === "new") {
      const cleanMqttId = form.newMqttDeviceId.trim();
      const devRes = await apiFetch("/api/v1/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mqttDeviceId: cleanMqttId,
          name: form.newDeviceName.trim() || `Sensor Node ${ctx.chamberCode}`,
          password: form.newDevicePassword.trim(),
        }),
      });
      if (!devRes.ok) {
        const err = await devRes.json().catch(() => ({}));
        throw new Error(
          err?.error?.message ??
            t("chambers.deviceCreateFailed", { status: devRes.status }),
        );
      }
      const devJson = await devRes.json();
      targetDeviceId = devJson.data.id;
      provisionedOk = devJson.data.mqttProvisioned;
      provisionedMsg = devJson.data.mqttMessage;
    }

    const assignRes = await apiFetch("/api/v1/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: targetDeviceId, chamberId: ctx.chamberId }),
    });
    if (!assignRes.ok) {
      const err = await assignRes.json().catch(() => ({}));
      throw new Error(err?.error?.message ?? t("chambers.assignFailed"));
    }

    if (form.replaceSource === "new") {
      return {
        code: ctx.chamberCode,
        name: form.name.trim(),
        mqttDeviceId: form.newMqttDeviceId.trim(),
        devicePassword: form.newDevicePassword.trim(),
        mqttProvisioned: provisionedOk,
        mqttMessage: provisionedMsg,
      };
    }
  }

  return null;
}
