import {plotStatus as parentStatus,AVAILABILITY_LABELS,AVAILABILITY_UPDATED} from 'marina19/availability-v10.mjs';
export {AVAILABILITY_LABELS,AVAILABILITY_UPDATED};
function availabilityParentLot15(value){const raw=value&&typeof value==='object'?(value.parentLot??value.lot):value;const match=String(raw??'').match(/^(\d+)(?:[AB])?$/);return match?Number(match[1]):NaN;}
export function plotStatus(value){return parentStatus(availabilityParentLot15(value));}
export function canSelectPlot(value){return plotStatus(value)==='available';}
export function availabilityCounts(items){return items.reduce((counts,p)=>{counts[plotStatus(p)]++;return counts},{available:0,reserved:0,unavailable:0});}
