"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import {
  FORM_CARD,
  INSET_BOX,
  SECTION_SUBTITLE,
  SECTION_TITLE,
  STATE_BOX,
} from "../../../components/ui/form-styles";
import { PageMotion, SectionMotion } from "../../../components/ui/MotionPrimitives";
import SuccessNotice, { useSuccessNotice } from "../../../components/ui/SuccessNotice";
import { OPERATOR_MAX_LENGTH, useAuth } from "../client/AuthProvider";
import PasswordField from "../components/PasswordField";
import ProfileIdentityCard from "../components/ProfileIdentityCard";
import ProfileSummaryCard from "../components/ProfileSummaryCard";
import {
  hasPasswordInput,
  isProfileDirty,
  validateAvatarFile,
  validateProfileForm,
  type ProfileFieldErrors,
  type ProfileFormValues,
} from "../model/profile-form";

/**
 * Halaman Edit profil (`/profile`): foto profil (pratinjau lokal), informasi
 * pribadi (`Nama lengkap` tersambung ke `PATCH /api/v1/auth/operator`), dan
 * formulir kata sandi sesuai rancangan v2.
 */
export default function ProfilePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isLoading, operatorName, setOperatorName } = useAuth();
  const notice = useSuccessNotice();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverNote, setServerNote] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  useEffect(() => {
    return () => {
      if (avatarUrl) URL.revokeObjectURL(avatarUrl);
    };
  }, [avatarUrl]);

  if (isLoading || !user) {
    return (
      <div role="status" className={STATE_BOX}>
        {t("profile.loading")}
      </div>
    );
  }

  const savedOperator = operatorName || "";
  const values: ProfileFormValues = {
    fullName: fullNameDraft ?? savedOperator,
    phone,
    currentPassword,
    newPassword,
    confirmPassword,
  };

  const isAdmin = user.role === "ADMIN";
  const roleLabel = t(isAdmin ? "account.roleAdmin" : "account.roleViewer");
  const initialLetter = (values.fullName.trim() || user.email || "A")
    .charAt(0)
    .toUpperCase();
  const dirty = isProfileDirty(values, savedOperator, Boolean(avatarUrl));

  const updateField = <K extends keyof ProfileFormValues>(
    field: K,
    next: ProfileFormValues[K],
  ) => {
    const updated = { ...values, [field]: next };
    if (field === "fullName") setFullNameDraft(next);
    else if (field === "phone") setPhone(next);
    else if (field === "currentPassword") setCurrentPassword(next);
    else if (field === "newPassword") setNewPassword(next);
    else if (field === "confirmPassword") setConfirmPassword(next);
    setSubmitError(null);
    setServerNote(null);
    if (errors[field]) {
      const check = validateProfileForm(updated, OPERATOR_MAX_LENGTH);
      setErrors((prev) => ({ ...prev, [field]: check[field] }));
    }
  };

  const handleBlur = (field: keyof ProfileFormValues) => {
    const check = validateProfileForm(values, OPERATOR_MAX_LENGTH);
    setErrors((prev) => ({ ...prev, [field]: check[field] }));
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const errKey = validateAvatarFile(file);
    if (errKey) {
      setAvatarError(t(errKey));
      return;
    }
    setAvatarError(null);
    const nextUrl = URL.createObjectURL(file);
    setAvatarUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  const handleRemoveAvatar = () => {
    setAvatarError(null);
    setAvatarUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleReset = () => {
    if (!dirty) {
      router.push("/");
      return;
    }
    setFullNameDraft(null);
    setPhone("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    handleRemoveAvatar();
    setErrors({});
    setSubmitError(null);
    setServerNote(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setServerNote(null);

    const nextErrors = validateProfileForm(values, OPERATOR_MAX_LENGTH);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.fullName) fullNameRef.current?.focus();
      else if (nextErrors.phone) phoneRef.current?.focus();
      return;
    }

    const nameChanged = values.fullName.trim() !== savedOperator.trim();
    const unsupportedRequested =
      hasPasswordInput(values) ||
      values.phone.trim().length > 0 ||
      Boolean(avatarUrl);

    setIsSaving(true);
    try {
      if (nameChanged) {
        await setOperatorName(values.fullName.trim());
        setFullNameDraft(null);
      }
      if (unsupportedRequested) {
        setServerNote(
          t(
            nameChanged
              ? "profile.partialUnsupported"
              : "profile.serverUnsupported",
          ),
        );
        if (nameChanged) notice.notify(t("profile.savedNameOnly"));
      } else if (nameChanged) {
        notice.notify(t("profile.saved"));
      } else {
        notice.notify(t("profile.noChanges"));
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : t("profile.saveFailed"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageMotion className="flex flex-col gap-3">
      <PageHeader
        title={t("profile.title")}
        subtitle={t("profile.subtitle")}
        back={
          <Link href="/" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("profile.back")}
          </Link>
        }
      />

      <form
        id={formId}
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="flex min-w-0 flex-col gap-4">
          <ProfileIdentityCard
            values={values}
            email={user.email}
            roleLabel={roleLabel}
            initialLetter={initialLetter}
            avatarUrl={avatarUrl}
            avatarError={avatarError}
            errors={errors}
            fileInputRef={fileInputRef}
            fullNameRef={fullNameRef}
            phoneRef={phoneRef}
            onAvatarChange={handleAvatarChange}
            onRemoveAvatar={handleRemoveAvatar}
            onChangeField={updateField}
            onBlurField={handleBlur}
          />

          <SectionMotion delay={0.06} className={FORM_CARD}>
            <div className="flex flex-col gap-1">
              <h2 className={SECTION_TITLE}>{t("profile.passwordTitle")}</h2>
              <p className={SECTION_SUBTITLE}>{t("profile.passwordSubtitle")}</p>
            </div>

            <div className="flex flex-col gap-4">
              <PasswordField
                id="profile-current-password"
                name="currentPassword"
                label={t("profile.currentPassword")}
                value={values.currentPassword}
                onChange={(v) => updateField("currentPassword", v)}
                onBlur={() => handleBlur("currentPassword")}
                autoComplete="current-password"
                error={
                  errors.currentPassword ? t(errors.currentPassword) : undefined
                }
              />
              <PasswordField
                id="profile-new-password"
                name="newPassword"
                label={t("profile.newPassword")}
                value={values.newPassword}
                onChange={(v) => updateField("newPassword", v)}
                onBlur={() => handleBlur("newPassword")}
                autoComplete="new-password"
                hint={t("profile.passwordMinHint")}
                error={errors.newPassword ? t(errors.newPassword) : undefined}
              />
              <PasswordField
                id="profile-confirm-password"
                name="confirmPassword"
                label={t("profile.confirmPassword")}
                value={values.confirmPassword}
                onChange={(v) => updateField("confirmPassword", v)}
                onBlur={() => handleBlur("confirmPassword")}
                autoComplete="new-password"
                error={
                  errors.confirmPassword ? t(errors.confirmPassword) : undefined
                }
              />
            </div>

            {(submitError || serverNote) && (
              <div
                role={submitError ? "alert" : "status"}
                className={`${INSET_BOX} flex items-start gap-2 text-sm leading-5 ${
                  submitError
                    ? "border-[var(--danger)] bg-[var(--dangerbg)] text-[var(--danger)]"
                    : "border-[var(--infobd)] bg-[var(--infobg)] text-[var(--infotx)]"
                }`}
              >
                <Icon
                  name={submitError ? "alert" : "info"}
                  size={CONTROL_ICON}
                  className="mt-0.5"
                />
                <span>{submitError ?? serverNote}</span>
              </div>
            )}
          </SectionMotion>
        </div>

        <ProfileSummaryCard
          fullName={values.fullName}
          email={user.email}
          roleLabel={roleLabel}
          isSaving={isSaving}
          onCancel={handleReset}
        />
      </form>

      <SuccessNotice
        message={notice.message}
        onDismiss={notice.dismiss}
        dismissLabel={t("common.close")}
      />
    </PageMotion>
  );
}
