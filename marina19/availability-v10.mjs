// Sales availability supplied by the project owner on 18 November 2026.
// Ownership and reservation are separate: lot 439 is owned and reserved.
export const AVAILABILITY_UPDATED = '2026-11-18';
export const OWNED_LOTS = Object.freeze([428,429,430,431,432,433,434,435,436,437,438,439,440,441,442,443,686,687,688,689,690,832,833,834,835,836,837,838,839,840,841,842,843,844,845,846,847,848,849,850,851,852,853,854,855,856,857,858,871,872,873,874,875,876,877,878,879,880]);
export const RESERVED_LOTS = Object.freeze([436,437,438,439,440,441,442,443,686,687,688,689,690]);
export const AVAILABILITY_LABELS = Object.freeze({available:'متاح',reserved:'محجوز',unavailable:'غير متاح'});
export function plotStatus(lot) {
  const number = Number(lot);
  if (!Number.isInteger(number) || !OWNED_LOTS.includes(number)) return 'unavailable';
  return RESERVED_LOTS.includes(number) ? 'reserved' : 'available';
}
export function canSelectPlot(lot) { return plotStatus(lot) === 'available'; }
export function availabilityCounts(items) {
  return items.reduce((counts,plot)=>{counts[plotStatus(plot.lot)]++;return counts},{available:0,reserved:0,unavailable:0});
}
