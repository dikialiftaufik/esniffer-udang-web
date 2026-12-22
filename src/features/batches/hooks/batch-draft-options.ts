import type { Dispatch, SetStateAction } from "react";
import type { ApiFetch } from "../client/batch-draft.ts";
import type { PhotoGroup } from "../components/BatchPhotoPicker";
import type { WizardErrors } from "../model/batch-wizard.ts";
import type { FormValues } from "../model/wizard-state.ts";

/** State wizard yang dibaca dan dipulihkan oleh `useBatchDraft`. */
export interface BatchDraftOptions {
  apiFetch: ApiFetch;
  createdBatchId: string | null;
  values: FormValues;
  departurePhotos: PhotoGroup;
  batchPhotos: PhotoGroup;
  groupPhotos: PhotoGroup;
  step: number;
  setValues: Dispatch<SetStateAction<FormValues>>;
  setStep: Dispatch<SetStateAction<number>>;
  setErrors: Dispatch<SetStateAction<WizardErrors>>;
  setError: Dispatch<SetStateAction<string>>;
  setPhotoKey: Dispatch<SetStateAction<number>>;
  setDeparturePhotos: Dispatch<SetStateAction<PhotoGroup>>;
  setBatchPhotos: Dispatch<SetStateAction<PhotoGroup>>;
  setGroupPhotos: Dispatch<SetStateAction<PhotoGroup>>;
}
