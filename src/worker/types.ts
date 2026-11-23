/**
 * Definisi tipe dan interface untuk pipeline worker telemetry
 * Sesuai handbook/architecture.md Section 5 & Section 6
 */

import {
  type AckRejectReason,
  type AckStatus,
  type ApplicationAck,
  type MeasurementTimeQuality,
  type NormalizedSensors,
  type TimeReference,
} from "../shared/telemetry/types.ts";
import { type StoredAnchor } from "../shared/time/time.ts";

export interface StoredTimeReference extends StoredAnchor {
  timeReferenceId: string;
}

export interface CommittedReadingLookup {
  readingId: string;
  payloadSha256: string;
  deviceId: string;
  messageId: string;
  measuredAt: Date | null;
  chamberId: string | null;
}

export interface DeviceMetadataLookup {
  id: string;
  mqttDeviceId: string;
  isActive: boolean;
}

export interface AssignmentLookup {
  assignmentId: string;
  chamberId: string;
  activeFrom: Date;
  activeUntil: Date | null;
}

export interface TelemetryStoragePort {
  findCommittedReading(
    deviceId: string,
    messageId: string,
  ): Promise<CommittedReadingLookup | null>;
  findDevice(mqttDeviceId: string): Promise<DeviceMetadataLookup | null>;
  findAssignment(
    deviceId: string,
    measuredAt: Date,
  ): Promise<AssignmentLookup | null>;
  findTimeReference(
    deviceId: string,
    bootId: string,
  ): Promise<StoredTimeReference | null>;
  upsertTimeReference(
    deviceId: string,
    bootId: string,
    reference: TimeReference,
    receivedAt: Date,
  ): Promise<string>;
  insertReading(record: NewReadingRecord): Promise<{ readingId: string }>;
  /**
   * Catat nasib satu pesan ingest (mis. "stored", "duplicate",
   * "rejected:ASSIGNMENT_NOT_FOUND") ke bucket per jam. Best-effort:
   * pemanggil wajib menelan error agar pencatatan tak pernah
   * menggagalkan pipeline.
   */
  recordIngestOutcome(
    mqttDeviceId: string,
    outcome: string,
    receivedAt: Date,
  ): Promise<void>;
}

export interface NewReadingRecord {
  deviceId: string;
  chamberId: string | null;
  assignmentId: string | null;
  messageId: string;
  payloadSha256: string;
  bootId: string;
  sequence: number;
  sampleUptimeMs: number;
  measuredAt: Date | null;
  receivedAt: Date;
  measurementTimeQuality: MeasurementTimeQuality;
  timeReferenceId: string | null;
  timeUncertaintyMs: number | null;
  sensors: NormalizedSensors;
  rawPayload: unknown;
}

export interface PipelineOutcome {
  status: AckStatus;
  ack: ApplicationAck;
  reasonCode?: AckRejectReason;
  readingId?: string;
  durationMs: number;
}
