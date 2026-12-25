"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import ConfirmModal from "../../../components/ui/ConfirmModal";
import {
  BUTTON,
  BUTTON_DANGER,
  CONTROL_ICON,
  LINK_BACK,
} from "../../../components/ui/controls";
import {
  DANGER_CARD,
  SECTION_SUBTITLE,
  STATE_BOX,
} from "../../../components/ui/form-styles";
import { PageMotion, SectionMotion } from "../../../components/ui/MotionPrimitives";
import SuccessNotice, {
  useSuccessNotice,
} from "../../../components/ui/SuccessNotice";
import { useAuth } from "../../auth/client/AuthProvider";
import { submitEditChamber } from "../client/chamber-api";
import {
  hasEditChamberChanges,
  notifyChambersChanged,
  validateEditChamberForm,
  type ChamberFormErrors,
  type EditChamberInput,
} from "../client/chamber-management";
import ChamberDeviceEditCard from "../components/manage/ChamberDeviceEditCard";
import ChamberInfoCard from "../components/manage/ChamberInfoCard";
import ChamberPreviewCard from "../components/manage/ChamberPreviewCard";
import CreatedCredentialsCard, {
  type CreatedChamberResult,
} from "../components/manage/CreatedCredentialsCard";
import { useChamberEditLoader } from "../hooks/useChamberEditLoader";

/**
 * Halaman Edit Ruang Deteksi (`/chambers/[chamberId]/edit`): ubah identitas,
 * pertahankan/ganti/lepas perangkat ESP32, zona hapus, dan kartu Ringkasan.
 */
