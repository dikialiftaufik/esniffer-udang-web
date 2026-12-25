"use client";

import { useCallback, useEffect, useState } from "react";
import type { MessageKey } from "../../../client/i18n/translate";
import { useAuth } from "../../auth/client/AuthProvider";
import type { ChamberSummaryItem } from "../client/chamber-management";

interface RawChamber {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  deviceNames?: string[];
}

interface RawDevice {
  id: string;
  mqttDeviceId: string;
  name: string;
  connectionState: string;
  activeAssignment?: {
    id: string;
    chamber?: { id: string; code: string; name: string } | null;
  } | null;
}

interface RawContext {
  batch?: { batchId: string } | null;
}

interface RawLatest {
  devices?: Array<{
    device?: { mqttDeviceId?: string; name?: string };
    connection?: { state?: string };
    reading?: unknown;
  }>;
}

/**
 * Memuat daftar ruang deteksi aktif dan arsip beserta perangkat terpasang,
 * status koneksi, kelompok aktif, dan ketersediaan data dari API yang ada.
 */
export function useChambersList() {
  const { user, apiFetch } = useAuth();
  const [items, setItems] = useState<ChamberSummaryItem[]>([]);
  const [archived, setArchived] = useState<ChamberSummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [chambersRes, devicesRes] = await Promise.all([
          apiFetch("/api/v1/chambers?limit=100"),
          apiFetch("/api/v1/devices?limit=100"),
        ]);

        if (!chambersRes.ok) {
          throw new Error(`HTTP ${chambersRes.status}`);
        }

        const chambersJson = await chambersRes.json();
        const devicesJson = devicesRes.ok ? await devicesRes.json() : { data: [] };

        const rawChambers: RawChamber[] = Array.isArray(chambersJson.data)
          ? chambersJson.data.filter((c: RawChamber) => !/^dbg/i.test(c.code))
          : [];
        const rawDevices: RawDevice[] = Array.isArray(devicesJson.data)
          ? devicesJson.data
          : [];

        const deviceByChamberId = new Map<string, RawDevice>();
        for (const dev of rawDevices) {
          const chId = dev.activeAssignment?.chamber?.id;
          if (chId && !deviceByChamberId.has(chId)) {
            deviceByChamberId.set(chId, dev);
          }
        }

        const activeRaw = rawChambers.filter((c) => c.isActive);
        const archivedRaw = rawChambers.filter((c) => !c.isActive);

        const enrichedActive = await Promise.all(
          activeRaw.map(async (c): Promise<ChamberSummaryItem> => {
            const dev = deviceByChamberId.get(c.id) ?? null;
            const encoded = encodeURIComponent(c.code);

            const [ctxResult, latestResult] = await Promise.allSettled([
              apiFetch(`/api/v1/chambers/${encoded}/context`).then((r) =>
                r.ok ? r.json() : null,
              ),
              apiFetch(`/api/v1/chambers/${encoded}/latest`).then((r) =>
                r.ok ? r.json() : null,
              ),
            ]);

            const ctxData: RawContext | null =
              ctxResult.status === "fulfilled" ? ctxResult.value?.data ?? null : null;
            const latestData: RawLatest | null =
              latestResult.status === "fulfilled"
                ? latestResult.value?.data ?? null
                : null;

            const latestDevices = latestData?.devices ?? [];
            const firstLatest = latestDevices[0];
            const isOnline =
              firstLatest?.connection?.state === "ONLINE" ||
              dev?.connectionState === "ONLINE";
            const hasData = latestDevices.some((d) => d.reading !== null);

            return {
              id: c.id,
              code: c.code,
              name: c.name,
              description: c.description,
              isActive: c.isActive,
              deviceId:
                firstLatest?.device?.mqttDeviceId ?? dev?.mqttDeviceId ?? null,
              deviceName: firstLatest?.device?.name ?? dev?.name ?? null,
              isOnline,
              activeBatchId: ctxData?.batch?.batchId ?? null,
              hasData,
            };
          }),
        );

        const archivedItems: ChamberSummaryItem[] = archivedRaw.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description,
          isActive: false,
          deviceId: null,
          deviceName: null,
          isOnline: false,
          activeBatchId: null,
          hasData: false,
        }));

        if (!active) return;
        setItems(enrichedActive);
        setArchived(archivedItems);
      } catch {
        if (active) setError("chambers.loadError");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [user, apiFetch, reloadTick]);

  return { items, archived, isLoading, error, reload };
}
