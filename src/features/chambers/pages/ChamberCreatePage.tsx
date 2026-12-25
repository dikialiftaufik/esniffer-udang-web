"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import {
  FORM_CARD,
  INSET_BOX,
  OPTIONAL_BADGE,
  SECTION_SUBTITLE,
  SECTION_TITLE,
  STATE_BOX,
} from "../../../components/ui/form-styles";
import {
  PageMotion,
  PanelMotion,
  SectionMotion,
} from "../../../components/ui/MotionPrimitives";
import { useAuth } from "../../auth/client/AuthProvider";
import { submitCreateChamber } from "../client/chamber-api";
import {
  generateDevicePassword,
  nextSuggestedChamber,
  notifyChambersChanged,
  validateCreateChamberForm,
  type AvailableDeviceItem,
  type ChamberFormErrors,
  type CreateChamberInput,
} from "../client/chamber-management";
import ChamberInfoCard from "../components/manage/ChamberInfoCard";
import ChamberPreviewCard from "../components/manage/ChamberPreviewCard";
import CreatedCredentialsCard, {
  type CreatedChamberResult,
} from "../components/manage/CreatedCredentialsCard";
import {
  ExistingDevicePicker,
  NewDeviceFields,
} from "../components/manage/DeviceFormFields";
import DeviceModeControl from "../components/manage/DeviceModeControl";
import DeviceThumb from "../components/manage/DeviceThumb";

/**
 * Halaman Tambah Ruang Deteksi (`/chambers/new`): informasi ruang deteksi,
 * pendaftaran/pemilihan ESP32 opsional, dan kartu Pratinjau langsung di kanan.
 */
