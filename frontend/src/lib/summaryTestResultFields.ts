export const SUMMARY_TEST_RESULT_FIELDS = [
  { id: 'cmos_test_result', label: 'CMOS Test', csvAliases: ['cmos test result', 'cmos_test_result'] },
  { id: 'speaker_test_result', label: 'Speaker Test', csvAliases: ['speaker test result', 'speaker_test_result'] },
  { id: 'lcd_test_result', label: 'LCD Test', csvAliases: ['lcd test result', 'lcd_test_result'] },
  { id: 'keyboard_test_result', label: 'Keyboard Test', csvAliases: ['keyboard test result', 'keyboard_test_result'] },
  { id: 'touchpad_test_result', label: 'Touchpad Test', csvAliases: ['touchpad test result', 'touchpad_test_result'] },
  { id: 'wifi_test_result', label: 'WiFi Test', csvAliases: ['wifi test result', 'wi fi test result', 'wifi_test_result'] },
  { id: 'battery_test_result', label: 'Battery Test', csvAliases: ['battery test result', 'battery_test_result'] },
  { id: 'webcam_test_result', label: 'Webcam Test', csvAliases: ['webcam test result', 'webcam_test_result'] },
] as const;

export type SummaryTestResultFieldId = (typeof SUMMARY_TEST_RESULT_FIELDS)[number]['id'];

export const SUMMARY_TEST_RESULT_FIELD_IDS: SummaryTestResultFieldId[] = SUMMARY_TEST_RESULT_FIELDS.map(
  (field) => field.id,
);

export function emptySummaryTestResultFields(): Record<SummaryTestResultFieldId, string> {
  return {
    cmos_test_result: '',
    speaker_test_result: '',
    lcd_test_result: '',
    keyboard_test_result: '',
    touchpad_test_result: '',
    wifi_test_result: '',
    battery_test_result: '',
    webcam_test_result: '',
  };
}
