/**
 * Aturan validasi murni untuk halaman Edit Profil (`/profile`).
 * Terpisah dari komponen supaya mudah diuji unit.
 */

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface ProfileFormValues {
  fullName: string;
  phone: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type ProfileErrorKey =
  | "profile.error.avatarType"
  | "profile.error.avatarSize"
  | "profile.error.nameRequired"
  | "profile.error.nameTooLong"
  | "profile.error.phoneInvalid"
  | "profile.error.currentPasswordRequired"
  | "profile.error.passwordMin"
  | "profile.error.passwordMismatch";

export interface ProfileFieldErrors {
  fullName?: ProfileErrorKey;
  phone?: ProfileErrorKey;
  currentPassword?: ProfileErrorKey;
  newPassword?: ProfileErrorKey;
  confirmPassword?: ProfileErrorKey;
}

const PHONE_PATTERN = /^\+?[0-9\s()-]{8,20}$/;

/** Validasi berkas foto profil (allowlist MIME + ukuran maks 2 MB). */
export function validateAvatarFile(file: {
  type: string;
  size: number;
}): ProfileErrorKey | null {
  if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
    return "profile.error.avatarType";
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return "profile.error.avatarSize";
  }
  return null;
}

/** Apakah pengguna sedang mengisi bagian ganti kata sandi. */
export function hasPasswordInput(values: ProfileFormValues): boolean {
  return Boolean(
    values.currentPassword || values.newPassword || values.confirmPassword,
  );
}

/** Validasi seluruh kolom formulir Edit Profil; mengembalikan kunci i18n per kolom. */
export function validateProfileForm(
  values: ProfileFormValues,
  maxNameLength: number,
): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  const cleanName = values.fullName.trim();

  if (!cleanName) {
    errors.fullName = "profile.error.nameRequired";
  } else if (cleanName.length > maxNameLength) {
    errors.fullName = "profile.error.nameTooLong";
  }

  const cleanPhone = values.phone.trim();
  if (cleanPhone && !PHONE_PATTERN.test(cleanPhone)) {
    errors.phone = "profile.error.phoneInvalid";
  }

  if (hasPasswordInput(values)) {
    if (!values.currentPassword) {
      errors.currentPassword = "profile.error.currentPasswordRequired";
    }
    if (values.newPassword.length < 8) {
      errors.newPassword = "profile.error.passwordMin";
    }
    if (values.confirmPassword !== values.newPassword) {
      errors.confirmPassword = "profile.error.passwordMismatch";
    }
  }

  return errors;
}

/** Apakah ada perubahan terhadap nilai awal yang tersimpan. */
export function isProfileDirty(
  values: ProfileFormValues,
  initialFullName: string,
  hasAvatarDraft: boolean,
): boolean {
  return (
    values.fullName.trim() !== initialFullName.trim() ||
    values.phone.trim().length > 0 ||
    hasPasswordInput(values) ||
    hasAvatarDraft
  );
}
