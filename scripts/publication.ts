/** Public presentation policy, independent of a source row's verification tag. */
export function isAcademicDetail(text: string): boolean {
  return /\b(?:GPA|CGPA|grade[- ]point average|transcripts?|(?:course|class|academic|final|letter|semester|term|exam|overall)\s+grades?)\b|\bgrade\s*[:=]|\b(?:earned|received|scored)\s+(?:an?\s+)?[ABCDF][+-]?(?=\s|[.,;]|$)|\[\[00 Main\]\]/i.test(text);
}

export function isNonPlacement(text: string): boolean {
  return /\b(?:did not|didn't|didn’t)\s+(?:place|rank|win)\b|\b(?:no|without)\s+(?:placement|placing|awards?)\b|\b(?:unplaced|non-placement)\b/i.test(text);
}

export function omitMetric(item: string, value: string): boolean {
  return isAcademicDetail(`${item}: ${value}`) || isNonPlacement(`${item}: ${value}`) ||
    (/\b(?:placement|placing|award|rank)\b/i.test(item) && /^(?:none|n\/a|unranked|not placed|participation|participant)$/i.test(value.trim()));
}
