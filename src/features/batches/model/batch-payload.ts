import { wibInputToUtcIso } from "../../../shared/time/wib-input.ts";
import { meanFormNumber, shrimpRowCount } from "./batch-wizard.ts";
import type { FormValues } from "./wizard-state.ts";

/** Isian form → body `POST /api/v1/batches`. Server menghitung ulang rata-rata. */
export function toBatchPayload(values: FormValues): Record<string, unknown> {
  const count = shrimpRowCount(values.shrimpCount);
  const temperatures = values.shrimpTemperatures.slice(0, count);
  const lengths = values.shrimpLengths.slice(0, count);
  return {
    departedAtUtc: wibInputToUtcIso(values.departedAt),
    procuredAtUtc: wibInputToUtcIso(values.procuredAt),
    arrivedAtUtc: wibInputToUtcIso(values.arrivedAt),
    departureLocation: values.departureLocation.trim(),
    buyerName: values.buyerName.trim(),
    buyerEmail: values.buyerEmail.trim() || null,
    marketSource: values.marketSource.trim(),
    sourceType: values.sourceType,
    shrimpType: values.shrimpType,
    shrimpCount: Number(values.shrimpCount),
    shrimpLengthCm: meanFormNumber(lengths),
    totalWeightG: Number(values.totalWeightG),
    initialCondition: values.initialCondition,
    initialTempC: meanFormNumber(temperatures),
    coolerTempDepartureC: Number(values.coolerDeparture),
    coolerTempMarketC: Number(values.coolerMarket),
    coolerTempLabC: Number(values.coolerLab),
    deviationAcknowledged: values.deviationAck,
    shrimpMeasurements: temperatures.map((temp, i) => ({
      no: i + 1,
      tempC: Number(temp),
      lengthCm: Number(lengths[i]),
      visualCheck: values.shrimpVisuals[i] || values.visualCheck,
    })),
    grouping: {
      visualCheck: values.visualCheck,
      sampleShrimpCountRoomTemp: Number(values.sampleShrimpCountRoomTemp),
      sampleShrimpCountCold: Number(values.sampleShrimpCountCold),
    },
  };
}