export default function ChamberEditPage() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useParams<{ chamberId: string }>();
  const chamberParam = params?.chamberId
    ? decodeURIComponent(params.chamberId)
    : "";
  const { user, isLoading: authLoading, apiFetch } = useAuth();
  const notice = useSuccessNotice();
  const nameRef = useRef<HTMLInputElement>(null);

  const {
    chamber,
    devices,
    initial,
    form,
    setForm,
    isLoading,
    loadError,
    reload,
  } = useChamberEditLoader(chamberParam);

  const [errors, setErrors] = useState<ChamberFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [newCreds, setNewCreds] = useState<CreatedChamberResult | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletedDone, setDeletedDone] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  if (authLoading || !user || isLoading) {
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
          title={t("chambers.editTitle")}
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

  if (loadError || !chamber || !initial) {
    return (
      <PageMotion className="flex flex-col gap-3">
        <PageHeader
          title={t("chambers.editTitle")}
          subtitle={t("chambers.loadError")}
          back={
            <Link href="/chambers" className={LINK_BACK}>
              <Icon name="arrowLeft" size={CONTROL_ICON} />
              {t("chambers.backToList")}
            </Link>
          }
        />
        <div role="alert" className={`${STATE_BOX} text-[var(--danger)]`}>
          <Icon name="alert" size={24} />
          <span className="font-semibold">
            {t(loadError ?? "chambers.loadError")}
          </span>
          <button type="button" onClick={reload} className={BUTTON}>
            <Icon name="refresh" size={CONTROL_ICON} />
            {t("nav.retry")}
          </button>
        </div>
      </PageMotion>
    );
  }

  const currentAssignment = chamber.activeDevices[0] ?? null;
  const currentDevice = currentAssignment?.device ?? null;
  const dirty = hasEditChamberChanges(initial, form);

  const update = <K extends keyof EditChamberInput>(
    field: K,
    value: EditChamberInput[K],
  ) => {
    const next = { ...form, [field]: value };
    setForm(next);
    setSubmitError(null);
    if (errors[field as keyof ChamberFormErrors]) {
      const recheck = validateEditChamberForm(next);
      setErrors((prev) => ({
        ...prev,
        [field]: recheck[field as keyof ChamberFormErrors],
      }));
    }
  };

  const handleBlur = (field: keyof ChamberFormErrors) => {
    const check = validateEditChamberForm(form);
    setErrors((prev) => ({ ...prev, [field]: check[field] }));
  };

  const summaryDeviceId =
    form.deviceMode === "detach"
      ? null
      : form.deviceMode === "keep"
        ? currentDevice?.mqttDeviceId ?? null
        : form.replaceSource === "new"
          ? form.newMqttDeviceId.trim() || null
          : devices.find((d) => d.id === form.selectedDeviceId)?.mqttDeviceId ??
            null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors = validateEditChamberForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.name) nameRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      const creds = await submitEditChamber(
        apiFetch,
        t,
        {
          chamberId: chamber.id,
          chamberCode: chamber.code,
          currentAssignmentId: currentAssignment?.assignmentId ?? null,
          currentDeviceId: currentDevice?.id ?? null,
        },
        initial,
        form,
      );
      notifyChambersChanged();
      if (creds) {
        setNewCreds(creds);
        return;
      }
      reload();
      notice.notify(t("chambers.savedChanges"));
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : t("chambers.editUnexpected"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (): Promise<boolean> => {
    setDeleteError(null);
    try {
      const res = await apiFetch(
        `/api/v1/chambers/${encodeURIComponent(chamber.code)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setDeleteError(
          json?.error?.message ??
            t("page.deleteFailed", { status: res.status }),
        );
        return false;
      }
      setDeletedDone(true);
      notifyChambersChanged();
      return true;
    } catch {
      setDeleteError(t("page.deleteUnexpected"));
      return false;
    }
  };

  return (
    <PageMotion className="flex flex-col gap-3">
      <PageHeader
        title={t("chambers.editTitle")}
        subtitle={t("chambers.editSubtitle", { code: chamber.code })}
        back={
          <Link href="/chambers" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("chambers.backToList")}
          </Link>
        }
      />

      {newCreds ? (
        <CreatedCredentialsCard result={newCreds} />
      ) : (
        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ChamberInfoCard
              mode="edit"
              code={chamber.code}
              name={form.name}
              description={form.description}
              isActive={form.isActive}
              errors={errors}
              nameRef={nameRef}
              onChangeName={(v) => update("name", v)}
              onChangeDescription={(v) => update("description", v)}
              onChangeActive={(v) => update("isActive", v)}
              onBlurField={handleBlur}
            />

            <ChamberDeviceEditCard
              currentDevice={currentDevice}
              devices={devices}
              form={form}
              errors={errors}
              submitError={submitError}
              onUpdate={update}
              onBlurField={handleBlur}
            />

            <SectionMotion delay={0.09} className={DANGER_CARD}>
              <div className="flex flex-col gap-1">
                <h2 className="m-0 text-base font-bold leading-6 text-[var(--danger)] md:text-lg md:leading-7">
                  {t("page.deleteChamber")}
                </h2>
                <p className={SECTION_SUBTITLE}>
                  {t("chambers.danger.subtitle")}
                </p>
              </div>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <p className="m-0 text-sm leading-5 text-[var(--mu)]">
                  {t("chambers.danger.note")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeletedDone(false);
                    setConfirmDelete(true);
                  }}
                  className={BUTTON_DANGER}
                >
                  <Icon name="trash" size={CONTROL_ICON} />
                  {t("chambers.danger.button", { name: chamber.name })}
                </button>
              </div>
            </SectionMotion>
          </div>

          <ChamberPreviewCard
            mode="edit"
            code={chamber.code}
            name={form.name}
            deviceId={summaryDeviceId}
            isActive={form.isActive}
            hasChanges={dirty}
            isSaving={isSaving}
            submitLabel={t("chambers.saveEdit")}
            onCancel={() => router.push("/chambers")}
          />
        </form>
      )}

      {confirmDelete && (
        <ConfirmModal
          title={t("page.deleteTitle", { chamber: chamber.name })}
          message={t("page.deleteMessage", { chamber: chamber.name })}
          confirmLabel={t("chambers.delete")}
          cancelLabel={t("page.deleteCancel")}
          successMessage={t("chambers.deletedSuccess", { name: chamber.name })}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setConfirmDelete(false);
            if (deletedDone) router.push("/chambers");
          }}
        />
      )}

      <SuccessNotice
        message={notice.message}
        onDismiss={notice.dismiss}
        dismissLabel={t("common.close")}
      />
    </PageMotion>
  );
}