export default function ChamberCreatePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isLoading: authLoading, apiFetch } = useAuth();

  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const [existingNames, setExistingNames] = useState<string[]>([]);
  const [devices, setDevices] = useState<AvailableDeviceItem[]>([]);
  const [loadingAux, setLoadingAux] = useState(true);
  const [initialized, setInitialized] = useState(false);

  const [form, setForm] = useState<CreateChamberInput>({
    code: "CH-01",
    name: "Chamber 1",
    description: "",
    isActive: true,
    deviceMode: "new",
    newMqttDeviceId: "esp32-001",
    newDeviceName: "",
    newDevicePassword: "",
    selectedDeviceId: "",
  });
  const [errors, setErrors] = useState<ChamberFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [created, setCreated] = useState<CreatedChamberResult | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user || initialized) return;
    let active = true;

    const load = async () => {
      try {
        const [chRes, devRes] = await Promise.all([
          apiFetch("/api/v1/chambers?limit=100"),
          apiFetch("/api/v1/devices?limit=100&active=true"),
        ]);
        const chJson = chRes.ok ? await chRes.json() : { data: [] };
        const devJson = devRes.ok ? await devRes.json() : { data: [] };
        if (!active) return;

        const chambers: Array<{ code: string; name: string; isActive: boolean }> =
          Array.isArray(chJson.data)
            ? chJson.data.filter((c: { code: string }) => !/^dbg/i.test(c.code))
            : [];
        const suggested = nextSuggestedChamber(chambers.map((c) => c.code));
        const devList: AvailableDeviceItem[] = Array.isArray(devJson.data)
          ? devJson.data
          : [];
        const unassigned = devList.find((d) => !d.activeAssignment);

        setExistingNames(
          chambers.filter((c) => c.isActive).map((c) => c.name),
        );
        setDevices(devList);
        setForm((prev) => ({
          ...prev,
          code: suggested.code,
          name: suggested.name,
          newMqttDeviceId: suggested.mqttDeviceId,
          newDevicePassword: generateDevicePassword(16),
          selectedDeviceId: unassigned?.id ?? devList[0]?.id ?? "",
        }));
      } finally {
        if (active) {
          setLoadingAux(false);
          setInitialized(true);
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [user, apiFetch, initialized]);

  if (authLoading || !user) {
    return (
      <div role="status" className={STATE_BOX}>
        {t("chambers.loading")}
      </div>
    );
  }

  if (user.role !== "ADMIN") {
    return (
      <PageMotion className="flex flex-col gap-3">
        <PageHeader
          title={t("chambers.createTitle")}
          subtitle={t("chambers.adminOnly")}
          back={
            <Link href="/chambers" className={LINK_BACK}>
              <Icon name="arrowLeft" size={CONTROL_ICON} />
              {t("chambers.backToList")}
            </Link>
          }
        />
      </PageMotion>
    );
  }

  const update = <K extends keyof CreateChamberInput>(
    field: K,
    value: CreateChamberInput[K],
  ) => {
    const next = { ...form, [field]: value };
    setForm(next);
    setSubmitError(null);
    if (errors[field as keyof ChamberFormErrors]) {
      const recheck = validateCreateChamberForm(next);
      setErrors((prev) => ({
        ...prev,
        [field]: recheck[field as keyof ChamberFormErrors],
      }));
    }
  };

  const handleBlur = (field: keyof ChamberFormErrors) => {
    const check = validateCreateChamberForm(form);
    setErrors((prev) => ({ ...prev, [field]: check[field] }));
  };

  const previewDeviceId =
    form.deviceMode === "new"
      ? form.newMqttDeviceId.trim() || null
      : form.deviceMode === "existing"
        ? devices.find((d) => d.id === form.selectedDeviceId)?.mqttDeviceId ??
          null
        : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors = validateCreateChamberForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.code) codeRef.current?.focus();
      else if (nextErrors.name) nameRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      const result = await submitCreateChamber(
        apiFetch,
        t,
        form,
        previewDeviceId,
      );
      notifyChambersChanged();
      setCreated(result);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : t("chambers.createUnexpected"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageMotion className="flex flex-col gap-3">
      <PageHeader
        title={t("chambers.createTitle")}
        subtitle={t("chambers.createSubtitle")}
        back={
          <Link href="/chambers" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("chambers.backToList")}
          </Link>
        }
      />

      {created ? (
        <CreatedCredentialsCard result={created} />
      ) : (
        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ChamberInfoCard
              mode="create"
              code={form.code}
              name={form.name}
              description={form.description}
              isActive={form.isActive}
              errors={errors}
              codeRef={codeRef}
              nameRef={nameRef}
              onChangeCode={(v) => update("code", v)}
              onChangeName={(v) => update("name", v)}
              onChangeDescription={(v) => update("description", v)}
              onChangeActive={(v) => update("isActive", v)}
              onBlurField={handleBlur}
            />

            <SectionMotion delay={0.06} className={FORM_CARD}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <DeviceThumb />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className={SECTION_TITLE}>
                      {t("chambers.device.connectTitle")}
                    </h2>
                    <p className={SECTION_SUBTITLE}>
                      {t("chambers.device.connectSubtitle")}
                    </p>
                  </div>
                </div>
                <span className={OPTIONAL_BADGE}>{t("chambers.optional")}</span>
              </div>

              <DeviceModeControl
                layoutId="create-device-mode"
                ariaLabel={t("chambers.device.connectTitle")}
                value={form.deviceMode}
                options={[
                  { value: "new", label: t("chambers.device.modeNew") },
                  {
                    value: "existing",
                    label: t("chambers.device.modeExisting", {
                      count: devices.length,
                    }),
                  },
                  { value: "none", label: t("chambers.device.modeSkip") },
                ]}
                onChange={(mode) => update("deviceMode", mode)}
              />

              <PanelMotion panelKey={form.deviceMode}>
                {form.deviceMode === "new" && (
                  <NewDeviceFields
                    mqttDeviceId={form.newMqttDeviceId}
                    deviceName={form.newDeviceName}
                    devicePassword={form.newDevicePassword}
                    errors={errors}
                    onChangeMqttId={(v) => update("newMqttDeviceId", v)}
                    onChangeDeviceName={(v) => update("newDeviceName", v)}
                    onChangePassword={(v) => update("newDevicePassword", v)}
                    onBlurField={handleBlur}
                  />
                )}
                {form.deviceMode === "existing" && (
                  <ExistingDevicePicker
                    devices={devices}
                    isLoading={loadingAux}
                    selectedDeviceId={form.selectedDeviceId}
                    error={errors.selectedDeviceId}
                    onChange={(v) => update("selectedDeviceId", v)}
                  />
                )}
                {form.deviceMode === "none" && (
                  <p className={`${INSET_BOX} m-0 text-sm leading-5 text-[var(--mu)]`}>
                    {t("chambers.device.skipNote")}
                  </p>
                )}
              </PanelMotion>

              {submitError && (
                <div
                  role="alert"
                  className={`${INSET_BOX} flex items-start gap-2 border-[var(--danger)] bg-[var(--dangerbg)] text-sm leading-5 text-[var(--danger)]`}
                >
                  <Icon name="alert" size={CONTROL_ICON} className="mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}
            </SectionMotion>
          </div>

          <ChamberPreviewCard
            mode="create"
            code={form.code}
            name={form.name}
            deviceId={previewDeviceId}
            isActive={form.isActive}
            existingNames={existingNames}
            isSaving={isSaving}
            submitLabel={t("chambers.saveCreate")}
            onCancel={() => router.push("/chambers")}
          />
        </form>
      )}
    </PageMotion>
  );
}
