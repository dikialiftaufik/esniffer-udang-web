import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_AVATAR_BYTES,
  hasPasswordInput,
  isProfileDirty,
  validateAvatarFile,
  validateProfileForm,
  type ProfileFormValues,
} from "../../../../../src/features/auth/model/profile-form.ts";

const baseValues: ProfileFormValues = {
  fullName: "Admin",
  phone: "",
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

test("validateAvatarFile menerima JPG/PNG/WebP sampai 2 MB dan menolak tipe atau ukuran lain", () => {
  assert.equal(validateAvatarFile({ type: "image/jpeg", size: 1024 }), null);
  assert.equal(validateAvatarFile({ type: "image/png", size: MAX_AVATAR_BYTES }), null);
  assert.equal(validateAvatarFile({ type: "image/webp", size: 500 }), null);
  assert.equal(
    validateAvatarFile({ type: "image/svg+xml", size: 500 }),
    "profile.error.avatarType",
  );
  assert.equal(
    validateAvatarFile({ type: "image/png", size: MAX_AVATAR_BYTES + 1 }),
    "profile.error.avatarSize",
  );
});

test("validateProfileForm mewajibkan nama lengkap dan memeriksa format telepon opsional", () => {
  assert.deepEqual(validateProfileForm(baseValues, 40), {});
  assert.equal(
    validateProfileForm({ ...baseValues, fullName: "   " }, 40).fullName,
    "profile.error.nameRequired",
  );
  assert.equal(
    validateProfileForm({ ...baseValues, fullName: "a".repeat(41) }, 40).fullName,
    "profile.error.nameTooLong",
  );
  assert.equal(
    validateProfileForm({ ...baseValues, phone: "+62 812 3456 7890" }, 40).phone,
    undefined,
  );
  assert.equal(
    validateProfileForm({ ...baseValues, phone: "abc" }, 40).phone,
    "profile.error.phoneInvalid",
  );
});

test("validateProfileForm hanya memvalidasi kata sandi jika salah satu kolom sandi diisi", () => {
  assert.equal(hasPasswordInput(baseValues), false);

  const partial = validateProfileForm(
    {
      ...baseValues,
      currentPassword: "",
      newPassword: "short",
      confirmPassword: "other",
    },
    40,
  );
  assert.equal(partial.currentPassword, "profile.error.currentPasswordRequired");
  assert.equal(partial.newPassword, "profile.error.passwordMin");
  assert.equal(partial.confirmPassword, "profile.error.passwordMismatch");

  const validPwd = validateProfileForm(
    {
      ...baseValues,
      currentPassword: "old-password",
      newPassword: "new-password-123",
      confirmPassword: "new-password-123",
    },
    40,
  );
  assert.deepEqual(validPwd, {});
});

test("isProfileDirty mendeteksi perubahan nama, telepon, sandi, atau foto", () => {
  assert.equal(isProfileDirty(baseValues, "Admin", false), false);
  assert.equal(isProfileDirty({ ...baseValues, fullName: "Budi" }, "Admin", false), true);
  assert.equal(isProfileDirty(baseValues, "Admin", true), true);
  assert.equal(isProfileDirty({ ...baseValues, phone: "0812345678" }, "Admin", false), true);
});
