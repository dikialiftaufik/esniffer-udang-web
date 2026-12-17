"use client";

import { useCallback, useState } from "react";
import { DEFAULT_CHART_TYPE, parseChartType, type ChartType } from "../client/chart-type";

const STORAGE_KEY = "esniffer.chartType";

function readStored(): ChartType {
  if (typeof window === "undefined") return DEFAULT_CHART_TYPE;
  try {
    return parseChartType(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_CHART_TYPE;
  }
}

/**
 * Jenis grafik pilihan pengguna, diingat di perangkat ini (satu pilihan untuk
 * semua sensor) supaya tidak memilih ulang tiap kunjungan. Panel grafik baru
 * dirender setelah hidrasi, jadi membaca penyimpanan saat inisialisasi aman.
 */
export function useChartType(): [ChartType, (type: ChartType) => void] {
  const [type, setType] = useState<ChartType>(readStored);
  const update = useCallback((next: ChartType) => {
    setType(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Penyimpanan penuh atau dimatikan: pilihan tetap berlaku untuk sesi ini.
    }
  }, []);
  return [type, update];
}
